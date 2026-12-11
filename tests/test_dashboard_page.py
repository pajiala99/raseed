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
    # a refusal's reason stays up 4.5 s, as asked: toast() took no time and every toast went after 2.8 s
    assert "const toast = (t, ms = 2800) =>" in PAGE and 'e.classList.remove("show"), ms);' in PAGE


LOAD_HARNESS = r"""
let D = null, PIN = null, routed = 0, answer = "down";
const toasts = [], els = {};
const $ = (s) => (els[s] ??= { innerHTML: "", textContent: "", onclick: null });
const toast = (t) => toasts.push(t);
const route = () => { routed++; };
const fetch = async (url) => {
  if (answer === "down" || (answer === "config down" && url.endsWith("/config"))) throw new TypeError("Failed to fetch");
  if (typeof answer === "number") return { ok: false, status: answer, json: async () => ({ detail: "refused" }) };
  return { ok: true, status: 200, json: async () => (url.endsWith("/config") ? { demo_pin: "2468" } : { shop: { name: "Shop", town: "Town" }, alerts: [] }) };
};
const tick = () => new Promise((r) => setTimeout(r, 0));
const seen = () => ({ view: $("#view").innerHTML, retry: typeof $("#retry").onclick, routed, loaded: D !== null, pin: PIN, toasts: toasts.length });
"""


@pytest.mark.skipif(shutil.which("node") is None, reason="needs Node 20+")
def test_the_dashboard_says_so_when_the_server_cannot_be_reached():
    """With the server restarting after a deploy (Render's free plan answers 502 for a minute or so) or no connection,
    the dashboard stayed on "Loading the shop" for good, and a refresh after a button failed without a word (4 Dec
    and before). It now says it couldn't load the shop, with Try again; once loaded, a failed refresh says so in a
    toast and leaves the page as it was."""
    load = PAGE[PAGE.index("function unreachable("):PAGE.index("const PAGES = ")]
    js = LOAD_HARNESS + load + r"""
(async () => {
  const out = {};
  await load(); out.down = seen();
  answer = 502; await load(); out.restarting = seen();
  answer = "config down"; await load(); out.configDown = seen();
  answer = "ok"; $("#retry").onclick(); out.retrying = $("#view").innerHTML; await tick(); out.retried = seen();
  const view = $("#view").innerHTML;
  answer = "down"; await load(); out.refreshFailed = { ...seen(), same: $("#view").innerHTML === view, last: toasts.at(-1) };
  process.stdout.write(JSON.stringify(out));
})();
"""
    out = json.loads(subprocess.run(["node", "-e", js], capture_output=True, text=True, encoding="utf-8", check=True,
                                    timeout=30).stdout)
    for case in ("down", "restarting", "configDown"):
        assert "Couldn't load the shop" in out[case]["view"], case
        assert out[case]["retry"] == "function" and not out[case]["loaded"] and out[case]["routed"] == 0, case
        assert out[case]["toasts"] == 0, case
    assert "Loading the shop" in out["retrying"]
    assert out["retried"]["loaded"] and out["retried"]["routed"] == 1 and out["retried"]["pin"] == "2468"
    failed = out["refreshFailed"]
    assert failed["loaded"] and failed["routed"] == 1 and failed["same"]
    assert failed["toasts"] == 1 and failed["last"].startswith("Couldn't refresh")


