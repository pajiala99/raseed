"""How the reader copes with the jury's most likely test: a phone camera pointed at the simulated instrument page
(/instrument/) on a laptop screen. Simulated, not real photos; it stands in until real ones exist.

    python model/screen_test.py            # 1,800 trials under both lock rules, writes results/screen_test.json
    python model/screen_test.py --n 60 --no-save --show out/screen_samples.png

Each trial:
1. draws the display exactly as raseed/ui/instrument/index.html does (same seven-segment geometry as core.js
   drawSeg, the same three looks and the same random readings);
2. puts it on a laptop screen: device pixels at 1x or 2x, each split into red, green and blue stripes with a dark
   gap, so the camera's sampling of the pixel grid makes moire the way a real photo of a screen does;
3. photographs it through a phone camera: the guide crop of a 1080-wide portrait frame (80% of the width, 3.6:1,
   as app.js guideRect), tilt and perspective from a hand-held phone, defocus, exposure and gamma, white balance,
   reflections that lift the screen's blacks, an occasional glare patch, sensor noise and JPEG;
4. reads it the way the app does: cropCanvas to 320 wide, then the same preprocessing as the app, the shipped int8
   model and greedy CTC decoding. Live reading locks a value after three identical reads in a row with confidence of
   at least 0.75 (app.js startLive), and then only if 27 boxes nudged around the guide clearly agree (core.js
   jitterRects and readBest). Both rules run on the same photos, in one pass. Each trial gets up to 15 frames (3 s at the
   app's 5 reads a second) with a little hand shake and fresh noise between frames.

Reported: single-frame exact reads, how often a value locks within 3 seconds, and how often a locked value is
wrong, the number that matters most.
"""
from __future__ import annotations

import argparse
import json
import math
import random
import re
import sys
from datetime import date
from pathlib import Path

import cv2
import numpy as np
import onnxruntime as ort
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bench import read  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
MODEL = ROOT / "raseed/ui/app/model/reader_int8.onnx"
FONT = "/System/Library/Fonts/Helvetica.ttc"

# instrument/index.html STYLES
STYLES = {
    "scale": dict(body="#2a2826", screen="#B9C4A8", digit="#262a22", ghost="#a7b296", unit="g", name="SIMULATED SCALE", lo=2, hi=48),
    "led": dict(body="#121212", screen="#0a0606", digit="#ff4a36", ghost="#2a0f0c", unit="g", name="SIMULATED SCALE", lo=2, hi=48),
    "meter": dict(body="#22282b", screen="#0d1512", digit="#6CF0A8", ghost="#16241e", unit="Au %", name="SIMULATED PURITY METER", lo=75, hi=99.5),
}
SEG = {"0": "abcdef", "1": "bc", "2": "abged", "3": "abgcd", "4": "fgbc", "5": "afgcd", "6": "afgedc", "7": "abc",
       "8": "abcdefg", "9": "abcdfg"}
LOCK_RUN, LOCK_CONF, FRAMES = 3, 0.75, 15
RULES = ("three_reads", "three_reads_then_vote", "three_reads_then_vote9v", "three_reads_then_vote9v_dp")
SHIPPED = "three_reads_then_vote9v_dp"   # app.js startLive: core.js nudgeRects, and liveValid's decimals check
# Subsets of jitter_rects (index = size*9 + sideways*3 + vertical). Tried on seeds 7 and 99 (3,600 photos): all 27 boxes
# 3 wrong locks; 3 sizes x 3 heights (vote9v) 4 wrong, same share locked, a third of the work, so the app uses it;
# 3 sizes x 3 sideways shifts 7 wrong; the 18 boxes off the middle height 3 wrong but 1.6 points fewer locked.
SUBSETS = {"vote9v": [3, 4, 5, 12, 13, 14, 21, 22, 23]}   # 3 sizes x 3 heights, no sideways shift
# _dp: reads must also show the instrument's number of decimals, which the app learns from two confirmed receipts. The
# test display always shows two. Seeds 7 and 99: wrong locks 2 -> 1 and 2 -> 2, right locks 1,750 -> 1,751 and
# 1,735 -> 1,738; it only ever removes a cut-off last digit (39.51 locked as 39.5). With reader version 1 (seed 7) it
# took wrong locks from 5 to 3, a dropped and an extra last digit. Dropping the smaller size (6 boxes) gave 2 more right
# locks on each seed with version 2 and the same wrong ones, but with version 1 it let a phantom leading 1 through
# (36.12 locked as 136.12): the smaller boxes stay, in case real displays bring that failure back.
WEIGHT, PURITY = re.compile(r"^\d{1,4}\.\d{1,3}$"), re.compile(r"^\d{2}\.\d{1,2}$")


