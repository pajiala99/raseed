"""The training data's promises: framing a display inside its instrument never cuts into the display (so its label is
still true), and turning the new framing off gives exactly the old training images."""
import random
import sys
from pathlib import Path

import pytest

cv2 = pytest.importorskip("cv2")   # model dependencies (requirements-model.txt); CI runs the app's tests only
np = pytest.importorskip("numpy")
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "model"))
synth = pytest.importorskip("synth")
# synth.py draws digits in macOS system fonts; on a machine with none of them (Windows, Linux) it cannot draw
needs_fonts = pytest.mark.skipif(not synth.FONT_FILES, reason="none of the macOS fonts synth.py draws with are on this machine")


@needs_fonts
def test_framing_keeps_the_whole_display():
    rng = random.Random(1)
    for _ in range(40):
        img, _ = synth.draw_7seg(rng, synth.random_label(rng, "weight"), rng.choice(["lcd", "led"]))
        framed = synth.in_device(rng, img)
        assert framed.shape[0] >= img.shape[0] and framed.shape[1] >= img.shape[1]
        inner = img[8:-8, 8:-8]   # a rounded window may clip the padding's corners; the digits sit further in
        diff = cv2.matchTemplate(framed.astype(np.float32), inner.astype(np.float32), cv2.TM_SQDIFF)
        y, x = np.unravel_index(diff.argmin(), diff.shape)
        assert np.array_equal(framed[y:y + inner.shape[0], x:x + inner.shape[1]], inner)   # whole and unchanged


@needs_fonts
def test_framing_off_means_the_old_training_images():
    for seed in range(5):
        a, la = synth.sample(random.Random(seed))
        b, lb = synth.sample(random.Random(seed), 0.0)
        assert la == lb and np.array_equal(a, b)


@needs_fonts
def test_framing_puts_the_display_anywhere_up_and_down():
    rng, tops = random.Random(4), set()
    for _ in range(60):
        img, _ = synth.draw_7seg(rng, "20.40", "lcd")
        framed = synth.in_device(rng, img)
        inner = img[8:-8, 8:-8]
        y = int(np.unravel_index(cv2.matchTemplate(framed.astype(np.float32), inner.astype(np.float32), cv2.TM_SQDIFF).argmin(),
                                 (framed.shape[0] - inner.shape[0] + 1, framed.shape[1] - inner.shape[1] + 1))[0])
        tops.add(round(y / max(1, framed.shape[0] - inner.shape[0]), 1) if framed.shape[0] > inner.shape[0] else None)
    assert len(tops - {None}) >= 4   # not always at the bottom of the crop


def test_moire_keeps_the_image_size_and_range():
    img, _ = synth.draw_7seg(random.Random(2), "20.40", "lcd")
    out = synth.moire(random.Random(3), img)
    assert out.shape == img.shape and out.dtype == np.uint8 and not np.array_equal(out, img)


def test_a_pen_edit_shows_the_digit_its_label_says():
    """Printed segments plus pen strokes must make exactly the labelled digit, for every way a digit is drawn."""
    for c, usual in synth.SEG.items():
        for drawn in synth.VARIANTS.get(c, [usual]):
            for target in synth.pen_targets(c, drawn):
                pen = "".join(s for s in synth.SEG[target] if s not in drawn)
                assert pen and set(drawn) | set(pen) == set(synth.SEG[target]), (c, drawn, target)
    assert "3" not in synth.pen_targets("7", "abcf") and "3" in synth.pen_targets("7", "abc")

