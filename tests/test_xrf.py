"""The XRF report reader (raseed/ui/shared/xrf.js, 8 Dec): its rules in node, and that a receipt may carry what the
report showed. The reader itself was measured in Chrome on one jeweller's photos (model/xrf_bench.mjs)."""
import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def test_the_reader_rules_in_node():
    r = subprocess.run([shutil.which("node"), str(ROOT / "tests/js_xrf.mjs")], capture_output=True, text=True, timeout=60)
    assert r.returncode == 0 and "xrf ok" in r.stdout, r.stdout + r.stderr


def test_a_receipt_may_carry_the_xrf_report_and_the_measurements_show_it():
    from raseed import receipts
    assert receipts.SHAPE["p"]["xrf"] == "text"
    # the owner's How well it works shows the real-photo outcomes (9 Dec): /api/metrics serves results/xrf_real.json,
    # and since 11 Dec results/xrf_whatsapp.json (39 photos as WhatsApp delivered them), shown first
    import json
    from raseed import server
    m = json.loads(server.metrics().body)
    for x in (m["xrf_real"], m["xrf_whatsapp"]):
        for part in ("purity_and_karat", "table"):
            assert sum(v for v in x[part].values()) == x["photos"]
    h = m["xrf_whatsapp"]["hidden_metal"]
    assert h["warned"] + h["not_warned"] == h["photos_with_one"] == sum("hidden_metal" in p for p in m["xrf_whatsapp"]["per_photo"])
    w = m["xrf_whatsapp"]; nw = w["new_to_the_reader"]   # the team confirmed on 11 Dec the 21 came from this batch
    assert (w["built_from"], nw["photos"]) == (m["xrf_real"]["photos"], w["photos"] - m["xrf_real"]["photos"])
    assert nw["purity_and_karat_right_at_least"] == max(0, nw["photos"] - (w["photos"] - w["purity_and_karat"]["right"]))
    assert nw["wrong_at_most"] == min(nw["photos"], w["purity_and_karat"]["wrong"] + w["table"]["wrong"])
    page = (ROOT / "raseed/ui/dashboard/index.html").read_text(encoding="utf-8")
    assert '${m.xrf_whatsapp ? xrfResults(m.xrf_whatsapp, m.xrf_real, m.xrf_whatsapp_harder) : m.xrf_real ? xrfResults(m.xrf_real) : ""}' in page
    # and the same photos made harder (11 Dec), in one sentence from the aggregates the endpoint serves
    assert [c["harder"] for c in m["xrf_whatsapp_harder"]["conditions"]] and "per_photo" not in json.dumps(m["xrf_whatsapp_harder"])
    assert "Made harder one change at a time (turned, shrunk, blurred or saved again as JPEG)" in page
    assert "Gold purity on the ${nw.photos} photos it wasn't built from" in page   # only when all of theirs were right
    # and the checker shows the report's karat and other metals in their own row, escaped like every other row
    html = (ROOT / "raseed/ui/verify/index.html").read_text()
    assert '...(p.p.xrf ? [["XRF report", p.p.xrf]] : [])' in html
    assert '<td class="m">${esc(b)}</td>' in html


def test_the_app_caches_the_reader():
    sw = (ROOT / "raseed/ui/app/sw.js").read_text(encoding="utf-8")
    app = (ROOT / "raseed/ui/app/app.js").read_text(encoding="utf-8")
    assert '"/shared/xrf.js"' in sw and 'import * as X from "../shared/xrf.js"' in app
    # a report purity the counter refuses (under 30%) stops before useReading, which would keep the reading it had
    # and let it be labelled as read from this report
    body = app[app.index("async function readReport"):]
    assert body.index('if (!validReading("p", r.purity)) return toast(') < body.index('useReading("p", r.crop')



def test_a_report_table_the_reader_declined_tells_the_staff_to_check_the_screen():
    """11 Dec, on 39 WhatsApp photos of the jeweller's reports (results/xrf_whatsapp.json): 8 tables declined, 2 of them
    with ruthenium or iridium on the report, and all the bill showed was "table not read" in small grey type on the
    capture step. A declined table now leaves a note there and on the bill telling the staff to check the screen (on the
    capture step, or to photograph it again closer: made smaller or blurred, every table was declined), and a
    hidden metal opens Change the deal, where Settle on the melted bar is."""
    import json
    import re
    js = ('const X = await import("' + (ROOT / "raseed/ui/shared/xrf.js").as_uri() + '");'
          'console.log(JSON.stringify([X.reportText("20.69", { ok: false }), X.reportText("20.88", null),'
          ' X.reportText("21.12", { ok: true, cells: { Silver: "2.30", Ruthenium: "0.46", Cadmium: "0.17" } })]));')   # made-up figures
    r = subprocess.run([shutil.which("node"), "--input-type=module", "-e", js], capture_output=True, text=True, timeout=60)
    unread, read = json.loads(r.stdout)[:2], json.loads(r.stdout)[2]
    app = (ROOT / "raseed/ui/app/app.js").read_text(encoding="utf-8")
    test = re.search(r'const xrfUnread = \(\) => S\.p\?\.src === "xrf" && /(.+?)/\.test\(S\.p\.xrf \|\| ""\);', app)
    assert test, "the app tells an unread table by the reader's own text"
    assert all(re.search(test.group(1), t) for t in unread) and not re.search(test.group(1), read)
    note = app[app.index("const xrfNote"):]
    assert note.index("xrfUnread() ?") < note.index("From the XRF report:") and "Photograph the report again, close and sharp, or check the table on the shop's screen" in note
    bill = app[app.index("<h2>The bill"):]
    assert "(S.p.hidden?.length || xrfUnread())" in bill[:bill.index("Change the deal")]
    assert '|| (S.p?.src === "xrf" && S.p.hidden?.length) ? " open"' in bill
    res = json.loads((ROOT / "results/xrf_whatsapp.json").read_text(encoding="utf-8"))
    missed = [p for p in res["per_photo"] if p.get("hidden_metal", "").startswith("not warned")]
    assert res["hidden_metal"]["not_warned"] == len(missed) and all(p["table"] == "declined" for p in missed)


def test_the_harder_photos_name_each_condition_and_add_up():
    """11 Dec: the same 39 photos, each first made to look taken less carefully (model/xrf_harder.py). Outcomes only,
    each condition over every photo, and the same reports' hidden metals."""
    import importlib.util
    import json
    spec = importlib.util.spec_from_file_location("xrf_harder", ROOT / "model/xrf_harder.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    res = json.loads((ROOT / "results/xrf_whatsapp_harder.json").read_text(encoding="utf-8"))
    base = json.loads((ROOT / "results/xrf_whatsapp.json").read_text(encoding="utf-8"))
    assert [c["harder"] for c in res["conditions"]] == mod.CONDITIONS and "per_photo" not in json.dumps(res)
    for c in res["conditions"]:
        pk, t, h = c["purity_and_karat"], c["table"], c["hidden_metal"]
        assert c["photos"] == base["photos"] == sum(pk.values())
        assert t["right"] + t["right_with_a_cell_the_total_settled"] + t["declined"] + t["wrong"] == c["photos"]
        assert h["warned"] + h["not_warned"] == h["photos_with_one"] == base["hidden_metal"]["photos_with_one"]
