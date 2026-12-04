"""The owner's dashboard (/dashboard/): what it writes into the receipts spreadsheet (checks found 4 Dec)."""
import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
PAGE = (ROOT / "raseed/ui/dashboard/index.html").read_text(encoding="utf-8")


def csv_cell() -> str:
    """The page's cell() for the CSV, read from its source."""
    m = re.search(r"^\s*(const cell = \(v\) => \{.+\};)$", PAGE, re.M)
    assert m, "the dashboard no longer defines cell() on one line as this test expects"
    return m.group(1)


@pytest.mark.skipif(shutil.which("node") is None, reason="needs Node 20+")
def test_text_from_a_phone_never_becomes_a_formula_in_the_spreadsheet():
    """The piece's description and the staff name are typed on a counter phone, and anyone can enrol one on the public
    demo. A description like =HYPERLINK("https://...","Open") went into the CSV as it was, and Excel or Google Sheets
    ran it as a formula when the owner opened the file (4 Dec and before). Text starting with = + - @, a tab or a
    carriage return now starts with an apostrophe, which spreadsheets show as text. A number stays a number."""
    cases = {
        '=HYPERLINK("https://x.example","Open")': '"\'=HYPERLINK(""https://x.example"",""Open"")"',
        "+91 98450": "'+91 98450",
        "-2+3": "'-2+3",
        "@SUM(A1:A9)": "'@SUM(A1:A9)",
        "\t=1+1": "'\t=1+1",
        "\r=1+1": "\"'\r=1+1\"",
        "Bangle": "Bangle",
        "22K916": "22K916",
        "20.40": "20.40",
        "-12.50": "-12.50",
        "Ring, 2 stones": '"Ring, 2 stones"',
        'Chain "old"': '"Chain ""old"""',
        "": "",
    }
    js = csv_cell() + f"\nprocess.stdout.write(JSON.stringify({json.dumps(list(cases))}.map(cell)));"
    out = subprocess.run(["node", "-e", js], capture_output=True, text=True, encoding="utf-8", check=True, timeout=30)
    assert dict(zip(cases, json.loads(out.stdout))) == cases


def test_the_alerts_page_lists_reviewed_alerts_with_the_note():
    """'Mark reviewed' said the note was kept with the alert, but a reviewed alert was on no page; and when the server
    refused (a note too long, an alert reviewed meanwhile in another tab) the button did nothing (4 Dec and before)."""
    page = PAGE[PAGE.index("function alerts()"):PAGE.index("function huid()")]
    assert "D.reviewed" in page and "done.map(reviewedRow)" in page
    resolve = PAGE[PAGE.index("function bindResolve()"):PAGE.index("const stat = ")]
    assert "if (r?.ok) {" in resolve and 'await refused(r, "mark it reviewed")' in resolve
    assert '<textarea class="t" id="dlgV" rows="3" maxlength="200">' in PAGE   # the server keeps 200 characters


def test_every_owner_button_says_why_when_the_server_refuses_or_is_out_of_reach():
    """Revoke did nothing when the server refused (busy, or the phone gone after a reset in another tab); "Reset the
    demo shop" said "Demo shop reset" when it hadn't; with no connection every button failed without a word (4 Dec and
    before)."""
    assert PAGE[PAGE.index("const post = "):].split("\n")[0].endswith(".catch(() => null);")
    refused = PAGE[PAGE.index("async function refused("):PAGE.index("const when = ")]
    assert "No connection" in refused and "Couldn't ${what}" in refused
    for what in ("mark it reviewed", "revoke the key", "save the policy", "reset the demo shop"):
        assert f'await refused(r, "{what}")' in PAGE, what
    reset = PAGE[PAGE.index('$("#reset").onclick'):]
    assert reset.index("if (r?.ok)") < reset.index('toast("Demo shop reset")') < reset.index("await refused(r")
