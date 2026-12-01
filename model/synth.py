"""Synthetic display images for training Raseed's display reader.

The reader takes a crop of an instrument display and returns its digits ("20.40"). Training data is drawn
here, so it needs no field collection:

- seven-segment digits in three looks: an LCD (dark segments, faint unlit "ghost" segments), an LED (bright
  segments with glow) and a thermal printout (Raseed's own receipt figures), including printouts where someone
  has added a stroke with a pen to change a digit (0 -> 8, 1 -> 7 ...), labelled with the digit it now shows
- plain-font digits, as on a purity meter's screen

Each image is then degraded the way a phone camera degrades it: tilt, perspective, blur, glare, shadow, noise,
low resolution and JPEG. Real photos (data/real) are only used for testing, never for training.
"""
from __future__ import annotations

import math
import random
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

CHARS = "0123456789."          # class 0 is the CTC blank, class i+1 is CHARS[i]
H, W = 32, 160                 # model input size

SEG = {
    "0": "abcdef", "1": "bc", "2": "abged", "3": "abgcd", "4": "fgbc",
    "5": "afgcd", "6": "afgedc", "7": "abc", "8": "abcdefg", "9": "abcdfg",
}
VARIANTS = {"7": ["abc", "abcf"], "9": ["abcdfg", "abcfg"], "6": ["afgedc", "fgedc"]}
# digits a pen can turn into another digit by adding segments: (from, to)
PEN_EDITS = [(a, b) for a in SEG for b in SEG if a != b and set(SEG[a]) < set(SEG[b])]


def pen_targets(c: str, segs_now: str) -> list[str]:
    """Digits a pen can turn printed digit `c`, drawn with segments `segs_now`, into by adding strokes. Uses the drawn
    segments, not the digit's usual ones: a 7 printed with its upper-left serif (abcf) plus g and d is a 9, not a 3.
    Until 1 Dec 2026 the 7-with-serif case was labelled 3 (8 of 600 images in the pen-edit validation set)."""
    return [b for b in SEG if b != c and set(segs_now) < set(SEG[b])]

FONT_FILES = [
    "/System/Library/Fonts/Menlo.ttc", "/System/Library/Fonts/Supplemental/Courier New.ttf",
    "/System/Library/Fonts/Supplemental/Courier New Bold.ttf", "/System/Library/Fonts/Supplemental/Andale Mono.ttf",
    "/System/Library/Fonts/Supplemental/PTMono.ttc", "/System/Library/Fonts/Helvetica.ttc",
    "/System/Library/Fonts/Supplemental/Arial.ttf", "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
    "/System/Library/Fonts/Supplemental/Verdana.ttf", "/System/Library/Fonts/Supplemental/Verdana Bold.ttf",
    "/System/Library/Fonts/Supplemental/Tahoma.ttf", "/System/Library/Fonts/Supplemental/Trebuchet MS.ttf",
]
FONT_FILES = [f for f in FONT_FILES if Path(f).exists()]
UNITS = ["g", "gm", "ct", "%", "K", "Au", "g", "%"]


# ---------------------------------------------------------------- labels
def random_label(rng: random.Random, kind: str) -> str:
    """A plausible reading: a weight for a scale, a purity for a meter."""
    if kind == "purity":
        whole = rng.choice([99, 99, 95, 91, 91, 91, 87, 83, 75, 75, 58, 41]) + rng.choice([0, 0, 0, -1, 1, -2])
        dec = rng.randint(0, 99)
        return f"{max(whole, 10)}.{dec:02d}" if rng.random() < 0.8 else f"{max(whole, 10)}.{dec // 10}"
    decimals = rng.choice([2, 2, 2, 3, 1, 0])
    mag = rng.choice([1, 2, 2, 2, 3, 3])
    whole = rng.randint(0, 10 ** mag - 1) if mag > 1 else rng.randint(0, 9)
    s = str(whole)
    if decimals:
        s += "." + "".join(str(rng.randint(0, 9)) for _ in range(decimals))
    return s


