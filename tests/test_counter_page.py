"""The counter app's camera screen, checked in its own stylesheet: two things a phone-width test found broken."""
import re
from pathlib import Path

PAGE = (Path(__file__).resolve().parent.parent / "raseed/ui/app/index.html").read_text(encoding="utf-8")


def rule(selector: str) -> str:
    found = re.search(re.escape(selector) + r"\{([^}]*)\}", PAGE)
    assert found, f"no {selector} rule in the counter page"
    return found.group(1)


def test_the_camera_frame_is_see_through():
    """The aiming frame shares its class name with the lilac guide cards in raseed.css. Without these resets it was
    drawn as a solid lilac box over the very display the counter aims at (30 Nov to 4 Dec, sw v28 and before)."""
    frame = rule(".cam .guide")
    assert "background:none" in frame and "padding:0" in frame


def test_a_reading_and_its_labels_fit_a_narrow_phone():
    """The display crop (132 px) beside the value and "Read by AI from photo · 100%" needs about 346 px; a 360 px
    phone has about 286 inside the card. Without wrapping the page grew to 383 px and Itemise ran off the screen
    (sw v29 and before). In phone emulation the browser widens the page to fit, so the page never reports a sideways
    overflow: measure against screen.width."""
    assert "flex-wrap:wrap" in rule(".reading")


def test_the_camera_buttons_wrap_on_narrow_phones():
    """Cancel, Gallery, Simulated and Capture don't fit in one row at 375 px; without wrapping, Capture ran off the
    right edge of the screen (sw v27 and before)."""
    assert "flex-wrap:wrap" in rule(".cam .ctl")
