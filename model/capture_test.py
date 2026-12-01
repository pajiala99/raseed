"""The counter app's Capture button on the phone-at-a-laptop photos of model/screen_test.py.

Capture reads one photo. Rule in the app until 1 Dec 2026 ("plain", app.js camShot): a valid reading at confidence 0.6 or more
is taken as it is; otherwise the 27 nudged boxes must give a clear winner, or the app asks for a retake. The rule
tried here also asks the guide at 3 sizes and 3 heights (the live lock's 9 boxes, core.js nudgeRects) to agree before a
confident first read is taken, and falls back to the 27 boxes when they don't ("confirm9", in the app since then). Each trial's display, pose and frames
come from the same random streams as screen_test.py, so these are the same photos; a photo is taken at frame 0 (a
quick press) and at frame 7 (after holding for a second and a half).

    .venv/bin/python model/capture_test.py [--n 1800] [--seeds 7,99] [--no-save]
"""
from __future__ import annotations

import argparse
import json
import random
import sys
from datetime import date
from pathlib import Path

import onnxruntime as ort

sys.path.insert(0, str(Path(__file__).resolve().parent))
import screen_test as S  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
CAPTURE_CONF, FRAMES_TAKEN = 0.6, (0, 7)
RULES = ("plain", "confirm9")


def capture(sess, frame, guide, mode, rule: str):
    """One press of Capture -> the reading the app would take, or None for a retake."""
    got, conf = S.read(sess, S.crop_canvas(frame, guide))
    boxes = S.jitter_rects(guide, frame.shape[1], frame.shape[0])
    ok = lambda t: S.valid(mode, t)   # noqa: E731
    if ok(got) and conf >= CAPTURE_CONF:
        if rule == "plain":
            return got
        nine = S.read_best(sess, frame, [boxes[k] for k in S.SUBSETS["vote9v"]], ok)
        if nine is not None and S.same(nine, got):
            return got
    return S.read_best(sess, frame, boxes, ok)   # the 27 nudged boxes, clear winner only


def trial(seed: int, i: int, sess) -> list[dict]:
    rng = random.Random(f"{seed}:{i}")   # screen_test.trial's stream, so the same display, pose and frames
    mode = ("scale", "led", "meter")[i % 3]
    text = S.reading(rng, mode)
    canvas, box = S.instrument(mode, text)
    dpr = rng.choice([1, 2])
    pose = S.random_pose(rng)
    soft = S.lens(S.on_screen(canvas, dpr), box, pose)
    out = []
    for f in FRAMES_TAKEN:
        frame, guide = S.photograph(soft, box, pose, random.Random(f"{seed}:{i}:{f}"))
        row = {"mode": mode, "truth": text, "frame": f}
        for rule in RULES:
            row[rule] = capture(sess, frame, guide, mode, rule)
        out.append(row)
    return out


def summary(rows: list[dict], rule: str) -> dict:
    took = [r for r in rows if r[rule] is not None]
    wrong = [r for r in took if not S.same(r[rule], r["truth"])]
    return {"photos": len(rows), "right": len(took) - len(wrong), "wrong": len(wrong), "retake": len(rows) - len(took),
            "wrong_cases": [{"mode": r["mode"], "truth": r["truth"], "read": r[rule], "frame": r["frame"]} for r in wrong][:12]}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=1800)
    ap.add_argument("--seeds", default="7,99")
    ap.add_argument("--no-save", action="store_true")
    args = ap.parse_args()
    sess = ort.InferenceSession(str(S.MODEL), providers=["CPUExecutionProvider"])
    seeds = [int(x) for x in args.seeds.split(",")]
    by_seed = {}
    for seed in seeds:
        rows = [r for i in range(args.n) for r in trial(seed, i, sess)]
        by_seed[str(seed)] = {rule: summary(rows, rule) for rule in RULES}
    out = {"what": "One press of Capture on simulated phone photos of the /instrument/ test display on a laptop screen "
                   "(screen_test.py's photos, frames 0 and 7 of each trial). Not real photos.",
           "date": date.today().isoformat(), "seeds": seeds, "model": S.MODEL.name, "shipped": "confirm9",
           "rules": {"plain": "a valid reading at confidence 0.6 or more is taken; otherwise a clear winner of the 27 "
                              "nudged boxes, or a retake (app.js camShot until 1 Dec 2026)",
                     "confirm9": "the same, but a confident first read is taken only if the 9 boxes of the live lock "
                                 "agree; otherwise the 27 boxes decide"},
           "by_seed": by_seed}
    if not args.no_save:
        (ROOT / "results/capture_test.json").write_text(json.dumps(out, indent=2) + "\n")
    print(json.dumps({seed: {rule: {k: v for k, v in res.items() if k != "wrong_cases"} for rule, res in rules.items()}
                      for seed, rules in by_seed.items()}, indent=1))


if __name__ == "__main__":
    main()