# ---------------------------------------------------------------- seven-segment drawing
def seg_polys(x0, y0, w, h, t, gap, pointed):
    """Polygons for segments a..g of one digit cell (before slant)."""
    hm = h / 2

    def hseg(cx0, cx1, cy):
        if pointed:
            return [(cx0, cy), (cx0 + t / 2, cy - t / 2), (cx1 - t / 2, cy - t / 2), (cx1, cy),
                    (cx1 - t / 2, cy + t / 2), (cx0 + t / 2, cy + t / 2)]
        return [(cx0 + t / 2, cy - t / 2), (cx1 - t / 2, cy - t / 2), (cx1 - t / 2, cy + t / 2), (cx0 + t / 2, cy + t / 2)]

    def vseg(cx, cy0, cy1):
        if pointed:
            return [(cx, cy0), (cx + t / 2, cy0 + t / 2), (cx + t / 2, cy1 - t / 2), (cx, cy1),
                    (cx - t / 2, cy1 - t / 2), (cx - t / 2, cy0 + t / 2)]
        return [(cx - t / 2, cy0 + t / 2), (cx + t / 2, cy0 + t / 2), (cx + t / 2, cy1 - t / 2), (cx - t / 2, cy1 - t / 2)]

    l, r, top, mid, bot = x0 + t / 2, x0 + w - t / 2, y0 + t / 2, y0 + hm, y0 + h - t / 2
    return {
        "a": hseg(l + gap, r - gap, top), "g": hseg(l + gap, r - gap, mid), "d": hseg(l + gap, r - gap, bot),
        "f": vseg(l, top + gap, mid - gap), "b": vseg(r, top + gap, mid - gap),
        "e": vseg(l, mid + gap, bot - gap), "c": vseg(r, mid + gap, bot - gap),
    }


def slant(pts, slope, base_y):
    return [(x + (base_y - y) * slope, y) for x, y in pts]