@pytest.mark.skipif(shutil.which("node") is None, reason="needs Node 20+")
def test_a_receipt_or_the_measurements_say_so_when_the_server_cannot_be_reached():
    """Offline, a receipt's page stayed on "Opening the receipt" for good, and one opened while the server restarted
    said the receipt wasn't in the shop's ledger; How well it works kept showing the page before, under its own tab
    (4 Dec and before). Each now says what failed, with Try again, and leaves alone a page the owner moved on to."""
    cut = lambda start, end: PAGE[PAGE.index(start):PAGE.index(end)]  # noqa: E731
    js = (LOAD_HARNESS + 'let M = null; const location = { hash: "" }; const esc = (s) => String(s ?? "");\n'
          + cut("function unreachable(", "async function load()") + cut("async function receipt(id)", "function alerts()")
          + cut("async function results()", "function about()") + r"""
(async () => {
  const out = {}, view = () => $("#view").innerHTML;
  location.hash = "#/receipts/RS-X";
  await receipt("RS-X"); out.offline = [view(), typeof $("#retry").onclick];
  answer = 502; await receipt("RS-X"); out.restarting = view();
  answer = 404; await receipt("RS-X"); out.missing = view();
  location.hash = "#results"; answer = "down";
  await results(); out.results = [view(), typeof $("#retry").onclick, M];
  location.hash = "#/receipts/RS-X"; let p = receipt("RS-X"); location.hash = "#today"; $("#view").innerHTML = "TODAY"; await p; out.movedOnReceipt = view();
  location.hash = "#results"; p = results(); location.hash = "#today"; $("#view").innerHTML = "TODAY"; await p; out.movedOnResults = view();
  process.stdout.write(JSON.stringify(out));
})();
""")
    # the script goes in on stdin: as a command-line argument it is longer than Windows allows (9 Dec)
    out = json.loads(subprocess.run(["node", "-"], input=js, capture_output=True, text=True, encoding="utf-8",
                                    check=True, timeout=30).stdout)
    for case in (out["offline"][0], out["restarting"]):
        assert "Couldn't open the receipt" in case and 'href="#/receipts"' in case and 'id="retry"' in case
    assert out["offline"][1] == "function"
    assert "Receipt not found" in out["missing"] and "isn't in this shop's ledger" in out["missing"]
    assert "Couldn't load the measurements" in out["results"][0] and out["results"][1:] == ["function", None]
    assert out["movedOnReceipt"] == out["movedOnResults"] == "TODAY"


def test_a_refused_figure_stays_on_the_form_and_a_phone_is_revoked_by_its_name():
    """A policy figure the server refused reloaded the page, so the owner typed every figure again; the revoke dialog
    asked "Revoke key K8EZ7FBZ?" though the list names phones by their label (11 Dec)."""
    refused = PAGE[PAGE.index("async function refused(r, what) {"):PAGE.index("const when = (ts)")]
    assert "if (r.status !== 400 && r.status !== 422) load();" in refused
    revoke = PAGE[PAGE.index('("[data-revoke]").forEach'):]
    revoke = revoke[:revoke.index("if (!ok) return;")]
    assert "const ph = D.devices.find((d) => d.kid === b.dataset.revoke);" in revoke
    assert "ph.label.includes(ph.staff) ? ph.label" in revoke and "Revoke key ${" not in revoke
    assert '${pot.n === 1 ? "The piece waiting" : `All ${pot.n} waiting`}' in PAGE


