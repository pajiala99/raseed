"""How often a wrong reading gets past the app's confidence gates.

The counter app accepts a photographed reading at confidence 0.6 or more and locks a live one at 0.75 or more (then
checks it again); the checker treats a printed figure read below 0.75 as unclear, never as Altered. This runs the
shipped 8-bit reader, with core.js's confidence (the probability of the least certain character), on:

  * the held-out sets the accuracy figures come from (train.val_sets and train.screen_val_set: same seeds, same
    images), and
  * stress sets made harsher than anything in training, one kind of damage each: heavy blur, very low resolution,
    steep angles, heavy JPEG, strong sensor noise and dim light, added on top of the usual photo damage.

For each set and gate it reports the share of reads accepted, how many reads were wrong and still accepted, and the
share of wrong reads the gate stopped. It does this twice: on confidence alone, and with the checks the counter app
makes before it uses a reading (a valid weight or purity, and for a live lock the instrument's usual number of
decimals), counted on the displays whose true reading the app could accept. The live lock's nudged boxes, which stop
more, are measured by model/screen_test.py instead. Writes results/confidence.json.

    .venv/bin/python model/confidence.py [--n 600] [--model path] [--no-save]
"""
from __future__ import annotations

import argparse
import json
import random
import sys
from datetime import date
from pathlib import Path

import re

import cv2
import numpy as np
import onnxruntime as ort

sys.path.insert(0, str(Path(__file__).resolve().parent))
import synth  # noqa: E402
import train  # noqa: E402  (only its fixed validation sets)

ROOT = Path(__file__).resolve().parent.parent
MODEL = ROOT / "raseed/ui/app/model/reader_int8.onnx"
GATES = (0.6, 0.75)


def warp(rng: random.Random, img: np.ndarray, jit: float, turn: float) -> np.ndarray:
    """A steep angle: every corner moves toward the middle, so the digits stay in the picture. (A first version also
    moved corners outward, which cut digits off and counted that as the angle's fault: 87.2% exact instead of 96.7%.
    Cut-off digits have their own set below.)"""
    h, w = img.shape[:2]
    src = np.float32([[0, 0], [w, 0], [w, h], [0, h]])
    inward = np.float32([[1, 1], [-1, 1], [-1, -1], [1, -1]])
    dst = src + inward * np.float32([[rng.uniform(0, jit) * w, rng.uniform(0, jit) * h] for _ in range(4)])
    img = cv2.warpPerspective(img, cv2.getPerspectiveTransform(src, dst), (w, h), borderMode=cv2.BORDER_REPLICATE)
    return cv2.warpAffine(img, cv2.getRotationMatrix2D((w / 2, h / 2), rng.uniform(-turn, turn), 1.0), (w, h),
                          borderMode=cv2.BORDER_REPLICATE)


def noisy(rng: random.Random, img: np.ndarray, lo: float, hi: float) -> np.ndarray:
    noise = np.random.default_rng(rng.randint(0, 2**31)).normal(0, rng.uniform(lo, hi), img.shape)
    return np.clip(img.astype(np.float32) + noise, 0, 255).astype(np.uint8)


def jpeg(img: np.ndarray, quality: int) -> np.ndarray:
    return cv2.imdecode(cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, quality])[1], cv2.IMREAD_COLOR)


def cut_edge(rng: random.Random, img: np.ndarray) -> np.ndarray:
    """The frame cuts into the display on one side (3 to 12% of its width): the first or last digit may be clipped.
    The label stays the whole reading, as the instrument shows it."""
    w = img.shape[1]
    k = max(1, int(w * rng.uniform(0.03, 0.12)))
    return img[:, k:] if rng.random() < 0.5 else img[:, :w - k]


def low_res(img: np.ndarray, s: float) -> np.ndarray:
    h, w = img.shape[:2]
    small = cv2.resize(img, (max(6, int(w * s)), max(6, int(h * s))), interpolation=cv2.INTER_AREA)
    return cv2.resize(small, (w, h), interpolation=cv2.INTER_LINEAR)