def draw_7seg(rng: random.Random, label: str, style: str, pen: bool | None = None):
    """Draw `label` as seven-segment digits. Returns (RGB uint8 image, label actually shown).
    pen=True forces a pen-edited digit on a printout, False forbids it, None leaves it to chance."""
    dh = rng.randint(90, 130)                       # digit height in px at drawing scale
    dw = int(dh * rng.uniform(0.45, 0.62))
    t = max(4, int(dh * rng.uniform(0.08, 0.16)))   # stroke thickness
    gap = rng.uniform(0.5, 2.5)
    space = int(dw * rng.uniform(0.18, 0.45))
    slope = math.tan(math.radians(rng.choice([0, 0, rng.uniform(3, 12)])))
    pointed = rng.random() < 0.6
    digits = [c for c in label if c.isdigit()]
    n = len(digits)
    pad_x, pad_y = rng.randint(14, 60), rng.randint(10, 34)
    unit = rng.choice(UNITS) if rng.random() < 0.35 else ""
    unit_w = int(dh * 0.5 * len(unit)) + 20 if unit else 0
    cw = pad_x * 2 + n * dw + (n - 1) * space + int(dh * slope) + unit_w + 10
    ch = pad_y * 2 + dh

    if style == "lcd":
        base = np.array([rng.randint(150, 215), rng.randint(165, 220), rng.randint(140, 205)])
        on = tuple(int(v) for v in np.array([rng.randint(15, 70)] * 3) + rng.randint(-8, 8))
        ghost = tuple(int(v) for v in base - rng.randint(6, 28)) if rng.random() < 0.8 else None
        bg = tuple(int(v) for v in base)
    elif style == "led":
        bg = tuple([rng.randint(0, 35)] * 3)
        on = rng.choice([(255, 40, 30), (255, 70, 40), (60, 255, 90), (90, 200, 255), (240, 240, 240), (255, 170, 40)])
        ghost = tuple(int(v * 0.12 + bg[0]) for v in on) if rng.random() < 0.5 else None
    else:  # print
        g = rng.randint(225, 252)
        bg = (g, g, max(g - rng.randint(0, 12), 0))
        k = rng.randint(10, 70)
        on = (k, k, k)
        ghost = None

    img = Image.new("RGB", (cw, ch), bg)
    d = ImageDraw.Draw(img)
    shown = []
    x = pad_x
    want_pen = (rng.random() < 0.35) if pen is None else pen
    editable = [k for k, c in enumerate(digits) if any(a == c for a, _ in PEN_EDITS)]
    pen_slot = rng.choice(editable) if style == "print" and want_pen and editable else -1
    di = 0
    for i, c in enumerate(label):
        if c == ".":
            continue
        segs_now = rng.choice(VARIANTS.get(c, [SEG[c]]))
        pen_segs = ""
        shown_c = c
        if di == pen_slot:
            targets = pen_targets(c, segs_now)
            if targets:
                target = rng.choice(targets)
                pen_segs = "".join(s for s in SEG[target] if s not in segs_now)
                shown_c = target
        polys = seg_polys(x, pad_y, dw, dh, t, gap, pointed)
        if ghost:
            for s, p in polys.items():
                d.polygon(slant(p, slope, pad_y + dh), fill=ghost)
        for s in segs_now:
            d.polygon(slant(polys[s], slope, pad_y + dh), fill=on)
        if pen_segs:  # a pen stroke along each added segment: thinner or thicker, wobbly, often blue
            ink = rng.choice([(25, 45, 150), (20, 20, 25), (35, 60, 170), (60, 30, 120)])
            for s in pen_segs:
                p = slant(polys[s], slope, pad_y + dh)
                xs, ys = [q[0] for q in p], [q[1] for q in p]
                if (max(xs) - min(xs)) > (max(ys) - min(ys)):
                    a_, b_ = (min(xs), sum(ys) / len(ys)), (max(xs), sum(ys) / len(ys))
                else:
                    a_, b_ = (sum(xs) / len(xs), min(ys)), (sum(xs) / len(xs), max(ys))
                steps = 8
                pts = [(a_[0] + (b_[0] - a_[0]) * k / steps + rng.uniform(-2, 2),
                        a_[1] + (b_[1] - a_[1]) * k / steps + rng.uniform(-2, 2)) for k in range(steps + 1)]
                d.line(pts, fill=ink, width=max(3, int(t * rng.uniform(0.6, 1.2))), joint="curve")
        shown.append(shown_c)
        if i + 1 < len(label) and label[i + 1] == ".":   # decimal point after this digit
            r = t * rng.uniform(0.5, 0.75)
            cx, cy = x + dw + space * 0.45, pad_y + dh - r
            if rng.random() < 0.5:
                d.rectangle([cx - r, cy - r, cx + r, cy + r], fill=on)
            else:
                d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=on)
            shown.append(".")
        x += dw + space
        di += 1
    if unit:
        f = ImageFont.truetype(rng.choice(FONT_FILES), int(dh * rng.uniform(0.3, 0.5)))
        d.text((x + 6, pad_y + dh * rng.uniform(0.35, 0.6)), unit, fill=on, font=f)
    arr = np.asarray(img).astype(np.float32)
    if style == "led":   # glow
        glow = cv2.GaussianBlur(arr, (0, 0), sigmaX=rng.uniform(2, 6))
        arr = np.clip(arr + glow * rng.uniform(0.3, 0.9), 0, 255)
    if style == "print":  # thermal streaks and fading
        for _ in range(rng.randint(0, 4)):
            yy, hh = rng.randint(0, ch - 1), rng.randint(1, 3)
            arr[yy:yy + hh, :, :] = np.maximum(arr[yy:yy + hh, :, :], rng.randint(150, 240))
        arr = np.clip(arr * rng.uniform(0.95, 1.0) + rng.uniform(0, 40) * (arr < 128), 0, 255)
    return arr.astype(np.uint8), "".join(shown)


