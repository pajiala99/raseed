"""Phone-width checks in the stylesheets: things a 360 px test (4 Dec) found cut off or covered."""
import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest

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


def test_the_camera_frame_has_the_shape_of_what_is_read():
    """app.js guideRect crops 80% of the width at 3.6:1 for a display and 1.6:1 for a hallmark. The frame on screen
    must have the same shapes; the hallmark's was 3.6:1, so staff filled a strip less than half the height kept."""
    app = (UI / "app/app.js").read_text(encoding="utf-8")
    assert 'camKind === "hallmark" || camKind === "xrf" ? 1.6 : 3.6' in app and "stage.width * 0.8" in app   # an XRF report: 1.6:1 too (8 Dec)
    assert "width:80%" in rule(".cam .guide") and "aspect-ratio:3.6/1" in rule(".cam .guide")
    assert "aspect-ratio:1.6/1" in rule(".cam.hallmark .guide")
    assert 'classList.toggle("hallmark", kind === "hallmark" || kind === "xrf")' in app


def test_a_reading_and_its_labels_fit_a_narrow_phone():
    """The display crop (132 px) beside the value and "Read by AI from photo · 100%" needs about 346 px; a 360 px
    phone has about 286 inside the card. Without wrapping the page grew to 383 px and Itemise ran off the screen
    (sw v29 and before). In phone emulation the browser widens the page to fit, so the page never reports a sideways
    overflow: measure against screen.width."""
    assert "flex-wrap:wrap" in rule(".reading")


def test_a_notice_may_use_most_of_a_narrow_screen():
    """The notice is centred with left:50%, so a box sized to fit its text may only fill the right half of the screen:
    on a 320 px phone "Locked 32.86: three matching reads" was a 160 px box of three lines (sw v33 and before).
    max-content sizes it to its text first; max-width then wraps it at 92% of the screen."""
    notice = rule(".toast", SHARED)
    assert "left:50%" in notice and "width:max-content" in notice and "max-width:min(92vw" in notice


def test_a_receipts_four_buttons_fit_a_small_phone():
    """A signed receipt's bar holds Done, SMS code, Share and Print. With 16 px padding they need 343 px, so on a 320
    px phone Print, the main action, ran 38 px off the right edge (sw v34 and before). Narrower padding fits them in
    one row at 320 px; below about 310 px the bar wraps and Print takes a row of its own."""
    assert "flex-wrap:wrap" in rule(".bar")
    narrow = re.search(r"@media \(max-width:(\d+)px\)\{\.bar \.btn\{([^}]*)\}\}", PAGE)
    assert narrow and int(narrow.group(1)) >= 360 and "padding-left:8px" in narrow.group(2)


def test_the_simulated_reading_is_not_printed_over_its_label():
    """The simulated display has "SIMULATED SCALE · g" drawn just above it, where the live reading sits for a real
    camera (12 px above the frame): at 360 px they shared y 277-284 (sw v35 and before). With Simulated on, the
    reading goes 12 px under the frame instead. The drawing itself is unchanged: the reader's nudged boxes reach the
    label, so moving it could change the measured lock results. For the same reason the label keeps its middle dot,
    the one left in the app's text, and /instrument/ keeps the one on its faceplate, which model/screen_test.py draws
    as the page does (11 Dec)."""
    app = (UI / "app/app.js").read_text(encoding="utf-8")
    assert "bottom:calc(50% + 80vw / 7.2 + 12px)" in rule(".cam .live")
    below = rule(".cam.sim .live")
    assert "bottom:auto" in below and "top:calc(50% + 80vw / 7.2 + 12px)" in below
    assert 'classList.add("sim")' in app and 'classList.remove("sim")' in app
    assert '"SIMULATED SCALE  ·  g" : "SIMULATED METER  ·  Au %", bx, by - 24' in app


def test_the_camera_buttons_wrap_on_narrow_phones():
    """Cancel, Gallery, Simulated and Capture don't fit in one row at 375 px; without wrapping, Capture ran off the
    right edge of the screen (sw v27 and before)."""
    assert "flex-wrap:wrap" in rule(".cam .ctl")


def test_with_no_camera_the_camera_screen_points_at_what_works():
    """On a laptop (no camera) the camera screen said "No camera here" and still offered Capture, which could only say
    "Camera not ready" (10 Dec). Capture is now off and Simulated is the lit button until the camera or the simulated
    display is in use."""
    app = (UI / "app/app.js").read_text(encoding="utf-8")
    start = app.index("async function camera(kind)")
    cam = app[start:app.index("function closeCam()", start)]
    assert '$("#camShot").disabled = true; $("#camSim").classList.toggle("gold", !$("#camSim").hidden);' in cam
    assert '$("#camSim").classList.remove("gold"); $("#camShot").disabled = false;' in cam   # a fresh start
    sim = app[app.index('$("#camSim").onclick'):app.index("startLive();", app.index('$("#camSim").onclick'))]
    assert '$("#camShot").disabled = false' in sim   # the simulated display can be captured


def test_the_simulated_display_fits_the_step():
    """The Simulated button showed a random 3-48 g on every step: a melted 6.77 g chain made a 47.07 g bar, and a
    pledge's release never matched its certificate (11 Dec). On the melt it now shows a bar a little lighter than the
    piece, at about its purity, and on a release the pledged weight."""
    app = (UI / "app/app.js").read_text(encoding="utf-8")
    sim = app[app.index("function simText(kind)"):app.index('$("#camSim").onclick')]
    assert 'step === "melt" && S.rec' in sim and "p.w.net_mg * (1 - jit(0.002, 0.008))" in sim
    assert 'step === "release" && S.simMg' in sim and "S.simMg = p.w.gross_mg" in app
    assert "text = simText(kind)" in app