def valid(mode: str, t: str) -> bool:
    """app.js validReading: a weight like 20.40, or a purity from 30 to 100 with its decimal point."""
    if mode == "meter":
        return bool(PURITY.match(t)) and 30 <= float(t) < 100
    return bool(WEIGHT.match(t)) and float(t) > 0


def valid_dp(mode: str, t: str, dp: int = 2) -> bool:
    """valid, and with as many decimals as this instrument showed on the last signed receipts (the test display
    always shows two)."""
    return valid(mode, t) and len(t.split(".")[1]) == dp


def same(a: str | None, b: str) -> bool:
    """Same value as the app stores it (milligrams or hundredths of a percent): 37.8 and 37.80 are one weight."""
    try:
        return a is not None and round(float(a) * 1000) == round(float(b) * 1000)
    except ValueError:
        return False


def rgb(hexcolor: str) -> tuple[int, int, int]:
    h = hexcolor.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def reading(rng: random.Random, mode: str) -> str:
    """instrument/index.html rand()."""
    s = STYLES[mode]
    if mode == "meter":
        v = 91.6 + (rng.random() - 0.65) * 1.2 if rng.random() < 0.6 else s["lo"] + rng.random() * (s["hi"] - s["lo"])
    else:
        v = s["lo"] + rng.random() * (s["hi"] - s["lo"])
    return f"{v:.2f}"


def seg_polys(x0, y0, w, h, t):
    """core.js segPolys."""
    l, r, top, mid, bot, g = x0 + t / 2, x0 + w - t / 2, y0 + t / 2, y0 + h / 2, y0 + h - t / 2, t * 0.15
    hs = lambda a, b, cy: [(a, cy), (a + t / 2, cy - t / 2), (b - t / 2, cy - t / 2), (b, cy), (b - t / 2, cy + t / 2), (a + t / 2, cy + t / 2)]  # noqa: E731
    vs = lambda cx, a, b: [(cx, a), (cx + t / 2, a + t / 2), (cx + t / 2, b - t / 2), (cx, b), (cx - t / 2, b - t / 2), (cx - t / 2, a + t / 2)]  # noqa: E731
    return {"a": hs(l + g, r - g, top), "g": hs(l + g, r - g, mid), "d": hs(l + g, r - g, bot), "f": vs(l, top + g, mid - g),
            "b": vs(r, top + g, mid - g), "e": vs(l, mid + g, bot - g), "c": vs(r, mid + g, bot - g)}


def draw_seg(d: ImageDraw.ImageDraw, text: str, x: float, y: float, h: float, color, ghost=None, k: int = 1) -> float:
    """core.js drawSeg (no pen strokes), drawn at k times the size for antialiasing. Returns the end x, unscaled."""
    w, t = h * 0.52, h * 0.12
    space = w * 0.32
    for i, c in enumerate(text):
        if c == ".":
            continue
        polys = seg_polys(x, y, w, h, t)
        if ghost:
            for p in polys.values():
                d.polygon([(px * k, py * k) for px, py in p], fill=ghost)
        for s in SEG[c]:
            d.polygon([(px * k, py * k) for px, py in polys[s]], fill=color)
        if i + 1 < len(text) and text[i + 1] == ".":
            r = t * 0.62
            cx = x + w + space * 0.45
            d.rectangle([(cx - r) * k, (y + h - 2 * r) * k, (cx + r) * k, (y + h) * k], fill=color)
        x += w + space
    return x


