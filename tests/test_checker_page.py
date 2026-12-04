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
    assert PAGE.count("location.hash !== hash) return;") == 2


def test_the_checker_never_changes_its_own_link():
    """hashchange means someone opened a new link only while nothing on the page writes the part after #."""
    assert not re.search(r"location\.hash\s*=(?!=)", PAGE), "the page sets its own hash"
    assert "history.pushState" not in PAGE and "history.replaceState" not in PAGE
    assert 'href="#' not in PAGE
