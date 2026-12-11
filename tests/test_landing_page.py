"""The landing page (raseed/ui/landing/index.html): what a judge reads first."""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PAGE = (ROOT / "raseed/ui/landing/index.html").read_text(encoding="utf-8")


def _paise(text):
    return round(float(re.sub(r"[^\d.]", "", text)) * 100)


def test_the_sample_receipt_adds_up_as_the_app_would_sign_it():
    """11 Dec: the hero's sample receipt showed a 20.40 g gross weight and Rs 2,24,944, but not the 0.40 g of stones or
    the gold value, so a judge working it out got about Rs 4,500 more than it paid. Each shown figure now follows from
    the ones above it, rounded as the counter app signs a receipt (whole rupees, half up: seed.build_payload)."""
    from raseed.seed import half_up
    slip = PAGE[PAGE.index('<table class="lines">'):PAGE.index("</table>")]
    rows = {re.sub(r"<small>.*", "", a): (re.sub(r".*<small>|</small>", "", a) if "<small>" in a else "", b)
            for a, b in re.findall(r"<tr[^>]*><td>(.*?)</td><td>(.*?)</td></tr>", slip)}
    net_note, net = rows["Net gold"]
    gross, stones = (round(float(g) * 1000) for g in re.findall(r"(\d+\.\d+) g", net_note))
    net_mg = round(float(net.split()[0]) * 1000)
    assert gross - stones == net_mg and "AI" in net_note
    used_bp = round(float(rows["Purity used"][1].rstrip("%")) * 100)
    rate = _paise(rows["Day's rate, 24K"][1])
    cut_label = next(k for k in rows if k.startswith("Melting loss"))
    cut_bp = round(float(re.search(r"(\d+\.\d+)%", cut_label).group(1)) * 100)
    value = half_up(net_mg * used_bp * rate, 1_000_000_000) * 100
    cut = half_up(value // 100 * cut_bp, 10_000) * 100
    assert _paise(rows["Gold value"][1]) == value
    assert rows[cut_label][1].startswith("- ") and _paise(rows[cut_label][1]) == cut
    assert _paise(rows["Family receives"][1]) == value - cut
    # and the read-aloud under it says the same weights
    voice = re.search(r'<span lang="hi">(.*?)</span>', PAGE).group(1)
    assert all(f"{g} ग्राम" in voice for g in ("20.40", "0.40", "20.00"))


def test_the_measured_figures_name_the_real_photos_honestly():
    """The figures come from /api/metrics; the real-photo one only while nothing was read wrong, and it says how many
    of the photos were new to the reader (or, without that, that it is not a held-out test). The lede no longer says no real photo was tested (39 of one jeweller's XRF reports were)."""
    assert "Photos of real shop instruments haven't been tested yet" not in PAGE
    assert "The only real photos tested so far are of one jeweller's XRF reports" in PAGE
    assert "(m.xrf_whatsapp || m.xrf_real)" in PAGE and "not a held-out test" in PAGE
    assert "of the photos were new to the reader." in PAGE
    assert "x.purity_and_karat.wrong === 0 && x.table.wrong === 0" in PAGE
