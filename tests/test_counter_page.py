"""Phone-width checks in the stylesheets: things a 360 px test (4 Dec) found cut off or covered."""
import re
from pathlib import Path

UI = Path(__file__).resolve().parent.parent / "raseed/ui"
PAGE = (UI / "app/index.html").read_text(encoding="utf-8")
SHARED = (UI / "shared/raseed.css").read_text(encoding="utf-8")


def rule(selector: str, css: str = PAGE) -> str:
    found = re.search(r"(?m)(?:^|\})" + re.escape(selector) + r"\{([^}]*)\}", css)
    assert found, f"no {selector} rule"
    return found.group(1)


def test_a_switcher_never_runs_past_a_narrow_screen():
    """The checker's three tabs (Scan a printout, Jury test, Receipt code) made the family's link page 369 px wide on a
    360 px phone. A switcher may shrink to its container and wrap a label instead."""
    switcher, buttons = rule(".seg", SHARED), rule(".seg button", SHARED)
    assert "max-width:100%" in switcher
    assert "nowrap" not in buttons and "min-height" in buttons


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