def draw_font(rng: random.Random, label: str):
    """Plain-font digits, as on a purity meter's screen."""
    font = ImageFont.truetype(rng.choice(FONT_FILES), rng.randint(60, 110))
    dark_bg = rng.random() < 0.4
    bg = tuple([rng.randint(0, 50)] * 3) if dark_bg else tuple([rng.randint(200, 255)] * 3)
    fg = (rng.randint(200, 255), rng.randint(200, 255), rng.randint(180, 255)) if dark_bg else tuple([rng.randint(0, 70)] * 3)
    prefix = rng.choice(["", "", "", "Au ", "AU: ", "Gold "]) if rng.random() < 0.3 else ""
    suffix = rng.choice(["", "%", " %", " K", "%"]) if rng.random() < 0.5 else ""
    text = prefix + label + suffix
    x0, y0, x1, y1 = ImageDraw.Draw(Image.new("RGB", (10, 10))).textbbox((0, 0), text, font=font)
    pad_x, pad_y = rng.randint(10, 50), rng.randint(8, 30)
    img = Image.new("RGB", (x1 - x0 + 2 * pad_x, y1 - y0 + 2 * pad_y), bg)
    ImageDraw.Draw(img).text((pad_x - x0, pad_y - y0), text, fill=fg, font=font)
    return np.asarray(img), label


# ---------------------------------------------------------------- camera degradation
def degrade(rng: random.Random, img: np.ndarray) -> np.ndarray:
    h, w = img.shape[:2]
    if rng.random() < 0.6:   # bezel / background, so the crop is never perfectly tight
        bw = rng.randint(4, 30)
        border = rng.choice([(30, 30, 32), (200, 200, 205), (90, 90, 95), (150, 140, 120)])
        img = cv2.copyMakeBorder(img, bw, bw, bw, bw, cv2.BORDER_CONSTANT, value=border)
        h, w = img.shape[:2]
    jit = rng.uniform(0.0, 0.07)   # perspective
    src = np.float32([[0, 0], [w, 0], [w, h], [0, h]])
    dst = src + np.float32([[rng.uniform(-jit, jit) * w, rng.uniform(-jit, jit) * h] for _ in range(4)])
    img = cv2.warpPerspective(img, cv2.getPerspectiveTransform(src, dst), (w, h), borderMode=cv2.BORDER_REPLICATE)
    if rng.random() < 0.5:
        img = cv2.warpAffine(img, cv2.getRotationMatrix2D((w / 2, h / 2), rng.uniform(-4, 4), 1.0), (w, h),
                             borderMode=cv2.BORDER_REPLICATE)
    f = img.astype(np.float32)
    if rng.random() < 0.35:   # glare: a bright soft ellipse
        yy, xx = np.mgrid[0:h, 0:w]
        cx, cy = rng.uniform(0, w), rng.uniform(0, h)
        sx, sy = rng.uniform(0.1, 0.5) * w, rng.uniform(0.2, 0.9) * h
        f = f + np.exp(-(((xx - cx) / sx) ** 2 + ((yy - cy) / sy) ** 2))[..., None] * rng.uniform(60, 170)
    if rng.random() < 0.35:   # shadow
        ramp = np.linspace(rng.uniform(0.5, 1.0), 1.0, w)[None, :, None]
        f = f * (ramp if rng.random() < 0.5 else ramp[:, ::-1])
    f = f * np.array([rng.uniform(0.85, 1.15) for _ in range(3)]) * rng.uniform(0.7, 1.2) + rng.uniform(-35, 35)
    img = np.clip(f, 0, 255).astype(np.uint8)
    r = rng.random()
    if r < 0.4:   # focus blur
        img = cv2.GaussianBlur(img, (0, 0), sigmaX=rng.uniform(0.5, 2.8))
    elif r < 0.55:   # hand shake
        k = rng.randint(3, 9)
        kern = np.zeros((k, k), np.float32)
        kern[k // 2, :] = 1.0
        kern = cv2.warpAffine(kern, cv2.getRotationMatrix2D((k / 2 - 0.5, k / 2 - 0.5), rng.uniform(0, 180), 1.0), (k, k))
        img = cv2.filter2D(img, -1, kern / max(kern.sum(), 1e-6))
    if rng.random() < 0.5:   # low resolution
        s = rng.uniform(0.25, 0.7)
        small = cv2.resize(img, (max(8, int(w * s)), max(8, int(h * s))), interpolation=cv2.INTER_AREA)
        img = cv2.resize(small, (w, h), interpolation=cv2.INTER_LINEAR)
    if rng.random() < 0.6:   # sensor noise
        noise = np.random.default_rng(rng.randint(0, 2**31)).normal(0, rng.uniform(2, 14), img.shape)
        img = np.clip(img.astype(np.float32) + noise, 0, 255).astype(np.uint8)
    if rng.random() < 0.7:   # JPEG
        _, enc = cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, rng.randint(25, 95)])
        img = cv2.imdecode(enc, cv2.IMREAD_COLOR)
    return img


