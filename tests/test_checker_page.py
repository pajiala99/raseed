"""The family's checker (/verify/): what it does with the link it was opened from (checks found 4 Dec)."""
import re
from pathlib import Path

PAGE = (Path(__file__).resolve().parent.parent / "raseed/ui/verify/index.html").read_text(encoding="utf-8")


def test_a_second_link_in_the_same_tab_is_checked_too():
    """The page read #c= (the family's SMS or WhatsApp link) and #i= (a printout's QR) only when it loaded. A second
    link opened in the same tab changes only the part after #, which doesn't reload the page, so the first receipt's
    Genuine result and figures stayed on screen under the second receipt's address (4 Dec and before)."""
    assert "async function fromLink()" in PAGE
    assert re.search(r"\nfromLink\(\);\nwindow\.addEventListener\(\"hashchange\", fromLink\);", PAGE)
    # an earlier, slower lookup must not overwrite a later one
    assert "const asked = () => $(\"#code\").value.trim().toUpperCase() === code;" in PAGE
    assert PAGE.count("if (!asked()) return;") == 2
    # one after each wait for the server: the signed record, its signature, and (7 Dec) the melt that settled it
    assert PAGE.count("location.hash !== hash) return;") == 3


def test_a_photo_the_browser_cannot_open_gets_an_answer():
    """An iPhone's HEIC photo in Chrome, or a damaged file: img.decode() threw, "Reading..." stayed up for good with no
    message, and as the file input kept its value, choosing the same photo again did nothing (4 Dec and before)."""
    handler = PAGE[PAGE.index('$("#file").onchange'):PAGE.index("// the jury test")]
    assert handler.index('e.target.value = ""') < handler.index("if (!f) return;")
    assert re.search(r"try \{ await img\.decode\(\); \} catch \{ return await judge\(\{ error: ", handler)
    assert 'finally { st.textContent = "";' in handler


def test_no_connection_is_said_as_such():
    """Offline, Check did nothing at all (the failed fetch was never caught), and a printout's scan or its QR link said
    the receipt "is not on the server yet ... check again after the shop syncs", about a receipt synced long ago."""
    assert PAGE.count("<h2>No connection</h2>") == 2   # a receipt code, and a printout's QR link
    fetch_record = PAGE[PAGE.index("async function fetchRecord(id)"):PAGE.index("async function readPrintout(")]
    assert "catch" not in fetch_record, "a failed fetch must not read as 'not on the server'"
    assert "K.unpackQR(hash, fetchRecord).catch(() => ({ offline: true }))" in PAGE
    assert PAGE.count("readPrintout(c).catch(readerFailed)") == 2   # a chosen photo, and the jury test


def test_the_jury_test_says_why_when_it_cannot_load():
    """With no connection, or the server restarting after a deploy, the jury test's fetch threw: the tab showed a blank
    printout, and Scan said there was no QR (4 Dec and before)."""
    load = PAGE[PAGE.index("async function loadPaper()"):PAGE.index("async function drawPaper()")]
    assert 'await fetch("/api/sample").catch(() => null);' in load
    assert load.index("if (!r?.ok) {") < load.index("SAMPLE = await r.json();")
    assert "<h2>Couldn't load the jury test</h2>" in load and 'id="paperRetry"' in load
    assert load.index('id="paperRetry"') < load.index("v.scrollIntoView(") < load.index("return;")   # below the paper
    assert "No connection" in load and "r.status === 404" in load
    assert "if (!SAMPLE) return loadPaper();" in PAGE[PAGE.index('$("#scanPaper").onclick'):]
    assert '$("#undo").onclick = () => { pen = {}; SAMPLE ? drawPaper() : loadPaper(); };' in PAGE


