"""Spot readings (7 Dec): a second purity reading at another spot, asked for only when the first one needs checking,
and the outcome the phone and the server must both build: the hallmark or the average when the readings agree, the
lower reading and "expert check before melting" when they don't. A receipt with one reading is exactly as before."""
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
JS_EXTRA = dict(huid_src="manual", w_src="ai", w_conf=97, p_src="ai", p_conf=95, policy_bp=200, conf_by="otp",
                conf_at=ARGS["ts"], phone="+91******12", lang="hi", heard=True, status="confirmed", agree_bp=50)

# hallmark, first reading, second reading -> purity used, whether an expert must check before melting
CASES = {
    "hallmarked, the second spot agrees": (dict(meter_bp=9050, spot2_bp=9140), 9160, False),
    "hallmarked, the second spot disagrees too": (dict(meter_bp=9050, spot2_bp=8820), 8820, True),
    "hallmarked, a high second spot (plating)": (dict(meter_bp=9050, spot2_bp=9900), 9050, True),
    "no hallmark, the spots agree": (dict(hallmark="", hallmark_bp=0, meter_bp=9141, spot2_bp=9180), 9160, False),
    "no hallmark, the spots disagree": (dict(hallmark="", hallmark_bp=0, meter_bp=9150, spot2_bp=8700), 8700, True),
}


def js(mode, data):
    out = subprocess.run(["node", "tests/js_sign.mjs", mode, json.dumps(data)], cwd=ROOT, capture_output=True,
                         text=True, encoding="utf-8", check=True, timeout=30)
    return json.loads(out.stdout)


def test_one_reading_the_hallmark_agrees_with_needs_nothing_more():
    assert seed.second_reading(9160, 9142, None) is None
    p = seed.build_payload(kid="KTESTKEY", **ARGS)
    assert "spot2_bp" not in p["p"] and "check" not in p["p"] and p["p"]["used_bp"] == 9160


@pytest.mark.parametrize("over,used,expert", CASES.values(), ids=CASES.keys())
def test_the_outcome_of_two_readings(over, used, expert):
    p = seed.build_payload(kid="KTESTKEY", **{**ARGS, **over})
    assert p["p"]["used_bp"] == used
    assert p["p"]["spot2_bp"] == over["spot2_bp"] and p["p"]["meter_bp"] == over["meter_bp"]
    assert (p["p"].get("check") == "expert") is expert
    assert R.problems(p) == []


@node
@pytest.mark.parametrize("over,used,expert", CASES.values(), ids=CASES.keys())
def test_the_phone_builds_the_same_receipt_with_two_readings(over, used, expert):
    out = js("sign", {**ARGS, **JS_EXTRA, **over, "spot2_src": "ai", "spot2_conf": 95})
    p = out["payload"]
    assert R.verify(p, out["sig"], out["jwk"]) and R.problems(p) == []
    assert R.canonical(p) == R.canonical(seed.build_payload(kid=out["kid"], **{**ARGS, **over}))
    assert p["p"]["used_bp"] == used and (p["p"].get("check") == "expert") is expert


@node
def test_when_the_phone_asks_for_a_second_reading():
    script = ("import * as C from './raseed/ui/shared/core.js';"
              "console.log(JSON.stringify([C.secondReason(9160, 9142), C.secondReason(9160, 9050), C.secondReason(0, 9142),"
              " C.secondReason(9160, 9110), C.secondReason(9160, 9109)]));")
    out = subprocess.run(["node", "--input-type=module", "-e", script], cwd=ROOT, capture_output=True, text=True,
                         encoding="utf-8", check=True, timeout=30)
    agree, off, none, edge_in, edge_out = json.loads(out.stdout)
    assert agree == "" and edge_in == ""   # within 0.50% of the hallmark: one reading is enough
    assert "1.10% away from the hallmark's 91.60%" in off and "0.51%" in edge_out
    assert none == "No hallmark to check the meter against"


def test_the_server_refuses_a_second_reading_no_phone_would_send():
    p = seed.build_payload(kid="KTESTKEY", **{**ARGS, "meter_bp": 9050, "spot2_bp": 9140})
    assert R.problems({**p, "p": {**p["p"], "spot2_bp": 0}}) != []
    assert R.problems({**p, "p": {**p["p"], "spot2_bp": 12000}}) != []
    assert R.problems({**p, "p": {**p["p"], "check": "maybe"}}) != []


def test_readings_that_disagree_flag_the_receipt_and_alert_the_owner():
    store.reset()
    store.upsert_shop(seed.SHOP, "Demo Jewellers", "Mandya")
    key = ec.generate_private_key(ec.SECP256R1())
    kid = store.enrol(seed.SHOP, "Test phone", "Counter 1", R.jwk_of(key))["kid"]
    good = seed.build_payload(kid=kid, **{**ARGS, "meter_bp": 9050, "spot2_bp": 9140})
    out = store.ingest(good, R.sign(good, key))
    assert out["ok"] and not any("expert" in f for f in out["flags"])
    bad = seed.build_payload(kid=kid, **{**ARGS, "seq": 2, "prev": R.digest(good), "huid": "AB12C2",
                                         "meter_bp": 9050, "spot2_bp": 8820})
    out = store.ingest(bad, R.sign(bad, key))
    assert out["ok"] and "purity readings disagree: expert check before melting" in out["flags"]
    alert = [a for a in store.alerts(seed.SHOP) if a["kind"] == "expert_check"]
    assert len(alert) == 1 and alert[0]["ref"] == bad["id"] and "90.50% and 88.20%" in alert[0]["detail"]