# Each beyond training's own range: blur sigma up to 2.8, scale down to 0.25, corners moved up to 7%, rotation up to 4
# degrees, JPEG quality down to 25, noise sigma up to 14, brightness down to 0.7. The cut edge is new altogether.
STRESS = {
    "heavy_blur": lambda rng, img: cv2.GaussianBlur(img, (0, 0), sigmaX=rng.uniform(3.0, 5.0)),
    "very_low_res": lambda rng, img: low_res(img, rng.uniform(0.10, 0.22)),
    "steep_angle": lambda rng, img: warp(rng, img, rng.uniform(0.10, 0.18), 9.0),
    "heavy_jpeg": lambda rng, img: jpeg(img, rng.randint(5, 15)),
    "strong_noise": lambda rng, img: noisy(rng, img, 22, 40),
    "dim_light": lambda rng, img: noisy(rng, np.clip(img.astype(np.float32) * rng.uniform(0.18, 0.35), 0, 255).astype(np.uint8), 4, 10),
    "cut_edge": lambda rng, img: cut_edge(rng, img),
}
STRESS_NAMES = {"heavy_blur": "Heavy blur", "very_low_res": "Very low resolution", "steep_angle": "Steep angle",
                "heavy_jpeg": "Heavy JPEG", "strong_noise": "Strong sensor noise", "dim_light": "Dim light",
                "cut_edge": "Display cut at the frame's edge"}


def instrument(rng: random.Random):
    """An instrument display, as the counter app photographs: scale or meter LCD, LED, or a meter's screen font.
    Returns (image, label, "weight" or "purity")."""
    r = rng.random()
    if r < 0.7:
        kind = rng.choice(["weight", "purity"])
        return (*synth.draw_7seg(rng, synth.random_label(rng, kind), "lcd" if r < 0.4 else "led"), kind)
    return (*synth.draw_font(rng, synth.random_label(rng, "purity")), "purity")


def stress_set(damage: str, k: int, n: int):
    rng, xs, labs, kinds = random.Random(9300 + k), [], [], []
    for _ in range(n):
        img, lab, kind = instrument(rng)
        xs.append(synth.preprocess(STRESS[damage](rng, synth.degrade(rng, img))))
        labs.append(lab)
        kinds.append(kind)
    return np.stack(xs), labs, kinds


WEIGHT, PURITY = re.compile(r"^\d{1,4}\.\d{1,3}$"), re.compile(r"^\d{2}\.\d{1,2}$")


def valid(kind: str, t: str) -> bool:
    """app.js validReading; "either" when the set doesn't say which instrument it is."""
    w = bool(WEIGHT.match(t)) and float(t) > 0
    p = bool(PURITY.match(t)) and 30 <= float(t) < 100
    return w if kind == "weight" else p if kind == "purity" else (w or p)


def decimals(t: str) -> int:
    return len(t.split(".")[1]) if "." in t else 0


def app_gates(texts, confs, labels, kinds) -> dict:
    """What the counter app lets through: a photographed reading needs confidence 0.6 and a valid format; a live lock
    0.75, a valid format and the instrument's usual decimals (here the true reading's). Only displays the app could
    accept count: a weight shown without a decimal point, say, is never taken from a camera."""
    rows = [(t, c, lab, k) for t, c, lab, k in zip(texts, confs, labels, kinds) if valid(k, lab)]
    wrong = [(t, c, lab, k) for t, c, lab, k in rows if t != lab]
    capture = [w for w in wrong if w[1] >= 0.6 and valid(w[3], w[0])]
    live = [w for w in wrong if w[1] >= 0.75 and valid(w[3], w[0]) and decimals(w[0]) == decimals(w[2])]
    return {"n": len(rows), "wrong": len(wrong), "wrong_passing_capture": len(capture), "wrong_passing_live": len(live),
            "examples_passing_live": [{"truth": lab, "read": t, "conf": round(c, 3)} for t, c, lab, _ in live][:8]}


def read_all(sess: ort.InferenceSession, x: np.ndarray) -> tuple[list[str], list[float]]:
    """Greedy CTC decode with core.js readCrops's confidence, in batches (bench.read does the same one at a time)."""
    texts, confs = [], []
    for i in range(0, len(x), 256):
        logits = sess.run(None, {"image": x[i:i + 256]})[0]
        p = np.exp(logits - logits.max(2, keepdims=True))
        p /= p.sum(2, keepdims=True)
        for b in range(len(p)):
            best, text, conf, prev = p[b].argmax(1), "", 1.0, 0
            for t, k in enumerate(best):
                if k != prev and k != 0:
                    text += synth.CHARS[k - 1]
                    conf = min(conf, float(p[b, t, k]))
                prev = k
            texts.append(text)
            confs.append(conf if text else 0.0)
    return texts, confs


