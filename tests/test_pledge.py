"""Pledge mode (7 Dec): a gold-loan branch's pledge certificate and release check, built on the counter phone with the
same valuation as an exchange. The loan limits follow the RBI (Lending Against Gold and Silver Collateral) Directions,
2025, para 19: up to Rs 2.5 lakh, 85% of the gold's value; above that up to Rs 5 lakh, 80%; above Rs 5 lakh, 75%."""
import json
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
pytestmark = pytest.mark.skipif(shutil.which("node") is None, reason="needs Node 20+")

SCRIPT = r"""
import * as C from './raseed/ui/shared/core.js';
const out = {};
out.max = [35_000_000, 70_000_000, 20_000_000, 0, 29_411_765].map(C.maxLoan);
out.tier = [25_000_000, 25_000_100, 50_000_000, 50_000_100].map(C.ltvFor);
// every loan up to the limit is within its own tier, and a rupee more is not
let ok = true;
for (let v = 1_000_000; v < 200_000_000; v += 977_777) {
  const m = C.maxLoan(v), allowed = (l) => l * 10_000 <= C.ltvFor(l) * v;
  if (!allowed(m) || allowed(m + 100)) ok = false;
}
out.limitHolds = ok;
const base = { kid: 'KTESTKEY', shop: 'demo', seq: 3, prev: C.ZERO, ts: '2026-11-30T11:00:00+05:30', staff: 'Counter 1',
  desc: 'Chain', huid: '', huid_src: '', hallmark: '22K916', hallmark_bp: 9160, agree_bp: 50, gross_mg: 20400, stones_mg: 400,
  meter_bp: 9142, w_src: 'ai', w_conf: 97, p_src: 'ai', p_conf: 95, rate_paise: 1421400, rate_src: 'IBJA 999 AM',
  rate_at: '2026-11-30T10:30:00+05:30', rate_stale: false, cut_bp: 200, policy_bp: 200, approved: null, conf_by: null,
  conf_at: '2026-11-30T11:00:00+05:30', phone: '', lang: 'hi', heard: false, status: 'confirmed', buy: null,
  ph: { scale: 'a'.repeat(64) } };
const x = C.buildPayload(base);
const pledge = C.buildPledge(x, { seq: 1, prev: C.ZERO, loan_paise: 15_000_000, conf_by: 'in_person', conf_at: base.ts, phone: '+91******12' });
const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
const sig = await C.sign(pair.privateKey, pledge), jwk = await C.publicJwk(pair);
out.pledge = pledge; out.pledgeSigned = await C.verifySig(jwk, pledge, sig);
out.pledgeAltered = await C.verifySig(jwk, { ...pledge, loan: { ...pledge.loan, paise: 16_000_000 } }, sig);
out.exchangeValue = x.value_paise;
const rel = (gross_mg) => C.buildRelease({ kid: 'KTESTKEY', shop: 'demo', seq: 2, prev: C.ZERO, ts: base.ts, staff: 'Counter 1',
  pledge_id: pledge.id, pledge_hash: C.ZERO, gross_mg, pledged_mg: 20400, tol_mg: 10, w_src: 'manual', w_conf: 100,
  conf_by: 'in_person', conf_at: base.ts, phone: '', status: 'confirmed', ph: {} });
out.releases = [20400, 20410, 20390, 20420, 19900].map((g) => { const r = rel(g); C.canonical(r); return [r.match, r.w.diff_mg, 'ph' in r]; });
console.log(JSON.stringify(out));
"""


@pytest.fixture(scope="module")
def out():
    run = subprocess.run(["node", "--input-type=module", "-e", SCRIPT], cwd=ROOT, capture_output=True, text=True,
                         encoding="utf-8", check=True, timeout=60)
    return json.loads(run.stdout)


def test_the_largest_loan_follows_the_rbi_tiers(out):
    # Rs 3.5 lakh of gold: 85% would be Rs 2.975 lakh, but a loan above Rs 2.5 lakh is held to 80%: Rs 2.8 lakh.
    # Rs 7 lakh: 75% (Rs 5.25 lakh). Rs 2 lakh: 85% (Rs 1.7 lakh). Whole rupees, never above the limit.
    assert out["max"] == [28_000_000, 52_500_000, 17_000_000, 0, 25_000_000]
    assert out["tier"] == [8500, 8000, 8000, 7500]
    assert out["limitHolds"] is True


def test_the_pledge_certificate_is_signed_and_values_the_gold_as_an_exchange_would(out):
    p = out["pledge"]
    assert p["kind"] == "pledge" and p["id"] == "PL-KTESTKEY-000001" and p["seq"] == 1
    assert p["value_paise"] == out["exchangeValue"] == 26_040_000   # 20.00 g x 91.60% x Rs 14,214/g, whole rupees
    assert p["loan"] == {"paise": 15_000_000, "max_paise": 22_134_000, "ltv_bp": 8500}
    assert p["w"]["stones_mg"] == 400 and p["p"]["used_bp"] == 9160 and p["ph"] == {"scale": "a" * 64}
    assert "cuts" not in p and "payout_paise" not in p   # a pledge has no melting loss and pays nothing out
    assert out["pledgeSigned"] is True and out["pledgeAltered"] is False


def test_the_release_check_matches_within_one_scale_step(out):
    # same weight, one 0.01 g step either way: matches; two steps or half a gram: differs
    assert out["releases"] == [[True, 0, False], [True, 10, False], [True, -10, False], [False, 20, False],
                               [False, -500, False]]
