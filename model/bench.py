"""Measure the display reader on real photos: the number the synthetic results can't give.

    python model/bench.py                 # reads data/real/, writes the results
    python model/bench.py FOLDER --dry-run

Name each photo by what the display shows: 20.40.jpg, 20.40_2.jpg, 91.60_meter.jpg (anything after "_" is ignored).
Each photo is read three ways: the middle 80% of the width at 3.6:1 (where the camera's guide frame sits), the whole
photo, and the app's gallery search (176 boxes, clear winner only), so you can tell framing problems from reading ones. The app's own rule decides what it would accept: the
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


def search_rects(w: int, h: int, aspect: float = 3.6) -> list[tuple[float, float, float, float]]:
    """The counter app's gallery search (core.js searchRects): 176 boxes."""
    out = []
    for fw in (0.9, 0.7, 0.55, 0.42):
        for ar in (aspect, aspect * 0.75):
            bw, bh = w * fw, min(h, w * fw / ar)
            for cx in ((0.5,) if fw > 0.6 else (0.32, 0.5, 0.68)):
                for k in range(11):
                    cy = 0.2 + k * 0.06
                    out.append((min(max(0, w * cx - bw / 2), w - bw), min(max(0, h * cy - bh / 2), h - bh), bw, bh))
    return out


def read_best(sess, rgb, valid, margin=2.0, min_votes=3):
    """core.js readBest: the valid reading most boxes agree on, only if it is a clear winner; else None."""
    tally = {}
    for x, y, bw, bh in search_rects(rgb.shape[1], rgb.shape[0]):
        text, conf = read(sess, rgb[round(y):round(y + bh), round(x):round(x + bw)])
        if text and valid(text):
            t = tally.setdefault(text, [0.0, 0])
            t[0] += conf
            t[1] += 1
    ranked = sorted(tally.items(), key=lambda kv: -kv[1][0])
    if not ranked:
        return None
    text, (score, votes) = ranked[0]
    if votes < min_votes or (len(ranked) > 1 and score < margin * ranked[1][1][0]):
        return None
    return text


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    dry = "--dry-run" in sys.argv
    folder = Path(args[0]) if args else ROOT / "data/real"
    if not folder.exists():
        sys.exit(f"No folder {folder}. Put photos named by their reading there (for example 20.40.jpg).")
    sess = ort.InferenceSession(str(MODEL), providers=["CPUExecutionProvider"])
    rows, skipped, other = [], [], []
    for f in sorted(folder.iterdir()):
        if f.suffix.lower() not in {".jpg", ".jpeg", ".png", ".webp"}:
            if f.is_file() and not f.name.startswith("."):   # an iPhone's .heic, say: said, not dropped unseen
                other.append(f.name)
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
        searched = read_best(sess, rgb, lambda t: bool(ACCEPT.match(t)))
        rows.append({"file": f.name, "label": label, "gallery_search": searched,
                     "app_crop": {"read": crop_text, "conf": round(crop_conf, 3), "correct": crop_text == label,
                                  "app_would_accept": accepted},
                     "whole_photo": {"read": whole_text, "conf": round(whole_conf, 3), "correct": whole_text == label}})
    not_read = f"Not read, not a .jpg, .png or .webp (convert photos to .jpg first): {', '.join(other)}" if other else ""
    if not rows:
        sys.exit(f"No usable photos in {folder}. Skipped: {skipped or 'none found'}. {not_read}".strip())
    n = len(rows)
    summary = {
        "n": n,
        "exact": round(sum(r["app_crop"]["correct"] for r in rows) / n, 4),
        "exact_whole_photo": round(sum(r["whole_photo"]["correct"] for r in rows) / n, 4),
        "wrong_but_accepted": sum(r["app_crop"]["app_would_accept"] and not r["app_crop"]["correct"] for r in rows),
        "asked_retake": sum(not r["app_crop"]["app_would_accept"] for r in rows),
        "gallery_search": {"correct": sum(r["gallery_search"] == r["label"] for r in rows),
                           "declined": sum(r["gallery_search"] is None for r in rows),
                           "wrong": sum(r["gallery_search"] not in (None, r["label"]) for r in rows)},
        "note": "Photos of real displays, cropped as the counter app crops a gallery photo. 'wrong_but_accepted' "
                "counts readings the app would have taken without asking for a retake.",
    }
    for r in rows:
        c = r["app_crop"]
        mark = "ok    " if c["correct"] else ("WRONG " if c["app_would_accept"] else "retake")
        print(f"{mark} {r['file']:<28} shows {r['label']:<8} read {c['read'] or '-':<8} conf {c['conf']:.2f}"
              f"   whole photo: {r['whole_photo']['read'] or '-'}   search: {r['gallery_search'] or 'declined'}")
    print(json.dumps(summary, indent=2))
    if skipped:
        print("skipped (name doesn't start with a reading, or unreadable):", ", ".join(skipped))
    if not_read:
        print(not_read)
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
