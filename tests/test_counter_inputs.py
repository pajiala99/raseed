"""What the counter app accepts as typed input before anything is itemised or signed (checks found 4 Dec)."""
import re
from pathlib import Path

APP = (Path(__file__).resolve().parent.parent / "raseed/ui/app/app.js").read_text(encoding="utf-8")


def stones_rule() -> re.Pattern:
    found = re.search(r"const STONES = /(.+)/;", APP)
    assert found, "no STONES pattern in app.js"
    return re.compile(found.group(1))


def test_declared_stones_must_be_a_weight():
    """Stones typed as "." or "-" (both on a phone's decimal keypad) or "abc" passed the check at Itemise: parseFloat
    gives NaN, and NaN < 0 and NaN >= gross are both false. The bill showed Rs NaN, the read-aloud said "NaN grams",
    and 'Family agrees in person' did nothing: canonical() refuses a non-integer, and no message said why (sw v36 and
    before). "1.2.3" was taken as 1.2 g and "0,5" as 0 g without a word."""
    stones = stones_rule()
    for fine in ["0", "0.5", "0.50", ".5", "12.345", "1234"]:
        assert stones.search(fine), fine
    for wrong in [".", "-", "-1", "abc", "1.2.3", "0,5", "5.", "0.5g", "12345", "1.2345"]:
        assert not stones.search(wrong), wrong


def test_empty_stones_mean_none_and_itemise_checks_them():
    assert '(S.stones || "").trim() || "0"' in APP
    assert "if (!STONES.test(stones)) return toast(" in APP
    assert "K.toMg(stones)" in APP and "S.stones = stones" in APP


def test_a_refused_melting_loss_leaves_the_field_showing_the_cut_in_use():
    """An out-of-range melting loss (11%) was refused with a notice, but the field kept showing 11 while the bill, the
    read-aloud and the receipt used the previous cut (sw v36 and before). A refused owner PIN already re-rendered."""
    refused = re.search(r'if \(!\(bp >= 0 && bp <= 1000\)\) \{ toast\("[^"]+"\); return render\(\); \}', APP)
    assert refused
