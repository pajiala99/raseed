"""The borrower's release code (7 Dec): a pledge signs only a slow fingerprint of the code printed on the borrower's
certificate, never the code; a release records how the borrower's half was given (the code, or the branch manager's
approval as an exception). The pledge terms and the release check are read aloud with their figures in seven languages.
This checks the figures and the structure, not the prose."""
import hashlib
import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
pytestmark = pytest.mark.skipif(shutil.which("node") is None, reason="needs Node 20+")
LANGS = ["hi", "en", "kn", "ta", "te", "mr", "bn"]

SCRIPT = r"""
import * as C from './raseed/ui/shared/core.js';
import * as V from './raseed/ui/app/voice.js';
const out = {};
const codes = Array.from({ length: 300 }, () => C.newReleaseCode());
out.codes = codes.slice(0, 3); out.allValid = codes.every((c) => C.releaseCodeOf(c) === c); out.unique = new Set(codes).size;
out.norm = ['abcde fgh23', ' ABCDE-FGH23 ', 'ABCDEFGH23', 'ABCDE-FGHI2', 'ABCDE-FGH2', 'ABCDE-FGH234', 'ABCD0-FGH23', ''].map(C.releaseCodeOf);
const id = C.pledgeId('KTESTKEY', 7);
out.id = id; out.rk = await C.releaseKey(id, 'ABCDE-FGH23'); out.rkOther = await C.releaseKey(C.pledgeId('KTESTKEY', 8), 'ABCDE-FGH23');
out.qr = C.releaseQR(id, 'ABCDE-FGH23');
const base = { kid: 'KTESTKEY', shop: 'demo', seq: 3, prev: C.ZERO, ts: '2026-11-30T11:00:00+05:30', staff: 'Counter 1',
  desc: 'Chain', huid: '', huid_src: '', hallmark: '22K916', hallmark_bp: 9160, agree_bp: 50, gross_mg: 20400, stones_mg: 400,
  meter_bp: 9142, w_src: 'ai', w_conf: 97, p_src: 'ai', p_conf: 95, rate_paise: 1421400, rate_src: 'IBJA 999 AM',
  rate_at: '2026-11-30T10:30:00+05:30', rate_stale: false, cut_bp: 200, policy_bp: 200, approved: null, conf_by: null,
  conf_at: '2026-11-30T11:00:00+05:30', phone: '', lang: 'hi', heard: false, status: 'confirmed', buy: null };
const x = C.buildPayload(base), terms = { seq: 7, prev: C.ZERO, loan_paise: 15_000_000, conf_by: 'in_person', conf_at: base.ts, phone: '' };
out.pledge = C.buildPledge(x, { ...terms, rk: out.rk, heard: 'kn' }); out.pledgeOld = C.buildPledge(x, terms);
const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
const sig = await C.sign(pair.privateKey, out.pledge), jwk = await C.publicJwk(pair);
out.sigOk = await C.verifySig(jwk, out.pledge, sig); out.sigSwapped = await C.verifySig(jwk, { ...out.pledge, rk: out.rkOther }, sig);
const rel = (key, status = 'confirmed') => C.buildRelease({ kid: 'KTESTKEY', shop: 'demo', seq: 8, prev: C.ZERO, ts: base.ts, staff: 'Counter 1',
  pledge_id: id, pledge_hash: C.ZERO, gross_mg: 20400, pledged_mg: 20400, tol_mg: 10, w_src: 'manual', w_conf: 100,
  conf_by: 'in_person', conf_at: base.ts, phone: '', status, ph: {}, key, heard: 'kn' });
out.relCode = rel({ by: 'code', code: 'ABCDE-FGH23' }); out.relMgr = rel({ by: 'manager', why: 'lost' }); out.relNone = rel(null, 'disputed');
for (const r of [out.relCode, out.relMgr, out.relNone]) C.canonical(r);   // integers only: throws otherwise
out.say = {};
for (const l of V.ORDER) out.say[l] = {
  pledge: V.pledgeText(l, out.pledge), check: V.releaseText(l, { now_mg: 20400, then_mg: 20400, tol_mg: 10 }),
  ok: V.releaseText(l, { now_mg: 20410, then_mg: 20400, tol_mg: 10, status: 'confirmed', key: { by: 'code' } }),
  mgr: V.releaseText(l, { now_mg: 20410, then_mg: 20400, tol_mg: 10, status: 'confirmed', key: { by: 'manager' } }),
  held: V.releaseText(l, { now_mg: 19900, then_mg: 20400, tol_mg: 10, status: 'disputed' }) };
console.log(JSON.stringify(out));
"""


