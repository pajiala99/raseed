"""Measure the display reader on real photos: the number the synthetic results can't give.

    python model/bench.py                 # reads data/real/, writes the results
    python model/bench.py FOLDER --dry-run

Name each photo by what the display shows: 20.40.jpg, 20.40_2.jpg, 91.60_meter.jpg (anything after "_" is ignored).
Each photo is cropped the way the counter app crops a gallery photo (the middle 80% of the width, 3.6:1) and also read
whole, so you can tell a framing problem from a reading problem. The app's own rule decides what it would accept: the
right format and a confidence of at least 0.6. A wrong reading the app would accept is the number that matters most.

Writes results/real_photos.json (every photo) and a summary into results/model_metrics.json, which the dashboard's
"Real phone photos" tile shows. Then run model/report.py to put the summary in the README.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

import cv2
import numpy as np
import onnxruntime as ort

sys.path.insert(0, str(Path(__file__).resolve().parent))
import synth  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
MODEL = ROOT / "raseed/ui/app/model/reader_int8.onnx"
LABEL = re.compile(r"^(\d{1,4}(?:\.\d{1,3})?)(?:_|$)")
ACCEPT = re.compile(r"^\d{1,4}\.\d{1,3}$")   # what the app accepts as a reading (app.js cropGuide)


def app_crop(rgb: np.ndarray) -> np.ndarray:
    """cropGuide's gallery path: 80% of the width, 3.6:1, centred."""
    h, w = rgb.shape[:2]
    sw, sx = w * 0.8, w * 0.1
    sh = sw / 3.6
    sy = (h - sh) / 2
    return rgb[max(0, round(sy)):round(sy + sh), round(sx):round(sx + sw)]


def read(sess: ort.InferenceSession, rgb: np.ndarray) -> tuple[str, float]:
    """Greedy CTC decode; confidence = the least certain character, as core.js readCrops reports it."""
    logits = sess.run(None, {"image": synth.preprocess(rgb)[None]})[0][0]
    p = np.exp(logits - logits.max(1, keepdims=True))
    p /= p.sum(1, keepdims=True)
    best, text, conf, prev = p.argmax(1), "", 1.0, 0
    for t, k in enumerate(best):
        if k != prev and k != 0:
            text += synth.CHARS[k - 1]
            conf = min(conf, float(p[t, k]))
        prev = k
    return text, (conf if text else 0.0)


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    dry = "--dry-run" in sys.argv
    folder = Path(args[0]) if args else ROOT / "data/real"
    if not folder.exists():
        sys.exit(f"No folder {folder}. Put photos named by their reading there (for example 20.40.jpg).")
    sess = ort.InferenceSession(str(MODEL), providers=["CPUExecutionProvider"])
    rows, skipped = [], []
    for f in sorted(folder.iterdir()):
        if f.suffix.lower() not in {".jpg", ".jpeg", ".png", ".webp"}:
            continue
        m = LABEL.match(f.stem)
        bgr = cv2.imread(str(f), cv2.IMREAD_COLOR)   # applies the phone's EXIF rotation
        if not m or bgr is None:
            skipped.append(f.name)
            continue
        rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
        label = m.group(1)
        crop_text, crop_conf = read(sess, app_crop(rgb))
        whole_text, whole_conf = read(sess, rgb)
        accepted = bool(ACCEPT.match(crop_text)) and crop_conf >= 0.6
        rows.append({"file": f.name, "label": label,
                     "app_crop": {"read": crop_text, "conf": round(crop_conf, 3), "correct": crop_text == label,
                                  "app_would_accept": accepted},
                     "whole_photo": {"read": whole_text, "conf": round(whole_conf, 3), "correct": whole_text == label}})
    if not rows:
        sys.exit(f"No usable photos in {folder}. Skipped: {skipped or 'none found'}")
    n = len(rows)
    summary = {
        "n": n,
        "exact": round(sum(r["app_crop"]["correct"] for r in rows) / n, 4),
        "exact_whole_photo": round(sum(r["whole_photo"]["correct"] for r in rows) / n, 4),
        "wrong_but_accepted": sum(r["app_crop"]["app_would_accept"] and not r["app_crop"]["correct"] for r in rows),
        "asked_retake": sum(not r["app_crop"]["app_would_accept"] for r in rows),
        "note": "Photos of real displays, cropped as the counter app crops a gallery photo. 'wrong_but_accepted' "
                "counts readings the app would have taken without asking for a retake.",
    }
    for r in rows:
        c = r["app_crop"]
        mark = "ok    " if c["correct"] else ("WRONG " if c["app_would_accept"] else "retake")
        print(f"{mark} {r['file']:<28} shows {r['label']:<8} read {c['read'] or '-':<8} conf {c['conf']:.2f}"
              f"   whole photo: {r['whole_photo']['read'] or '-'}")
    print(json.dumps(summary, indent=2))
    if skipped:
        print("skipped (name doesn't start with a reading, or unreadable):", ", ".join(skipped))
    if dry:
        return
    (ROOT / "results/real_photos.json").write_text(json.dumps({"summary": summary, "photos": rows}, indent=2))
    mp = ROOT / "results/model_metrics.json"
    metrics = json.loads(mp.read_text())
    metrics["real_photos"] = summary
    mp.write_text(json.dumps(metrics, indent=2))
    print("wrote results/real_photos.json and the real_photos block of results/model_metrics.json")


if __name__ == "__main__":
    main()
