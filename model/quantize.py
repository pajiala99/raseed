"""Shrink the display reader to 8-bit and measure what that costs, on the same held-out sets as training.

    python model/quantize.py              # after model/train.py has written raseed/ui/app/model/reader.onnx
    python model/quantize.py --candidate  # the same for model/out/candidate (train.py --candidate)
    python model/quantize.py --evaluate [--dir D]   # re-measure the existing files only: no new 8-bit model

Writes raseed/ui/app/model/reader_int8.onnx and adds, to results/model_metrics.json, the int8 accuracy per display
style next to the fp32 numbers and the single-thread CPU latency of both. The phone uses whichever file the metrics
say it should ("ship"): int8 only if it loses less than half a point of exact reads overall.
"""
from __future__ import annotations

import json
import platform
import random
import statistics
import sys
import time
from pathlib import Path

import numpy as np
import onnxruntime as ort
import torch
from onnxruntime.quantization import CalibrationDataReader, QuantFormat, QuantType, quantize_static
from onnxruntime.quantization.shape_inference import quant_pre_process

sys.path.insert(0, str(Path(__file__).resolve().parent))
import synth  # noqa: E402
import train  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
FP32 = ROOT / "raseed/ui/app/model/reader.onnx"
INT8 = ROOT / "raseed/ui/app/model/reader_int8.onnx"
METRICS = ROOT / "results/model_metrics.json"
CANDIDATE = ROOT / "model/out/candidate"   # --candidate: model/train.py --candidate wrote reader.onnx and metrics here


class Calib(CalibrationDataReader):
    """400 fresh synthetic displays (a different seed from training and validation)."""

    def __init__(self, n=400, batch=16):
        rng = random.Random(4242)
        xs = np.stack([synth.sample(rng)[0] for _ in range(n)]).astype(np.float32)   # already 1x32x160, standardised
        self.batches = iter([{"image": xs[i:i + batch]} for i in range(0, n, batch)])

    def get_next(self):
        return next(self.batches, None)


def session(path: Path, threads: int = 1) -> ort.InferenceSession:
    so = ort.SessionOptions()
    so.intra_op_num_threads = threads
    so.inter_op_num_threads = 1
    return ort.InferenceSession(str(path), so, providers=["CPUExecutionProvider"])


def accuracy(sess, sets):
    res = {}
    for name, (x, labs) in sets.items():
        preds = []
        for i in range(0, len(x), 200):
            preds += train.decode(torch.from_numpy(sess.run(None, {"image": x[i:i + 200].numpy()})[0]))
        exact = sum(p == t for p, t in zip(preds, labs)) / len(labs)
        chars = sum(sum(a == b for a, b in zip(p, t)) for p, t in zip(preds, labs)) / max(1, sum(len(t) for t in labs))
        res[name] = {"n": len(labs), "exact": round(exact, 4), "char_acc": round(chars, 4)}
    overall = sum(v["exact"] * v["n"] for v in res.values()) / sum(v["n"] for v in res.values())
    return res, round(overall, 4)


def latency(sess, runs=300):
    x = np.random.default_rng(0).standard_normal((1, 1, synth.H, synth.W)).astype(np.float32)
    for _ in range(20):
        sess.run(None, {"image": x})
    ms = []
    for _ in range(runs):
        t = time.perf_counter()
        sess.run(None, {"image": x})
        ms.append((time.perf_counter() - t) * 1000)
    ms.sort()
    return {"median_ms": round(statistics.median(ms), 2), "p90_ms": round(ms[int(0.9 * len(ms))], 2)}


def evaluate_only():
    """Re-measure the fp32 and 8-bit files already shipped (or in --dir) on today's validation sets, without
    quantising again. Used on 1 Dec 2026 after 8 of the 600 pen-edit images were found labelled with a digit their
    strokes didn't make (synth.pen_targets)."""
    sets, scr = train.val_sets(), train.screen_val_set()
    fp_sess, q_sess = session(FP32), session(INT8)
    fp_res, fp_all = accuracy(fp_sess, sets)
    q_res, q_all = accuracy(q_sess, sets)
    m = json.loads(METRICS.read_text())
    m["synthetic_validation"], m["synthetic_validation_overall_exact"] = fp_res, fp_all
    m["screen_photo_validation"] = accuracy(fp_sess, scr)[0]["screen_photo"]
    m["int8"].update({"synthetic_validation": q_res, "synthetic_validation_overall_exact": q_all,
                      "fp32_overall_exact_same_sets_onnxruntime": fp_all,
                      "screen_photo_validation": accuracy(q_sess, scr)[0]["screen_photo"]})
    m["remeasured"] = ("1 Dec 2026, with onnxruntime, after correcting the pen-edit validation labels (8 of 600 named a "
                       "digit the pen strokes didn't make); the model files are unchanged")
    METRICS.write_text(json.dumps(m, indent=2))
    print(json.dumps({"fp32": fp_all, "int8": q_all, "pen_edit_int8": q_res["receipt_pen_edit"],
                      "screen_int8": m["int8"]["screen_photo_validation"]}, indent=1))


def main():
    global FP32, INT8, METRICS
    if "--candidate" in sys.argv or "--dir" in sys.argv:
        d = Path(sys.argv[sys.argv.index("--dir") + 1]) if "--dir" in sys.argv else CANDIDATE
        FP32, INT8, METRICS = d / "reader.onnx", d / "reader_int8.onnx", d / "model_metrics.json"
    if "--evaluate" in sys.argv:
        return evaluate_only()
    pre = INT8.with_name("reader_pre.onnx")
    quant_pre_process(str(FP32), str(pre))
    quantize_static(str(pre), str(INT8), Calib(), quant_format=QuantFormat.QDQ, per_channel=True,
                    weight_type=QuantType.QInt8, activation_type=QuantType.QUInt8)
    pre.unlink(missing_ok=True)

    sets = train.val_sets()
    fp_sess, q_sess = session(FP32), session(INT8)
    fp_res, fp_all = accuracy(fp_sess, sets)
    q_res, q_all = accuracy(q_sess, sets)
    m = json.loads(METRICS.read_text())
    scr = train.screen_val_set()
    m["int8"] = {
        "onnx_bytes": INT8.stat().st_size,
        "synthetic_validation": q_res,
        "synthetic_validation_overall_exact": q_all,
        "fp32_overall_exact_same_sets_onnxruntime": fp_all,
        "screen_photo_validation": accuracy(q_sess, scr)[0]["screen_photo"],
        "ship": "int8" if fp_all - q_all < 0.005 else "fp32",
    }
    m["latency_cpu_1_thread"] = {
        "machine": f"{platform.system()} {platform.machine()} ({platform.processor() or 'cpu'}), onnxruntime {ort.__version__}, batch 1",
        "fp32": latency(fp_sess), "int8": latency(q_sess),
        "note": "A laptop CPU with one thread. Phones are slower; the dashboard's Display reader page times the model "
                "in whatever browser opens it.",
    }
    METRICS.write_text(json.dumps(m, indent=2))
    print(json.dumps({k: m[k] for k in ("int8", "latency_cpu_1_thread")}, indent=2))
    print("fp32 per style:", {k: v["exact"] for k, v in fp_res.items()})


if __name__ == "__main__":
    main()