@pytest.mark.skipif(shutil.which("node") is None, reason="needs Node 20+")
def test_settings_counts_the_visits_that_keep_the_live_demo_awake():
    """11 Dec, asked for "a counter of waking it up": Settings, Demo server, says how long the server has been awake
    and how many visits have kept it so, from /api/health."""
    from datetime import datetime, timezone

    m = re.search(r"^(// The demo server \(11 Dec\).*?^})$", PAGE, re.M | re.S)
    assert m, "the dashboard no longer has the demo server's awakeText() as this test expects"
    since = int(datetime(2026, 12, 11, 8, 25, tzinfo=timezone.utc).timestamp())   # 11 Dec, 13:55 IST
    live = {"on": True, "until": "2026-12-28", "every_s": 300, "last_visit": since}
    cases = {
        "live": {"up_since": since, "up_for_s": 9600, "stay_awake": {**live, "visits": {"self": 31, "github": 1}, "missed": 0}},
        "fresh": {"up_since": since, "up_for_s": 20, "stay_awake": {**live, "visits": {"self": 0, "github": 0}, "missed": 0}},
        "missed": {"up_since": since, "up_for_s": 900, "stay_awake": {**live, "visits": {"self": 1, "github": 0}, "missed": 2}},
        "local": {"up_since": since, "up_for_s": 273600, "stay_awake": {"on": False, "until": None, "every_s": 300,
                                                                       "visits": {"self": 0, "github": 0}, "missed": 0}},
    }
    core = (ROOT / "raseed/ui/shared/core.js").as_uri()
    js = (f'import * as K from "{core}"; const when = (ts) => K.when(ts, false);\n{m.group(1)}\n'
          f'const cases = {json.dumps(cases)};\n'
          'console.log(JSON.stringify(Object.fromEntries(Object.entries(cases).map(([k, h]) => [k, awakeText(h)]))));')
    out = json.loads(subprocess.run(["node", "--input-type=module", "-e", js], capture_output=True, text=True,
                                    encoding="utf-8", check=True, timeout=30).stdout)
    until = " The visits go on until 28 Dec 2026: Render's free plan puts a server to sleep after 15 minutes without one."
    assert out["live"] == ["Awake for 2 h 40 min, since 11 Dec, 13:55.",
                           "Kept awake by 32 visits since then: 31 from the server itself, which visits every 5 minutes, "
                           "and 1 from GitHub's backup schedule." + until]
    assert out["fresh"] == ["Awake for under a minute, since 11 Dec, 13:55.",
                            "No keep-awake visits yet: the server visits itself every 5 minutes, the first by 14:00, and "
                            "GitHub visits as a backup." + until]
    assert out["missed"][1] == ("Kept awake by 1 visit since then: 1 from the server itself, which visits every 5 minutes, "
                                "and none from GitHub's backup schedule. 2 of the server's own visits didn't get through." + until)
    assert out["local"] == ["Awake for 3 days 4 h, since 11 Dec, 13:55.",
                            "Not kept awake: only the live demo, on Render's free plan, needs that."]
    assert 'fetch("/api/health")' in PAGE and '<h2>Demo server</h2>' in PAGE


@pytest.mark.skipif(shutil.which("node") is None, reason="needs Node 20+")
def test_a_receipt_says_whether_the_bill_was_read_aloud_as_it_records_it():
    """11 Dec: the owner's view said "after the breakdown was read aloud" for every receipt confirmed in person,
    whatever the receipt recorded, and nothing about it for one confirmed by OTP (since sw v91 a bill changed after
    the read-aloud is signed "heard: false" when the family confirms by OTP). It now says what the receipt records."""
    m = re.search(r"^(const SAID_IN = .*?^})$", PAGE, re.M | re.S)
    assert m, "the dashboard no longer has agreedText() as this test expects"
    js = ('const esc = (s) => String(s).replace(/[&<>"\']/g, (c) => `&#${c.charCodeAt(0)};`);\n' + m.group(1) + "\n"
          'console.log(JSON.stringify([{ by: "otp", phone: "+91******89", lang: "hi", heard: true },'
          ' { by: "otp", phone: "+91******89", lang: "kn", heard: false }, { by: "in_person", lang: "ta", heard: true },'
          ' { by: "in_person", lang: "xx", heard: false }, { by: "otp", phone: "", lang: "en", heard: true }].map(agreedText)));')
    out = json.loads(subprocess.run(["node", "--input-type=module", "-e", js], capture_output=True, text=True,
                                    encoding="utf-8", check=True, timeout=30).stdout)
    assert out == ["By OTP to +91******89, after the breakdown was read aloud in Hindi.",
                   "By OTP to +91******89. The breakdown wasn't read aloud.",
                   "In person, after the breakdown was read aloud in Tamil.",
                   "In person. The breakdown wasn't read aloud.",
                   "By OTP, after the breakdown was read aloud in English."]
    assert ': agreedText(p.conf)],' in PAGE and "In person, after the breakdown was read aloud.\"" not in PAGE
