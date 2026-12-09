"""The payment step (7 Dec): the counter may note how the money moved, and the phone signs that with the warnings it
showed. Cash of Rs 2 lakh or more from one person in a day draws a penalty of the same amount on whoever takes it;
cash above Rs 10,000 to one person in a day is not deductible as the shop's expense; a sale or purchase above Rs 2 lakh
needs the PAN (or Form No. 97 when there is none). Raseed records the tick, never the PAN. A record, not tax advice."""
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
ARGS = dict(shop=seed.SHOP, ts="2026-11-30T11:00:00+05:30", staff="Counter 1", desc="Chain", huid="",
            hallmark="22K916", hallmark_bp=9160, gross_mg=20400, stones_mg=400, meter_bp=9142, rate_paise=1421400,
            rate_src="IBJA 999 AM", rate_at="2026-11-30T10:30:00+05:30", cut_bp=200)
LAKH = 10_000_000   # paise

SCRIPT = r"""
import * as C from './raseed/ui/shared/core.js';
const w = (o) => C.payWarnings(o);
const L = 10_000_000;
const out = {
  out_9999: w({ mode: 'cash', paise: 999_900 }), out_10000: w({ mode: 'cash', paise: 1_000_000 }),
  out_10001: w({ mode: 'cash', paise: 1_000_100 }), out_with_today: w({ mode: 'cash', paise: 15 * L / 10, today_paise: 5 * L / 10 }),
  in_199999: w({ mode: 'cash', pays: true, paise: 2 * L - 100 }), in_2l: w({ mode: 'cash', pays: true, paise: 2 * L }),
  in_with_today: w({ mode: 'cash', pays: true, paise: L, today_paise: L }), upi_big: w({ mode: 'upi', paise: 5 * L, deal_paise: 5 * L }),
  deal_2l: w({ mode: 'bank', deal_paise: 2 * L }), deal_above: w({ mode: 'bank', deal_paise: 2 * L + 100 }),
  deal_form97: w({ mode: 'bank', deal_paise: 3 * L, pan: 'form97' }), none: w({}),
  text: [C.payText({ mode: 'cash', pan: 'pan' }), C.payText({ mode: '', pan: 'form97' }), C.payText({ mode: 'set_off', pan: '' }), C.payText(null)],
  codes: Object.keys(C.PAY_WARN).sort(),
};
const base = { kid: 'KTESTKEY', shop: 'demo', seq: 1, prev: C.ZERO, ts: '2026-11-30T11:00:00+05:30', staff: 'Counter 1',
  desc: 'Chain', huid: '', huid_src: '', hallmark: '22K916', hallmark_bp: 9160, agree_bp: 50, gross_mg: 20400, stones_mg: 400,
  meter_bp: 9142, w_src: 'ai', w_conf: 97, p_src: 'ai', p_conf: 95, rate_paise: 1421400, rate_src: 'IBJA 999 AM',
  rate_at: '2026-11-30T10:30:00+05:30', rate_stale: false, cut_bp: 200, policy_bp: 200, approved: null, conf_by: 'in_person',
  conf_at: '2026-11-30T11:00:00+05:30', phone: '', lang: 'hi', heard: true, status: 'confirmed', buy: null };
out.noPay = 'pay' in C.buildPayload(base);
out.emptyPay = 'pay' in C.buildPayload({ ...base, pay: { mode: '', warn: '', pan: '' } });
out.withPay = C.buildPayload({ ...base, pay: { mode: 'cash', warn: 'cash_out_10k,pan', pan: '' } });
out.panOnly = C.buildPayload({ ...base, pay: { mode: '', warn: '', pan: 'pan' } }).pay;
console.log(JSON.stringify(out));
"""


@pytest.fixture(scope="module")
def js():
    if shutil.which("node") is None:
        pytest.skip("needs Node 20+")
    run = subprocess.run(["node", "--input-type=module", "-e", SCRIPT], cwd=ROOT, capture_output=True, text=True,
                         encoding="utf-8", check=True, timeout=60)
    return json.loads(run.stdout)


def test_cash_paid_to_the_family_warns_above_ten_thousand_and_at_two_lakh(js):
    assert js["out_9999"] == [] and js["out_10000"] == []           # Rs 10,000 itself is allowed: above it is not
    assert js["out_10001"] == ["cash_out_10k"]
    assert js["out_with_today"] == ["cash_out_10k", "cash_out_2l"]   # Rs 1.5 lakh now + Rs 50,000 earlier today


def test_cash_taken_from_the_family_warns_at_two_lakh_counting_the_day(js):
    assert js["in_199999"] == [] and js["in_2l"] == ["cash_in_2l"] and js["in_with_today"] == ["cash_in_2l"]
    assert js["upi_big"] == ["pan"]   # no cash warning by UPI; the PAN tick is still asked for above Rs 2 lakh