def instrument(mode: str, text: str) -> tuple[np.ndarray, tuple[float, float, float, float]]:
    """The 1200x520 instrument canvas, and the box around the digits and unit (x, y, w, h)."""
    s, k = STYLES[mode], 2
    img = Image.new("RGB", (1200 * k, 520 * k), rgb("#151311"))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([40 * k, 30 * k, 1160 * k, 490 * k], 38 * k, fill=rgb(s["body"]))
    d.text((90 * k, 64 * k), s["name"], fill=rgb("#8e877d"), font=ImageFont.truetype(FONT, 22 * k))
    d.text((90 * k, 440 * k), "Raseed test display · not a measurement", fill=rgb("#6f6a62"), font=ImageFont.truetype(FONT, 18 * k))
    d.rounded_rectangle([90 * k, 110 * k, 1110 * k, 410 * k], 14 * k, fill=rgb(s["screen"]))
    h = 190
    w = draw_seg(ImageDraw.Draw(Image.new("RGB", (8, 8))), text, 0, 0, h, (0, 0, 0))
    x0, y0 = 90 + (1020 - w - 110) / 2, 110 + (300 - h) / 2
    draw_seg(d, text, x0, y0, h, rgb(s["digit"]), rgb(s["ghost"]), k)
    font = ImageFont.truetype(FONT, 40 * k)
    d.text(((x0 + w + 24) * k, (y0 + h - 6) * k), s["unit"], fill=rgb(s["digit"]), font=font, anchor="ls")
    unit_w = font.getlength(s["unit"]) / k
    arr = cv2.resize(np.asarray(img), (1200, 520), interpolation=cv2.INTER_AREA)
    return arr, (x0, y0, w + 24 + unit_w, h)


def on_screen(canvas: np.ndarray, dpr: int) -> np.ndarray:
    """The canvas as a laptop panel shows it: 1100 CSS px wide at dpr device pixels each, every device pixel split into
    red, green and blue stripes. On a 1x panel the dark rows between pixel rows are added too (on 2x they are too fine
    to matter). The camera sampling this grid is what makes moire."""
    dev = cv2.resize(canvas, (1100 * dpr, round(520 * 1100 / 1200) * dpr), interpolation=cv2.INTER_AREA).astype(np.float32)
    h, w, _ = dev.shape
    sub = np.zeros((h, w * 3, 3), np.float32)
    for c in range(3):
        sub[:, c::3, c] = dev[..., c] * 3   # each stripe lights a third of the pixel
    if dpr == 1:
        sub = np.repeat(sub, 3, axis=0)
        sub[2::3] *= 0.35
        sub *= 3 / 2.35
    return sub


def photograph(soft: np.ndarray, box, pose: dict, frame_rng: random.Random) -> tuple[np.ndarray, list[float]]:
    """Part of a portrait 1080x1920 camera frame looking at the screen (`soft`: the subpixel image after the lens):
    the guide (80% of 1080 wide at 3.6:1, app.js guideRect) and a margin around it, so nudged boxes can be cut too.
    Returns (frame, guide rect [x, y, w, h]). pose holds the hand's position; frame_rng adds shake and noise."""
    gw, gh = 864, 240
    fw, fh = round(gw * 1.3), round(gh * 1.5)
    ox, oy = (fw - gw) / 2, (fh - gh) / 2
    bx, by, bw, bh = box
    s = min(gh * pose["fill"] / bh, gw * 0.92 / bw)   # the digits fill pose["fill"] of the guide's height
    cx = gw / 2 + (pose["dx"] + frame_rng.gauss(0, 0.012)) * gw
    cy = gh / 2 + (pose["dy"] + frame_rng.gauss(0, 0.015)) * gh
    ang = math.radians(pose["rot"] + frame_rng.gauss(0, 0.4))
    src = np.float32([[bx, by], [bx + bw, by], [bx + bw, by + bh], [bx, by + bh]])   # TL TR BR BL, canvas px
    rot = np.array([[math.cos(ang), -math.sin(ang)], [math.sin(ang), math.cos(ang)]], np.float32)
    dst = (src - src.mean(0)) @ rot.T * s + np.float32([cx + ox, cy + oy])
    # keystone from tilting the phone: a > 0 makes the left edge taller than the right, b > 0 the top wider than the bottom
    a, b, hh, hw = pose["tilt_x"], pose["tilt_y"], bh * s / 2, bw * s / 2
    dst += np.float32([[-b * hw, -a * hh], [b * hw, a * hh], [-b * hw, -a * hh], [b * hw, a * hh]])
    sub_src = src * np.float32([soft.shape[1] / 1200, soft.shape[0] / 520])
    hmat = cv2.getPerspectiveTransform(sub_src, dst.astype(np.float32))
    img = cv2.warpPerspective(soft, hmat, (fw, fh), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=(20, 18, 16))
    img = cv2.GaussianBlur(img, (0, 0), pose["defocus"] + abs(frame_rng.gauss(0, 0.2)))
    img = img * pose["gain"] * np.float32(pose["wb"]) + pose["lift"]   # exposure, white balance, reflections
    if pose["glare"]:
        yy, xx = np.mgrid[0:fh, 0:fw].astype(np.float32)
        gx, gy, r = pose["glare"]
        gx, gy = ox + gx * gw, oy + gy * gh
        img += 200 * pose["glare_k"] * np.exp(-(((xx - gx) ** 2 + (yy - gy) ** 2) / (2 * (r * gw) ** 2)))[..., None]
    img = 255 * (np.clip(img, 0, 255) / 255) ** pose["gamma"]
    img += np.random.default_rng(frame_rng.randint(0, 2**31)).normal(0, pose["noise"], img.shape)
    img = np.clip(img, 0, 255).astype(np.uint8)
    _, enc = cv2.imencode(".jpg", cv2.cvtColor(img, cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, pose["jpeg"]])
    return cv2.cvtColor(cv2.imdecode(enc, cv2.IMREAD_COLOR), cv2.COLOR_BGR2RGB), [ox, oy, gw, gh]