def score(texts: list[str], confs: list[float], labels: list[str]) -> dict:
    n, right = len(labels), [t == lab for t, lab in zip(texts, labels)]
    wrong = n - sum(right)
    out = {"n": n, "exact": round(sum(right) / n, 4), "wrong": wrong}
    for g in GATES:
        passed = [c >= g for c in confs]
        wrong_passed = sum(p and not r for p, r in zip(passed, right))
        out[f"gate_{g}"] = {"accepted": round(sum(passed) / n, 4), "wrong_accepted": wrong_passed,
                            "right_accepted": round(sum(p and r for p, r in zip(passed, right)) / n, 4),
                            "wrong_stopped": round(1 - wrong_passed / wrong, 4) if wrong else None}
    out["wrong_accepted_examples"] = [{"truth": lab, "read": t, "conf": round(c, 3)}
                                      for t, c, lab, r in zip(texts, confs, labels, right) if not r and c >= GATES[-1]][:8]
    return out


def reliability(confs: list[float], right: list[bool]) -> list[dict]:
    edges = [0.0, 0.5, 0.6, 0.75, 0.9, 0.99, 1.0001]
    rows = []
    for lo, hi in zip(edges, edges[1:]):
        idx = [i for i, c in enumerate(confs) if lo <= c < hi]
        if idx:
            ok = sum(right[i] for i in idx)
            rows.append({"conf_from": lo, "conf_to": min(hi, 1.0), "n": len(idx), "right": ok, "exact": round(ok / len(idx), 4)})
    return rows


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=600, help="images per stress set")
    ap.add_argument("--model", default=str(MODEL))
    ap.add_argument("--no-save", action="store_true")
    args = ap.parse_args()
    sess = ort.InferenceSession(args.model, providers=["CPUExecutionProvider"])

    held = {**train.val_sets(), **train.screen_val_set()}
    # which instrument each held-out set shows ("either" for mixed sets); printouts are the checker's, not the app's
    held_kinds = {"scale_lcd": "weight", "meter_lcd": "purity", "led": "either", "meter_screen_font": "purity",
                  "screen_photo": "either"}
    sets, pooled_t, pooled_c, pooled_l, inst = {}, [], [], [], ([], [], [], [])
    for name, (x, labs) in held.items():
        texts, confs = read_all(sess, x.numpy())
        sets[name] = score(texts, confs, labs)
        pooled_t += texts
        pooled_c += confs
        pooled_l += labs
        if name in held_kinds:
            for lst, vals in zip(inst, (texts, confs, labs, [held_kinds[name]] * len(labs))):
                lst += vals
    held_all = score(pooled_t, pooled_c, pooled_l)
    held_app = app_gates(*inst)
    stress = {}
    for k, damage in enumerate(STRESS):
        x, labs, kinds = stress_set(damage, k, args.n)
        texts, confs = read_all(sess, x)
        stress[damage] = {"what": STRESS_NAMES[damage], **score(texts, confs, labs), "app": app_gates(texts, confs, labs, kinds)}

    out = {"what": "How often a wrong reading gets past the app's confidence gates (0.6 to accept a photographed reading, "
                   "0.75 to lock a live one and for the checker's printed figures). Confidence alone; the app's format "
                   "checks and the live lock's nudged boxes stop more. Synthetic images, not real photos.",
           "date": date.today().isoformat(), "model": Path(args.model).name, "gates": list(GATES),
           "held_out": {"all": held_all, "sets": sets, "app_instrument_displays": held_app},
           "stress": stress,
           "stress_note": "Each stress set: 600 instrument displays (LCD, LED, meter screen font) with the usual photo "
                          "damage plus one kind of damage beyond anything in training (seeds 9300 and up). Steep angles "
                          "move the corners inward only, so no digit leaves the picture; the cut-edge set clips the "
                          "display on one side and keeps the whole reading as the label.",
           "reliability_held_out": reliability(pooled_c, [t == lab for t, lab in zip(pooled_t, pooled_l)])}
    if not args.no_save:
        (ROOT / "results/confidence.json").write_text(json.dumps(out, indent=2) + "\n")
    brief = {"held_out": {**{k: held_all[k] for k in ("n", "exact", "wrong", "gate_0.6", "gate_0.75")}, "app": held_app},
             "stress": {k: {f: v[f] for f in ("exact", "wrong", "gate_0.6", "gate_0.75", "app")} for k, v in stress.items()},
             "reliability": out["reliability_held_out"]}
    print(json.dumps(brief, indent=1))


if __name__ == "__main__":
    main()