def test_the_pan_tick_is_asked_above_two_lakh_and_form_97_answers_it(js):
    assert js["deal_2l"] == [] and js["deal_above"] == ["pan"] and js["deal_form97"] == [] and js["none"] == []
    assert js["text"] == ["Cash, PAN seen", "Form No. 97 signed (no PAN)", "Set off in full", ""]
    assert js["codes"] == ["cash_in_2l", "cash_out_10k", "cash_out_2l", "pan"]
    assert set(store.CASH_WARN) == {c for c in js["codes"] if c.startswith("cash_")}   # the owner's alert text covers each


def test_a_receipt_carries_pay_only_when_something_was_noted(js):
    assert js["noPay"] is False and js["emptyPay"] is False
    assert js["withPay"]["pay"] == {"mode": "cash", "warn": "cash_out_10k,pan", "pan": ""}
    assert js["panOnly"] == {"mode": "", "warn": "", "pan": "pan"}
    assert R.problems(js["withPay"]) == []


def test_the_server_refuses_a_payment_record_a_phone_would_not_send():
    p = seed.build_payload(kid="KTESTKEY", seq=1, prev=R.ZERO, **ARGS)
    ok = [{"mode": "upi", "warn": "", "pan": ""}, {"mode": "", "warn": "", "pan": "form97"}, {"mode": "set_off"},
          {"mode": "cash", "warn": "cash_out_10k,cash_out_2l", "pan": "pan"}]
    bad = [{"mode": "cheque"}, {"mode": "cash", "pan": "ABCDE1234F"}, {"mode": "cash", "warn": "Cash; drop"},
           {"mode": "", "warn": "", "pan": ""}, {"mode": "cash", "pan": "pan", "pan_no": "ABCDE1234F"}, "cash", {"mode": 5}]
    assert [R.problems({**p, "pay": x}) for x in ok] == [[]] * len(ok)
    assert all(R.problems({**p, "pay": x}) for x in bad)
    assert any("never the PAN itself" in e for e in R.problems({**p, "pay": bad[4]}))


def test_cash_over_a_limit_flags_the_receipt_and_tells_the_owner():
    store.reset()
    store.upsert_shop(seed.SHOP, "Demo Jewellers", "Mandya")
    key = ec.generate_private_key(ec.SECP256R1())
    kid = store.enrol(seed.SHOP, "Test phone", "Counter 1", R.jwk_of(key))["kid"]
    prev = R.ZERO
    outs = []
    for seq, pay in enumerate([{"mode": "cash", "warn": "cash_out_10k", "pan": ""}, {"mode": "upi", "warn": "pan", "pan": ""},
                               None, {"mode": "bank", "warn": "", "pan": "pan"}], start=1):
        p = seed.build_payload(kid=kid, seq=seq, prev=prev, **ARGS)
        if pay:
            p["pay"] = pay
        outs.append(store.ingest(p, R.sign(p, key)))
        prev = R.digest(p)
    assert all(o["ok"] for o in outs)
    assert outs[0]["flags"] == ["cash over a tax limit: " + store.CASH_WARN["cash_out_10k"]]
    assert outs[1]["flags"] == ["above Rs 2 lakh with no PAN or Form No. 97 noted"]
    assert outs[2]["flags"] == [] and outs[3]["flags"] == []
    assert [a["ref"] for a in store.alerts(seed.SHOP) if a["kind"] == "cash_limit"] == [outs[0]["id"]]
    assert store.receipt(outs[0]["id"])["payload"]["pay"]["mode"] == "cash"


@pytest.mark.skipif(shutil.which("node") is None, reason="needs Node 20+")
def test_a_payment_the_phone_signed_verifies_on_the_server():
    # the canonical form with the new object is the same on both sides: signed in Node, checked in Python
    script = r"""
    import * as C from './raseed/ui/shared/core.js';
    const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const p = JSON.parse(process.argv[1]);
    console.log(JSON.stringify({ sig: await C.sign(pair.privateKey, p), jwk: await C.publicJwk(pair), digest: await C.digest(p) }));
    """
    p = seed.build_payload(kid="KTESTKEY", seq=1, prev=R.ZERO, **ARGS)
    p["pay"] = {"mode": "cash", "warn": "cash_out_10k,cash_out_2l,pan", "pan": ""}
    out = json.loads(subprocess.run(["node", "--input-type=module", "-e", script, json.dumps(p)], cwd=ROOT,
                                    capture_output=True, text=True, encoding="utf-8", check=True, timeout=30).stdout)
    assert out["digest"] == R.digest(p)
    assert R.verify(p, out["sig"], out["jwk"])