def crop_canvas(frame: np.ndarray, rect) -> np.ndarray:
    """core.js cropCanvas: the box, scaled down to at most 320 wide."""
    x, y, w, h = (round(v) for v in rect)
    c = frame[max(0, y):y + h, max(0, x):x + w]
    scale = min(1.0, 320 / c.shape[1])
    return cv2.resize(c, (max(1, round(c.shape[1] * scale)), max(1, round(c.shape[0] * scale))), interpolation=cv2.INTER_AREA)


def jitter_rects(rect, W: int, H: int) -> list[list[float]]:
    """core.js jitterRects: 27 nudged boxes around the guide."""
    x, y, w, h = rect
    out = []
    for s in (0.88, 1, 1.14):
        for dx in (-0.06, 0, 0.06):
            for dy in (-0.12, 0, 0.12):
                nw, nh = w * s, h * s
                nx, ny = max(0, x + (w - nw) / 2 + dx * w), max(0, y + (h - nh) / 2 + dy * h)
                cw, ch = min(W - nx, nw), min(H - ny, nh)
                if cw > 8 and ch > 8:
                    out.append([nx, ny, cw, ch])
    return out


def clear_winner(reads, ok, margin=2.0, min_votes=3):
    """core.js readBest's rule on reads already made: at least three agree, twice the runner-up's score."""
    tally = {}
    for text, conf in reads:
        if text and ok(text):
            t = tally.setdefault(text, [0.0, 0])
            t[0] += conf
            t[1] += 1
    ranked = sorted(tally.items(), key=lambda kv: -kv[1][0])
    if not ranked or ranked[0][1][1] < min_votes or (len(ranked) > 1 and ranked[0][1][0] < margin * ranked[1][1][0]):
        return None
    return ranked[0][0]


def read_best(sess, frame, rects, ok, margin=2.0, min_votes=3):
    """core.js readBest: a clear winner only (at least three boxes agree, twice the score of the runner-up)."""
    tally = {}
    for r in rects:
        text, conf = read(sess, crop_canvas(frame, r))
        if text and ok(text):
            t = tally.setdefault(text, [0.0, 0])
            t[0] += conf
            t[1] += 1
    ranked = sorted(tally.items(), key=lambda kv: -kv[1][0])
    if not ranked or ranked[0][1][1] < min_votes or (len(ranked) > 1 and ranked[0][1][0] < margin * ranked[1][1][0]):
        return None
    return ranked[0][0]