def test_a_result_opened_from_a_link_is_in_view_below_the_bar():
    """On a 320 x 700 phone a printout QR link's result began 708 px down, under the scanning instructions, as if the
    QR had done nothing. Scrolled into view, a result's heading then sat under the 64 px sticky bar."""
    qr_link = PAGE[PAGE.index('if (!hash.includes("i=")) return;'):PAGE.index("fromLink();\nwindow")]
    assert 'v.scrollIntoView({ block: "start" });' in qr_link
    margin = re.search(r"\.verdict\{[^}]*scroll-margin-top:(\d+)px", PAGE)
    bar = re.search(r"nav\.top \.wrap\{[^}]*height:(\d+)px", PAGE)
    assert margin and bar and int(margin.group(1)) >= int(bar.group(1)) + 8


def test_the_checker_never_changes_its_own_link():
    """hashchange means someone opened a new link only while nothing on the page writes the part after #."""
    assert not re.search(r"location\.hash\s*=(?!=)", PAGE), "the page sets its own hash"
    assert "history.pushState" not in PAGE and "history.replaceState" not in PAGE
    assert 'href="#' not in PAGE


def test_the_checker_writes_percentages_as_the_rest_does_and_names_a_cut_above_policy():
    """The checker printed "91.35 %" where every other page says "91.35%", a piece with no hallmark as "Chain " and a
    cut above the posted policy with no word of it (11 Dec)."""
    assert '+ " %"' not in PAGE and "} %," not in PAGE
    assert '${p.item.hallmark ? " " + p.item.hallmark : ", no hallmark"}' in PAGE
    assert "(above the shop's posted ${K.pct(p.cuts[0].policy_bp)}%" in PAGE and '", approved by the owner"' in PAGE


def test_a_broken_qr_link_says_so_and_a_phone_is_told_the_printout_scrolls():
    """A QR link cut short or changed showed nothing at all; on a phone the jury printout opened on its digits, with no
    word that the QR was off to the side (11 Dec)."""
    link = PAGE[PAGE.index("async function fromLink() {"):PAGE.index("fromLink();\nwindow")]
    assert "if (!s || location.hash !== hash) return;" not in link
    assert 'if (!s) { v.className = "verdict show bad"; v.innerHTML = `<h2>Not a receipt Raseed can read</h2>' in link
    assert '<p class="small faint" id="swipeHint" hidden' in PAGE
    assert '$("#swipeHint").hidden = w.scrollWidth <= w.clientWidth;' in PAGE


def test_the_jury_printout_takes_the_keyboard_too():
    """The printout took taps only, so a keyboard couldn't add a stroke (11 Dec). It takes focus; the arrow keys pick a
    digit, outlined over the canvas and never drawn on it (a scan would read the outline); Enter adds a stroke."""
    assert '<canvas id="paper" width="1400" height="560" tabindex="0"' in PAGE
    assert '<div id="digitPick" hidden></div>' in PAGE and '#digitPick{position:absolute;' in PAGE
    keys = PAGE[PAGE.index('$("#paper").onkeydown'):PAGE.index('$("#paper").onfocus')]
    assert 'e.key === "Enter" || e.key === " "' in keys and "strokeOn(...all[pick])" in keys
    show = PAGE[PAGE.index("function showPick() {"):PAGE.index('$("#paper").onkeydown')]
    assert 'c.matches(":focus-visible")' in show and "getContext" not in show
    assert "strokeOn(...hit);" in PAGE


def test_the_way_to_reset_the_demo_shop_names_the_page_with_the_button():
    """11 Dec: the jury test, with no receipts in the demo shop, said to reset it under "owner's view, Posted policy";
    on 10 Dec the button moved to Settings, in a card of its own."""
    dash = (Path(__file__).resolve().parent.parent / "raseed/ui/dashboard/index.html").read_text(encoding="utf-8")
    settings = dash[dash.index("function settings() {"):]
    settings = settings[:settings.index("\nfunction ")]
    assert "<h1>Settings</h1>" in settings and 'id="reset">Reset the demo shop</button>' in settings
    assert "Reset the demo shop (owner's view, Settings), then try again." in PAGE and "Posted policy)" not in PAGE
