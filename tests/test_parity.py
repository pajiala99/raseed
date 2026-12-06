"""The phone (JavaScript, raseed/ui/shared/core.js) and the server (Python) must agree byte for byte.

Runs the counter app's own code under Node: it builds and signs a receipt with a fresh P-256 key, and the server's
code has to accept it, derive the same key id and receipt code, and build the identical payload from the same inputs.
"""
import json
import shutil
import subprocess
from pathlib import Path

import pytest
from cryptography.hazmat.primitives.asymmetric import ec

from raseed import receipts as R
from raseed import seed

ROOT = Path(__file__).resolve().parents[1]
pytestmark = pytest.mark.skipif(shutil.which("node") is None, reason="needs Node 20+")

ARGS = dict(seq=1, prev=R.ZERO, shop=seed.SHOP, ts="2026-11-30T11:00:00+05:30", staff="Counter 1", desc="Chain",
            huid="AB12C1", hallmark="22K916", hallmark_bp=9160, gross_mg=20400, stones_mg=400, meter_bp=9142,
            rate_paise=1421400, rate_src="IBJA 999 AM", rate_at="2026-11-30T11:30:00+05:30", cut_bp=200)
JS_EXTRA = dict(huid_src="manual", w_src="ai", w_conf=97, p_src="ai", p_conf=95, policy_bp=200, conf_by="otp",
                conf_at=ARGS["ts"], phone="+91******12", lang="hi", heard=True, status="confirmed")


def js(mode: str, data: dict) -> dict:
    out = subprocess.run(["node", "tests/js_sign.mjs", mode, json.dumps(data)], cwd=ROOT, capture_output=True,
                         text=True, encoding="utf-8", check=True, timeout=30)
    return json.loads(out.stdout)


@pytest.mark.parametrize("over", [{}, {"gross_mg": 7425, "stones_mg": 0, "meter_bp": 8790, "cut_bp": 275},
                                  {"gross_mg": 33333, "stones_mg": 1250, "rate_paise": 1252920, "cut_bp": 150},
                                  {"gross_mg": 20405, "stones_mg": 0, "rate_paise": 1257470, "cut_bp": 225}])
def test_phone_signed_receipt_checks_out_on_the_server(over):
    out = js("sign", {**ARGS, **JS_EXTRA, **over})
    p, sig, jwk = out["payload"], out["sig"], out["jwk"]
    assert R.key_id(jwk) == out["kid"]
    assert R.verify(p, sig, jwk)
    assert R.digest(p) == out["digest"]
    assert R.receipt_code(p, sig) == out["code"]
    assert R.canonical(p) == R.canonical(seed.build_payload(kid=out["kid"], **{**ARGS, **over}))
    assert not R.verify({**p, "payout_paise": p["payout_paise"] - 100}, sig, jwk)
    assert R.problems(p) == []   # a receipt the phone builds always passes the server's limits


PHONE_SHAPES = {
    "new piece, family pays": dict(buy={"desc": "jewellery", "net_mg": 30000, "fine_bp": 9160, "making_bp": 1200}),
    "new piece, family receives": dict(buy={"desc": "jewellery", "net_mg": 1500, "fine_bp": 9160, "making_bp": 800}),
    "disputed in person, no phone, no HUID": dict(status="disputed", conf_by="in_person", phone="", heard=False,
                                                  huid="", huid_src=""),
    "typed readings, approved cut, stale rate": dict(w_src="manual", w_conf=100, p_src="manual", p_conf=100, cut_bp=350,
                                                     approved="owner PIN", rate_stale=True),
    "no hallmark, the meter's reading used": dict(hallmark="", hallmark_bp=0, meter_bp=8790),
}


@pytest.mark.parametrize("over", PHONE_SHAPES.values(), ids=PHONE_SHAPES.keys())
def test_every_kind_of_exchange_the_phone_signs_passes_the_servers_checks(over):
    """Since 4 Dec the server refuses a synced receipt not shaped like a counter phone's. Every kind of exchange the
    app can sign must still pass, not only the plain one above: a new piece bought in the same visit (the family
    paying or receiving the balance), a dispute confirmed in person with no phone or HUID, typed readings with an
    owner-approved cut and a stale rate, a piece with no hallmark."""
    out = js("sign", {**ARGS, **JS_EXTRA, **over})
    p = out["payload"]
    assert R.verify(p, out["sig"], out["jwk"])
    assert R.problems(p) == []
    assert ("buy" in p) == ("buy" in over)
    if "buy" in over:
        # 20 g of old gold: a 30 g new piece leaves the family a balance to pay, a 1.5 g one a balance to receive
        assert (p["balance_paise"] > 0) == (over["buy"]["net_mg"] > ARGS["gross_mg"] - ARGS["stones_mg"])


def test_server_signed_receipt_checks_out_on_the_phone():
    key = ec.generate_private_key(ec.SECP256R1())
    jwk = R.jwk_of(key)
    p = seed.build_payload(kid=R.key_id(jwk), **ARGS)
    sig = R.sign(p, key)
    assert js("verify", {"payload": p, "sig": sig, "jwk": jwk})["ok"] is True
    assert js("verify", {"payload": {**p, "seq": 2}, "sig": sig, "jwk": jwk})["ok"] is False


def test_rounding_matches_the_phone_on_exact_halves():
    # value 2,604,025 paise x 2% = 52,080.5 paise: Math.round gives 52,081, Python's round() would give 52,080
    assert seed.half_up(2_604_025 * 200, 10_000) == 52_081
    assert R.rupees(250) == "3" and R.rupees(-250) == "-2"