def lens(screen: np.ndarray, box, pose: dict) -> np.ndarray:
    """The lens's blur, in the screen's own pixels: pose["lens"] camera pixels at this distance. Kept small, so the
    sensor still samples the pixel grid and aliases."""
    gh, bh = 240, box[3]
    s = gh * pose["fill"] / bh
    sx, sy = pose["lens"] * screen.shape[1] / 1200 / s, pose["lens"] * screen.shape[0] / 520 / s
    return cv2.GaussianBlur(screen, (0, 0), sigmaX=max(sx, 0.05), sigmaY=max(sy, 0.05))


def random_pose(rng: random.Random) -> dict:
    return {
        "fill": rng.uniform(0.5, 0.95), "dx": rng.uniform(-0.08, 0.08), "dy": rng.uniform(-0.08, 0.08),
        "rot": rng.uniform(-6, 6), "tilt_x": rng.uniform(-0.12, 0.12), "tilt_y": rng.uniform(-0.12, 0.12),
        "lens": rng.uniform(0.15, 0.6), "defocus": rng.uniform(0.3, 2.2),
        "gain": rng.uniform(0.65, 1.35), "gamma": rng.uniform(0.75, 1.35), "lift": rng.uniform(0, 45),
        "wb": [rng.uniform(0.85, 1.15), 1.0, rng.uniform(0.85, 1.15)],
        "glare": (rng.uniform(0.1, 0.9), rng.uniform(0.1, 0.9), rng.uniform(0.08, 0.3)) if rng.random() < 0.3 else None,
        "glare_k": rng.uniform(0.3, 0.9), "noise": rng.uniform(1.5, 9), "jpeg": rng.randint(60, 95),
    }


def trial(seed: int, i: int, sess, keep: list | None = None) -> dict:
    """Trial i under both lock rules at once. Its display, pose and frames come from its own random stream, so the
    rules see exactly the same photos; each rule keeps its own state and stops at its own lock."""
    rng = random.Random(f"{seed}:{i}")
    mode = ("scale", "led", "meter")[i % 3]
    text = reading(rng, mode)
    canvas, box = instrument(mode, text)
    dpr = rng.choice([1, 2])
    pose = random_pose(rng)
    soft = lens(on_screen(canvas, dpr), box, pose)
    rules = {name: {"run": 0, "last": None, "locked": None, "frames": FRAMES, "vetoed": 0} for name in RULES}
    reads = []
    for f in range(FRAMES):
        frame, guide = photograph(soft, box, pose, random.Random(f"{seed}:{i}:{f}"))
        crop = crop_canvas(frame, guide)
        got, conf = read(sess, crop)
        reads.append(got)
        if keep is not None and f == 0:
            keep.append((crop, text, got))
        jitter = None   # the 27 nudged boxes' reads for this frame, read once whichever vote needs them
        for name, st in rules.items():
            if st["locked"] is not None:
                continue
            ok = valid_dp if name.endswith("_dp") else valid
            confident = conf >= LOCK_CONF and ok(mode, got)   # app.js startLive: validReading && conf >= 0.75
            st["run"] = st["run"] + 1 if confident and got == st["last"] else (1 if confident else 0)
            st["last"] = got if confident else None
            if st["run"] < LOCK_RUN:
                continue
            if name != "three_reads":   # app.js startLive: the nudged boxes must clearly agree first
                if jitter is None:
                    jitter = [read(sess, crop_canvas(frame, r)) for r in jitter_rects(guide, frame.shape[1], frame.shape[0])]
                sub = SUBSETS.get(name.split("_then_")[-1].removesuffix("_dp"))
                reads_used = [jitter[k] for k in sub] if sub and len(jitter) == 27 else jitter
                agreed = clear_winner(reads_used, lambda t: ok(mode, t)) or ""
                if not same(agreed, got):
                    st["vetoed"] += 1
                    st["run"], st["last"] = 0, None
                    continue
            st["locked"], st["frames"] = got, f + 1
        if all(st["locked"] is not None for st in rules.values()):
            break
    return {name: {"mode": mode, "dpr": dpr, "truth": text, "first": reads[0], "frames": st["frames"],
                   "frame_exact": sum(same(g, text) for g in reads[:st["frames"]]) / st["frames"], "locked": st["locked"],
                   "first_frame_exact": same(reads[0], text), "vetoed": st["vetoed"]} for name, st in rules.items()}


