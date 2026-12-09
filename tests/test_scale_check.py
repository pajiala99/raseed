"""The scale's Legal Metrology verification and the family's next step after a dispute (7 Dec). The phone notes the
scale's verification certificate once; every receipt and pledge it signs carries the number and the valid-until
date, marked as declared by the shop (Raseed can't check a government register). A lapsed one is flagged and the
owner told once per phone. The photo of the stamp stays on the phone: it is never part of a receipt."""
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
CERT = "LM/KA/2026/0412"


def test_the_server_checks_the_scale_record_a_phone_sends():
    p = seed.build_payload(kid="KTESTKEY", seq=1, prev=R.ZERO, **ARGS)
    assert R.problems({**p, "lm": {"cert": CERT, "until": "2027-03-31"}}) == []
    bad = [{"cert": "", "until": "2027-03-31"}, {"cert": " ", "until": "2027-03-31"}, {"cert": "x" * 41, "until": "2027-03-31"},
           {"cert": CERT, "until": "2027-02-30"}, {"cert": CERT, "until": "31-03-2027"}, {"cert": CERT},
           {"cert": CERT, "until": "2027-03-31", "photo": "data:image/jpeg;base64,AA"}, CERT, {"cert": 5, "until": "2027-03-31"}]
    assert all(R.problems({**p, "lm": x}) for x in bad)


def test_a_lapsed_scale_flags_the_receipt_and_tells_the_owner_once():
    store.reset()
    store.upsert_shop(seed.SHOP, "Demo Jewellers", "Mandya")
    key = ec.generate_private_key(ec.SECP256R1())
    kid = store.enrol(seed.SHOP, "Test phone", "Counter 1", R.jwk_of(key))["kid"]
    prev, outs = R.ZERO, []
    # signed on 30 Nov: valid to 30 Nov is still valid that day; valid to 29 Nov had lapsed
    for seq, until in enumerate(["2026-11-30", "2026-11-29", "2026-11-29", None], start=1):
        p = seed.build_payload(kid=kid, seq=seq, prev=prev, **ARGS)
        if until:
            p["lm"] = {"cert": CERT, "until": until}
        outs.append(store.ingest(p, R.sign(p, key)))
        prev = R.digest(p)
    assert all(o["ok"] for o in outs)
    assert outs[0]["flags"] == [] and outs[3]["flags"] == []
    lapsed = "the scale's Legal Metrology verification had lapsed (valid to 2026-11-29, as declared)"
    assert outs[1]["flags"] == outs[2]["flags"] == [lapsed]
    assert [a["ref"] for a in store.alerts(seed.SHOP) if a["kind"] == "scale_lapsed"] == [f"{kid}:2026-11-29"]


@pytest.mark.skipif(shutil.which("node") is None, reason="needs Node 20+")
def test_the_phone_carries_the_scale_record_and_the_server_verifies_it():
    script = r"""
    import * as C from './raseed/ui/shared/core.js';
    const base = { kid: 'KTESTKEY', shop: 'demo', seq: 1, prev: C.ZERO, ts: '2026-11-30T11:00:00+05:30', staff: 'Counter 1',
      desc: 'Chain', huid: '', huid_src: '', hallmark: '22K916', hallmark_bp: 9160, agree_bp: 50, gross_mg: 20400, stones_mg: 400,
      meter_bp: 9142, w_src: 'ai', w_conf: 97, p_src: 'ai', p_conf: 95, rate_paise: 1421400, rate_src: 'IBJA 999 AM',
      rate_at: '2026-11-30T10:30:00+05:30', rate_stale: false, cut_bp: 200, policy_bp: 200, approved: null, conf_by: 'in_person',
      conf_at: '2026-11-30T11:00:00+05:30', phone: '', lang: 'hi', heard: true, status: 'disputed', buy: null };
    const lm = { cert: 'LM/KA/2026/0412-BRANCH-7', until: '2026-11-29', photo: 'data:image/jpeg;base64,AA' };
    const p = C.buildPayload({ ...base, lm });
    const pledge = C.buildPledge(C.buildPayload({ ...base, status: 'confirmed', lm: { ...lm, until: '2027-03-31' } }),
      { seq: 1, prev: C.ZERO, loan_paise: 10_000_000, conf_by: 'in_person', conf_at: base.ts, phone: '' });
    const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    console.log(JSON.stringify({ p, none: 'lm' in C.buildPayload({ ...base, lm: null }), empty: 'lm' in C.buildPayload({ ...base, lm: { cert: '', until: '' } }),
      pledgeLm: pledge.lm, lapsed: [C.lmLapsed(p), C.lmLapsed(pledge)], text: [C.lmText(p, 14), C.lmText(pledge)],
      helpline: C.HELPLINE, sig: await C.sign(pair.privateKey, p), jwk: await C.publicJwk(pair) }));
    """
    out = json.loads(subprocess.run(["node", "--input-type=module", "-e", script], cwd=ROOT, capture_output=True,
                                    text=True, encoding="utf-8", check=True, timeout=30).stdout)
    assert out["p"]["lm"] == {"cert": "LM/KA/2026/0412-BRANCH-7", "until": "2026-11-29"}   # never the stamp photo
    assert out["none"] is False and out["empty"] is False
    assert out["pledgeLm"] == {"cert": "LM/KA/2026/0412-BRANCH-7", "until": "2027-03-31"}
    assert out["lapsed"] == [True, False]
    assert out["text"] == ["LAPSED 29 Nov 2026 · cert LM/KA/2026/04…", "valid to 31 Mar 2027 · cert LM/KA/2026/0412-BRANCH-7"]
    assert "1915" in out["helpline"] and "edaakhil.nic.in" in out["helpline"]
    assert R.problems(out["p"]) == [] and R.verify(out["p"], out["sig"], out["jwk"])   # same canonical form both sides
