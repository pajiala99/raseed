"""The XRF report reader (raseed/ui/shared/xrf.js, 8 Dec): its rules in node, and that a receipt may carry what the
report showed. The reader itself was measured in Chrome on one jeweller's photos (model/xrf_bench.mjs)."""
import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def test_the_reader_rules_in_node():
    r = subprocess.run([shutil.which("node"), str(ROOT / "tests/js_xrf.mjs")], capture_output=True, text=True, timeout=60)
    assert r.returncode == 0 and "xrf ok" in r.stdout, r.stdout + r.stderr


def test_a_receipt_may_carry_the_xrf_report():
    from raseed import receipts
    assert receipts.SHAPE["p"]["xrf"] == "text"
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