def summary(rows: list[dict]) -> dict:
    locked = [r for r in rows if r["locked"] is not None]
    return {"trials": len(rows),
            "first_frame_exact": round(sum(r["first_frame_exact"] for r in rows) / len(rows), 4),
            "all_frames_exact": round(sum(r["frame_exact"] * r["frames"] for r in rows) / sum(r["frames"] for r in rows), 4),
            "locked_within_3s": round(len(locked) / len(rows), 4),
            "locked_right": sum(same(r["locked"], r["truth"]) for r in locked),
            "locked_wrong": sum(not same(r["locked"], r["truth"]) for r in locked),
            "median_frames_to_lock": sorted(r["frames"] for r in locked)[len(locked) // 2] if locked else None,
            "locks_vetoed": sum(r["vetoed"] for r in rows)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=1800)
    ap.add_argument("--seed", type=int, default=7)
    ap.add_argument("--show", help="write a contact sheet of first frames to this path")
    ap.add_argument("--no-save", action="store_true", help="print only; leave results/ alone")
    ap.add_argument("--model", default=str(MODEL), help="ONNX model to test (default: the shipped 8-bit reader)")
    ap.add_argument("--out", default=str(ROOT / "results/screen_test.json"))
    args = ap.parse_args()
    sess = ort.InferenceSession(args.model, providers=["CPUExecutionProvider"])
    keep = [] if args.show else None
    trials = [trial(args.seed, i, sess, keep) for i in range(args.n)]
    rules = {}
    for name in RULES:
        rows = [t[name] for t in trials]
        rules[name] = {"overall": summary(rows), "by_display": {m: summary([r for r in rows if r["mode"] == m]) for m in STYLES},
                       "wrong_locks": [{k: r[k] for k in ("mode", "truth", "locked", "dpr")} for r in rows
                                       if r["locked"] is not None and not same(r["locked"], r["truth"])]}
    out = {"what": "Simulated phone-camera photos of the /instrument/ test display on a laptop screen (RGB subpixels, "
                   "moire, tilt, defocus, exposure, white balance, reflections, glare, noise, JPEG), read by the shipped "
                   "int8 model the way the counter app reads live. Not real photos.",
           "date": date.today().isoformat(), "seed": args.seed, "model": Path(args.model).name, "frames_per_trial": FRAMES,
           "rules": {"three_reads": f"lock after {LOCK_RUN} identical valid reads in a row, each at confidence >= {LOCK_CONF}",
                     "three_reads_then_vote": "the same, then 27 boxes nudged around the guide (3 sizes, 3 sideways shifts, "
                                              "3 heights) must clearly agree (core.js readBest)",
                     "three_reads_then_vote9v": "the same, then the guide at 3 sizes and 3 heights (9 boxes, core.js "
                                                "nudgeRects) must clearly agree",
                     "three_reads_then_vote9v_dp": "the same, and every read must show the instrument's number of "
                                                   "decimals, which the app learns from two confirmed receipts (the test "
                                                   "display always shows two); the counter app uses this one"},
           "shipped": SHIPPED, **rules}
    if not args.no_save:
        Path(args.out).write_text(json.dumps(out, indent=2) + "\n")
    print(json.dumps({k: {"overall": v["overall"], "wrong_locks": v["wrong_locks"][:12]} for k, v in rules.items()}, indent=1))
    if args.show and keep:
        tiles = []
        for crop, truth, got in keep[:24]:
            t = cv2.copyMakeBorder(cv2.resize(crop, (320, 89)), 0, 22, 0, 0, cv2.BORDER_CONSTANT, value=(255, 255, 255))
            cv2.putText(t, f"{truth} -> {got}", (4, t.shape[0] - 6), cv2.FONT_HERSHEY_SIMPLEX, 0.5,
                        (0, 120, 0) if same(got, truth) else (200, 0, 0), 1, cv2.LINE_AA)
            tiles.append(t)
        while len(tiles) % 3:
            tiles.append(np.full_like(tiles[0], 255))
        sheet = np.vstack([np.hstack(tiles[i:i + 3]) for i in range(0, len(tiles), 3)])
        Path(args.show).parent.mkdir(parents=True, exist_ok=True)
        cv2.imwrite(args.show, cv2.cvtColor(sheet, cv2.COLOR_RGB2BGR))


if __name__ == "__main__":
    main()
