"""How the purity figure was taken (7 Dec): the meter's screen read by the app, the meter's figure typed by hand, or,
in a shop with no meter, the jeweller's touchstone estimate. Every receipt, screen and alert names it as taken: before,
all three were shown as a meter reading ("meter 91.40%"). The phone and the server build the same receipt for each,
how a figure was taken never changes the purity used, and a receipt read by the app is exactly as before."""
import json
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

os.environ.setdefault("RASEED_DB", os.path.join(tempfile.mkdtemp(), "test.db"))

import pytest  # noqa: E402
from cryptography.hazmat.primitives.asymmetric import ec  # noqa: E402

from raseed import receipts as R  # noqa: E402
from raseed import seed, store  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
node = pytest.mark.skipif(shutil.which("node") is None, reason="needs Node 20+")

ARGS = dict(seq=1, prev=R.ZERO, shop=seed.SHOP, ts="2026-11-30T11:00:00+05:30", staff="Counter 1", desc="Chain",
            huid="AB12C1", hallmark="22K916", hallmark_bp=9160, gross_mg=20400, stones_mg=400, meter_bp=9142,
            rate_paise=1421400, rate_src="IBJA 999 AM", rate_at="2026-11-30T10:30:00+05:30", cut_bp=200)
JS_EXTRA = dict(huid_src="manual", w_src="ai", w_conf=97, p_conf=95, policy_bp=200, conf_by="otp", conf_at=ARGS["ts"],
                phone="+91******12", lang="hi", heard=True, status="confirmed", agree_bp=50, spot2_conf=95)

# the figures -> the basis the receipt signs with a meter, and in a shop with no meter
CASES = {
    "the hallmark agrees": (dict(meter_bp=9142), "hallmark, meter within 0.50%",
                            "hallmark, touchstone estimate within 0.50%"),
    "one figure, off the hallmark": (dict(meter_bp=9050), "meter reading", "touchstone estimate"),
    "the second spot agrees with the hallmark": (dict(meter_bp=9050, spot2_bp=9140),
                                                 "hallmark, second meter reading within 0.50%",
                                                 "hallmark, second touchstone estimate within 0.50%"),
    "the spots disagree": (dict(meter_bp=9050, spot2_bp=8820), "lower of two meter readings",
                           "lower of two touchstone estimates"),
    "no hallmark, the spots agree": (dict(hallmark="", hallmark_bp=0, meter_bp=9141, spot2_bp=9180),
                                     "average of two meter readings within 0.50%",
                                     "average of two touchstone estimates within 0.50%"),
}
SOURCES = ("ai", "manual", "touchstone")


def payload(src, over, kid="KTESTKEY", **more):
    return seed.build_payload(kid=kid, **{**ARGS, **over, **more, "p_src": src, "spot2_src": src})


@pytest.mark.parametrize("over,meter,stone", CASES.values(), ids=CASES.keys())
def test_the_receipt_names_the_figure_as_taken(over, meter, stone):
    got = {src: payload(src, over) for src in SOURCES}
    assert got["ai"]["p"]["basis"] == got["manual"]["p"]["basis"] == meter   # a meter reading, as before 7 Dec
    assert got["touchstone"]["p"]["basis"] == stone and "meter" not in stone
    assert len({p["p"]["used_bp"] for p in got.values()}) == 1   # how a figure was taken never changes the purity used
    assert all(R.problems(p) == [] for p in got.values())


def js(data):
    out = subprocess.run(["node", "tests/js_sign.mjs", "sign", json.dumps(data)], cwd=ROOT, capture_output=True,
                         text=True, encoding="utf-8", check=True, timeout=30)
    return json.loads(out.stdout)


@node
@pytest.mark.parametrize("over", [c[0] for c in CASES.values()], ids=CASES.keys())
def test_the_phone_builds_the_same_receipt(over):
    for src in SOURCES:
        out = js({**ARGS, **JS_EXTRA, **over, "p_src": src, "spot2_src": src})
        p = out["payload"]
        assert R.verify(p, out["sig"], out["jwk"]) and R.problems(p) == []
        assert R.canonical(p) == R.canonical(payload(src, over, out["kid"])), src


@node
def test_every_screen_and_paper_names_the_figure():
    cases = [dict(meter_bp=9142, src="ai"), dict(meter_bp=9142, src="manual"),
             dict(meter_bp=9050, src="ai", spot2_bp=9140, spot2_src="manual"), dict(meter_bp=9140, src="touchstone"),
             dict(meter_bp=9050, src="touchstone", spot2_bp=8820, spot2_src="touchstone")]
    script = ("import * as C from './raseed/ui/shared/core.js';"
              f"const ps = {json.dumps(cases)};"
              "console.log(JSON.stringify({long: ps.map((p) => C.purityFigures(p)), short: ps.map((p) => C.purityFigures(p, true)),"
              " why: [C.secondReason(9160, 9050, 50, 'touchstone'), C.secondReason(0, 9140, 50, 'touchstone'),"
              " C.secondReason(9160, 9050)]}));")
    out = json.loads(subprocess.run(["node", "--input-type=module", "-e", script], cwd=ROOT, capture_output=True,
                                    text=True, encoding="utf-8", check=True, timeout=30).stdout)
    assert out["long"] == ["meter 91.42%", "meter 91.42% (typed by hand)", "meter 90.50%, second spot 91.40% (typed by hand)",
                           "touchstone estimate 91.40% (typed by hand; the shop has no meter)",
                           "touchstone estimate 90.50%, second spot 88.20% (typed by hand; the shop has no meter)"]
    assert out["short"] == ["meter 91.42", "meter 91.42 typed", "meter 90.50, 91.40 typed", "touchstone 91.40, typed",
                            "touchstone 90.50, 88.20, typed"]
    # The printed receipt right-aligns "91.60 %  (...)" on the line that starts "Purity used". At 30 px, IBM Plex Mono
    # is 18 px a character: on the 1200 px canvas, 47 characters still leave a gap after the label.
    assert max(len(f"91.60 %  ({s})") for s in out["short"]) <= 47
    assert out["why"] == ["The touchstone estimate is 90.50%, 1.10% away from the hallmark's 91.60%",
                          "No hallmark to check the touchstone estimate against",
                          "The meter reads 90.50%, 1.10% away from the hallmark's 91.60%"]


def test_the_owners_alert_names_touchstone_estimates():
    store.reset()
    store.upsert_shop(seed.SHOP, "Demo Jewellers", "Mandya")
    key = ec.generate_private_key(ec.SECP256R1())
    kid = store.enrol(seed.SHOP, "Test phone", "Counter 1", R.jwk_of(key))["kid"]
    spots = dict(meter_bp=9050, spot2_bp=8820)
    meter = payload("ai", spots, kid)
    stone = payload("touchstone", spots, kid, seq=2, prev=R.digest(meter), huid="AB12C2")
    for p in (meter, stone):
        assert store.ingest(p, R.sign(p, key))["ok"]
    detail = {a["ref"]: a["detail"] for a in store.alerts(seed.SHOP) if a["kind"] == "expert_check"}
    assert detail[meter["id"]].startswith("Two meter readings at different spots disagree (90.50% and 88.20%")
    assert detail[stone["id"]].startswith("Two touchstone estimates at different spots disagree (90.50% and 88.20%")