def test_the_servers_notes_read_as_sentences_at_the_counter():
    """The receipt screen showed the server's notes as sent: "numbering gap: receipt 9 from K8EZ7FBZ has not arrived",
    "repeated HUID XY9Z8W: also on RS-KTNVW27Z-000013 (Bangle, 18.65 g)" (11 Dec). flagText puts them in the counter's
    words, run here under Node on notes written the way store.ingest writes them."""
    import json
    import shutil
    import subprocess

    import pytest

    if shutil.which("node") is None:
        pytest.skip("needs Node 20+")
    app = (UI / "app/app.js").read_text(encoding="utf-8")
    assert app.count("esc(flagText(f))") == 4 and "${esc(f)}</p>" not in app
    store = (UI.parent / "store.py").read_text(encoding="utf-8")
    assert 'f"numbering gap: {gap} from {kid} {\'has\' if' in store and "flags.append(f\"repeated HUID {huid}: also on {other['id']} ({other['item']}, \"" in store
    fn = app[app.index("const capFirst"):app.index("function placeToast")]
    notes = ["numbering gap: receipt 9 from K8EZ7FBZ has not arrived", "numbering gap: receipts 9-10 from K8EZ7FBZ have not arrived",
             "repeated HUID XY9Z8W: also on RS-KTNVW27Z-000013 (Bangle, 18.65 g)",
             "chain break: this receipt does not follow the previous one from this phone",
             "family disagreed: hold the piece for a re-test before melting"]
    js = fn + f";process.stdout.write(JSON.stringify({json.dumps(notes)}.map(flagText)))"
    out = subprocess.run(["node", "-e", js], capture_output=True, text=True, encoding="utf-8", timeout=60)
    assert out.returncode == 0, out.stderr
    said = json.loads(out.stdout)
    assert said[0] == "Receipt 9 from this phone never reached the server. Tell the owner if it isn't waiting to sync here."
    assert said[1].startswith("Receipts 9 to 10 from this phone") and "if they aren't" in said[1]
    assert said[2] == "HUID XY9Z8W is also on another piece (Bangle, 18.65 g). Check the piece: resale or repair can explain it."
    assert said[3].startswith("This record doesn't follow") and said[4] == "Family disagreed: hold the piece for a re-test before melting."
    assert not any("K8EZ7FBZ" in s or "RS-" in s for s in said)


def test_the_font_stylesheet_is_fetched_so_the_service_worker_can_keep_it():
    """Without crossorigin the stylesheet came back opaque (status 0), so sw.js's r.ok check never cached it, and a
    phone offline for more than a day lost the app's fonts (11 Dec)."""
    link = next(l for l in PAGE.splitlines() if "fonts.googleapis.com/css2" in l)
    assert 'rel="stylesheet" crossorigin>' in link
    sw = (UI / "app/sw.js").read_text(encoding="utf-8")
    assert 'u.hostname.endsWith("googleapis.com")' in sw and "r.ok &&" in sw


@pytest.mark.skipif(shutil.which("node") is None, reason="needs Node 20+")
def test_a_long_value_on_a_drawn_receipt_never_runs_into_its_label():
    """11 Dec: with the day's rate not live, the receipt image and the loan certificate drew "Rate 24KRs 12,529.20/g
    Sample rate: IBJA 999 AM, 30 Nov 2026": the value ran into its label. drawRows sets such a value smaller, down to
    22px, and only then cuts it short. Run here on a canvas whose type is monospace, 0.6 em a character, as Plex Mono."""
    app = (UI / "app/app.js").read_text(encoding="utf-8")
    m = re.search(r"^(function drawRows\(x, lines, y, W\) \{.*?^\})$", app, re.M | re.S)
    assert m, "app.js no longer has drawRows as this test expects"
    assert app.count("drawRows(x, lines, 230, W)") == 2   # the receipt image and the certificate
    js = m.group(1) + r"""
    const drawn = [];
    const x = { font: "", fillText(t, at, y) { drawn.push({ t, at, y, px: parseInt(this.font) }); },
                measureText(t) { return { width: t.length * parseInt(this.font) * 0.6 }; } };
    const lines = [["Rate 24K", "Rs 12,529.20/g  Sample rate: IBJA 999 AM, 30 Nov 2026"], ["Rate 24K", "Rs 12,529.20/g  IBJA 999 AM"],
                   ["Confirmed", "x".repeat(200)]];
    const end = drawRows(x, lines, 230, 1200);
    console.log(JSON.stringify({ end, drawn }));"""
    out = json.loads(subprocess.run(["node", "-"], input=js, capture_output=True, text=True, encoding="utf-8",
                                    check=True, timeout=30).stdout)
    assert out["end"] == 230 + 3 * 50
    labels, values = out["drawn"][0::2], out["drawn"][1::2]
    for label, value in zip(labels, values):
        label_end = 60 + len(label["t"]) * 30 * 0.6
        assert value["at"] >= label_end + 30, (label, value)   # a gap is left after the label
        assert 22 <= value["px"] <= 30 and value["at"] + len(value["t"]) * value["px"] * 0.6 <= 1200 - 60 + 0.01
    assert values[0]["px"] < 30 and values[0]["t"].endswith("30 Nov 2026")   # set smaller, whole
    assert values[1]["px"] == 30 and values[1]["y"] == 280                    # short values are as before
    assert values[2]["px"] == 22 and values[2]["t"].endswith("\u2026")       # cut short only at the smallest size