@pytest.fixture(scope="module")
def out():
    run = subprocess.run(["node", "--input-type=module", "-e", SCRIPT], cwd=ROOT, capture_output=True, text=True,
                         encoding="utf-8", check=True, timeout=60)
    return json.loads(run.stdout)


def test_codes_are_ten_unambiguous_characters_and_typing_is_forgiving(out):
    assert all(re.fullmatch(r"[A-HJ-NP-Z2-9]{5}-[A-HJ-NP-Z2-9]{5}", c) for c in out["codes"])
    assert out["allValid"] is True and out["unique"] == 300
    # lower case, spaces and a missing dash are fine; I, O, 0, 1 and the wrong length are not codes
    assert out["norm"] == ["ABCDE-FGH23", "ABCDE-FGH23", "ABCDE-FGH23", "", "", "", "", ""]


def test_the_fingerprint_is_pbkdf2_salted_with_the_pledge(out):
    want = hashlib.pbkdf2_hmac("sha256", b"ABCDE-FGH23", b"raseed-release:PL-KTESTKEY-000007", 100_000).hex()
    assert out["id"] == "PL-KTESTKEY-000007" and out["rk"] == want
    assert out["rkOther"] != want   # the same code on another pledge has another fingerprint
    assert out["qr"] == "RASEED-RELEASE:PL-KTESTKEY-000007:ABCDE-FGH23"


def test_the_pledge_signs_the_fingerprint_never_the_code(out):
    p = out["pledge"]
    assert p["rk"] == out["rk"] and p["heard"] == "kn" and p["id"] == out["id"]
    assert "ABCDE" not in json.dumps(p)
    assert "rk" not in out["pledgeOld"] and "heard" not in out["pledgeOld"]   # earlier pledges are unchanged
    assert out["sigOk"] is True and out["sigSwapped"] is False


def test_a_release_records_how_the_borrowers_half_was_given(out):
    assert out["relCode"]["key"] == {"by": "code", "code": "ABCDE-FGH23"}   # spent once the gold is back, so it can show
    assert out["relMgr"]["key"] == {"by": "manager", "why": "lost"}
    assert "key" not in out["relNone"] and out["relNone"]["status"] == "disputed"
    assert out["relCode"]["heard"] == "kn"


@pytest.mark.parametrize("lang", LANGS)
def test_the_pledge_and_release_are_read_aloud_with_their_figures(out, lang):
    say = out["say"][lang]
    # gross, stones, net, purity, value, the RBI limit and the loan (rupees without commas, as spoken)
    for fig in ["20.40", "0.40", "20.00", "91.60", "260400", "221340", "150000"]:
        assert fig in say["pledge"], (lang, fig)
    assert "20.41" in say["ok"] and "20.40" in say["ok"]
    assert "20.40" in say["check"] and len(say["check"]) < len(say["ok"])   # before signing: the weights only
    assert say["mgr"] != say["ok"] and len(say["mgr"]) > len(say["ok"])   # the exception is said out loud
    assert "0.50" in say["held"] and "1 4 4 4 8" in say["held"]          # the RBI's line, digit by digit
    assert "1 4 4 4 8" not in say["ok"]