# ---------------------------------------------------------------- photographing a screen or an instrument
BODIES = [(42, 40, 38), (18, 18, 18), (34, 40, 43), (60, 58, 55), (205, 205, 200), (120, 115, 110), (90, 20, 20)]
LABELS = ["SIMULATED SCALE", "DIGITAL SCALE", "0.01 g", "GOLD TESTER", "XRF", "TARE", "ON/OFF", "Au %", "MODE"]


def in_device(rng: random.Random, img: np.ndarray) -> np.ndarray:
    """The display inside its instrument, framed by hand. The digits stay whole, but the frame may catch the edge of
    the display window, the bezel and what lies beyond, on either side and often as a thin sliver. A sliver of bezel
    at the edge of a crop is how a reader adds a leading 1 (model/screen_test.py found it); this teaches it not to."""
    h, w = img.shape[:2]
    border = np.concatenate([img[0], img[-1], img[:, 0], img[:, -1]])
    screen = tuple(int(v) for v in np.median(border, axis=0))
    ml, mr, mv = rng.randint(0, h), rng.randint(0, h), rng.randint(0, h // 3)
    win = cv2.copyMakeBorder(img, mv, mv, ml, mr, cv2.BORDER_CONSTANT, value=screen)   # more of the display window
    wh, ww = win.shape[:2]
    bz, body = rng.randint(max(6, h // 8), max(8, h)), rng.choice(BODIES)
    dev = Image.new("RGB", (ww + 2 * bz, wh + 2 * bz), body)
    mask = Image.new("L", (ww, wh), 0)
    radius = min(rng.randint(0, max(1, min(ww, wh) // 6)), min(ml, mr, mv) + 6)   # corners clip only the padding
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, ww - 1, wh - 1], radius, fill=255)
    dev.paste(Image.fromarray(win), (bz, bz), mask)
    if FONT_FILES and rng.random() < 0.4:   # a printed label on the body
        size = max(8, int(bz * rng.uniform(0.35, 0.6)))
        ink = (225, 225, 220) if sum(body) < 380 else (40, 40, 40)
        ImageDraw.Draw(dev).text((bz + rng.randint(0, max(1, ww // 3)), max(0, (bz - size) // 2)), rng.choice(LABELS),
                                 fill=ink, font=ImageFont.truetype(rng.choice(FONT_FILES), size))
    out = rng.randint(0, h)
    beyond = rng.choice([(21, 19, 17), (240, 240, 240), (128, 110, 90), (60, 60, 70), (180, 170, 150)])
    full = cv2.copyMakeBorder(np.asarray(dev), out, out, out, out, cv2.BORDER_CONSTANT, value=beyond)
    fh, fw = full.shape[:2]
    dx, dy = out + bz + ml, out + bz + mv           # where the original display sits in `full`

    def side(near: int, limit: int) -> int:
        """How far the crop reaches past the display on one side: often just into the window edge or bezel."""
        zone = rng.random()
        if zone < 0.35:
            return rng.randint(0, near)                                       # inside the display window only
        if zone < 0.75:
            return min(limit, near + rng.randint(1, max(2, bz // 2)))         # a sliver of the bezel
        return rng.randint(0, limit)                                          # anywhere, up to the far background

    left, right = side(ml, dx), side(mr, fw - dx - w)
    x0, x1 = dx - left, dx + w + right
    cw = x1 - x0
    ch = min(fh, max(h, int(cw / rng.uniform(2.8, 4.4))))                    # about the guide's 3.6:1
    lo, hi = max(0, dy + h - ch), min(dy, fh - ch)                           # rows that keep the display whole
    y0 = rng.randint(lo, hi)
    return np.ascontiguousarray(full[y0:y0 + ch, x0:x1])


def moire(rng: random.Random, img: np.ndarray) -> np.ndarray:
    """The beat pattern a camera makes with a screen's pixel grid: bands a few to tens of pixels apart, with colour
    fringes because the red, green and blue stripes beat at slightly different phases."""
    h, w = img.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    ang, period, amp = rng.uniform(0, math.pi), rng.uniform(3, 30), rng.uniform(0.05, 0.25)
    phase = (xx * math.cos(ang) + yy * math.sin(ang)) * (2 * math.pi / period) + rng.uniform(0, 2 * math.pi)
    shift, f = rng.uniform(0.3, 2.0), img.astype(np.float32)
    for c in range(3):
        f[..., c] *= 1 + amp * np.sin(phase + c * shift)
    return np.clip(f, 0, 255).astype(np.uint8)


# ---------------------------------------------------------------- shared preprocessing (mirrored in app.js)
def preprocess(rgb: np.ndarray) -> np.ndarray:
    """RGB crop -> 1x32x160 float32, standardised. The app's reader.js does exactly the same."""
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY) if rgb.ndim == 3 else rgb
    h, w = gray.shape
    scale = min(H / h, W / w)
    nh, nw = max(1, round(h * scale)), max(1, round(w * scale))
    small = cv2.resize(gray, (nw, nh), interpolation=cv2.INTER_AREA).astype(np.float32)
    fill = float(np.median(np.concatenate([small[0], small[-1], small[:, 0], small[:, -1]])))
    canvas = np.full((H, W), fill, np.float32)
    y0, x0 = (H - nh) // 2, (W - nw) // 2
    canvas[y0:y0 + nh, x0:x0 + nw] = small
    return ((canvas - canvas.mean()) / (canvas.std() + 1e-6))[None].astype(np.float32)


def sample(rng: random.Random, screens: float = 0.0):
    """One training example: (1x32x160 float32, label string). With `screens` > 0, that share of instrument displays
    (not printouts) is framed inside its instrument (in_device) and given moire about two times in three."""
    r = rng.random()
    if r < 0.30:
        img, lab = draw_7seg(rng, random_label(rng, "weight"), "lcd")
    elif r < 0.45:
        img, lab = draw_7seg(rng, random_label(rng, rng.choice(["weight", "purity"])), "led")
    elif r < 0.62:
        img, lab = draw_7seg(rng, random_label(rng, rng.choice(["weight", "purity"])), "print")
    elif r < 0.72:
        img, lab = draw_7seg(rng, random_label(rng, "purity"), "lcd")
    else:
        img, lab = draw_font(rng, random_label(rng, rng.choice(["purity", "purity", "weight"])))
    if screens and not 0.45 <= r < 0.62 and rng.random() < screens:
        img = in_device(rng, img)
        if rng.random() < 0.65:
            img = moire(rng, img)
    return preprocess(degrade(rng, img)), lab


def encode(label: str):
    return [CHARS.index(c) + 1 for c in label]


if __name__ == "__main__":   # contact sheet for a visual check
    rng = random.Random(7)
    tiles = []
    for _ in range(48):
        x, lab = sample(rng)
        t = ((x[0] - x[0].min()) / (np.ptp(x[0]) + 1e-6) * 255).astype(np.uint8)
        t = cv2.copyMakeBorder(cv2.cvtColor(t, cv2.COLOR_GRAY2BGR), 0, 14, 0, 0, cv2.BORDER_CONSTANT, value=(255, 255, 255))
        cv2.putText(t, lab, (2, 44), cv2.FONT_HERSHEY_SIMPLEX, 0.38, (0, 0, 200), 1)
        tiles.append(t)
    sheet = np.vstack([np.hstack(tiles[i:i + 6]) for i in range(0, 48, 6)])
    out = Path(__file__).resolve().parent.parent / "out"
    out.mkdir(exist_ok=True)
    cv2.imwrite(str(out / "synth_samples.png"), cv2.resize(sheet, None, fx=1.6, fy=1.6, interpolation=cv2.INTER_NEAREST))
    print("wrote", out / "synth_samples.png")
