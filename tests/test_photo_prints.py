"""Photo fingerprints (7 Dec): the phone signs the SHA-256 of each display and hallmark photo inside the receipt, so a
photo swapped after signing no longer matches. The phone and the server must compute the same fingerprint, the server
keeps only photos that match, and the owner is told about any that doesn't."""
import base64
import hashlib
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


def photo(seed_bytes: bytes) -> str:
    """A stand-in for a phone's JPEG: the server checks the data URL's form and size, not the picture."""
    return "data:image/jpeg;base64," + base64.b64encode(b"\xff\xd8\xff\xe0" + seed_bytes * 40).decode()


SCALE, METER, OTHER = photo(b"scale"), photo(b"meter"), photo(b"swapped")


def test_the_fingerprint_is_the_sha256_of_the_photos_own_bytes():
    raw = base64.b64decode(SCALE.split(",", 1)[1])
    assert R.photo_sha(SCALE) == hashlib.sha256(raw).hexdigest() != R.photo_sha(OTHER)


@pytest.mark.skipif(shutil.which("node") is None, reason="needs Node 20+")
def test_the_phone_and_the_server_compute_the_same_fingerprints():
    script = ("import * as C from './raseed/ui/shared/core.js';"
              f"console.log(JSON.stringify(await C.photoPrints({json.dumps({'scale': SCALE, 'meter': METER, 'bad': 'x'})})));")
    out = json.loads(subprocess.run(["node", "--input-type=module", "-e", script], cwd=ROOT, capture_output=True,
                                    text=True, encoding="utf-8", check=True, timeout=30).stdout)
    assert out == {"meter": R.photo_sha(METER), "scale": R.photo_sha(SCALE)}   # not a photo: no fingerprint


def signed(key, kid, seq, prev, ph):
    p = seed.build_payload(kid=kid, seq=seq, prev=prev, **ARGS)
    p["ph"] = ph
    return p, R.sign(p, key)


def test_fingerprints_pass_the_servers_checks_and_odd_ones_do_not():
    p = seed.build_payload(kid="KTESTKEY", seq=1, prev=R.ZERO, **ARGS)
    assert R.problems({**p, "ph": {"scale": R.photo_sha(SCALE)}}) == []
    assert R.problems({**p, "ph": {"scale": "not-a-hash"}}) != []
    assert R.problems({**p, "ph": {"scale": R.photo_sha(SCALE).upper()}}) != []
    assert R.problems({**p, "ph": {}}) != []
    assert R.problems({**p, "ph": "abc"}) != []


def test_the_server_keeps_matching_photos_and_flags_a_swapped_or_missing_one():
    store.reset()
    store.upsert_shop(seed.SHOP, "Demo Jewellers", "Mandya")
    key = ec.generate_private_key(ec.SECP256R1())
    kid = store.enrol(seed.SHOP, "Test phone", "Counter 1", R.jwk_of(key))["kid"]

    p1, s1 = signed(key, kid, 1, R.ZERO, {"scale": R.photo_sha(SCALE), "meter": R.photo_sha(METER)})
    out = store.ingest(p1, s1, photos={"scale": SCALE, "meter": METER})
    assert out["ok"] and out["flags"] == []
    assert store.receipt(p1["id"])["photos"] == {"scale": SCALE, "meter": METER}

    p2, s2 = signed(key, kid, 2, R.digest(p1), {"scale": R.photo_sha(SCALE), "meter": R.photo_sha(METER)})
    out = store.ingest(p2, s2, photos={"scale": OTHER})   # the scale photo swapped, the meter photo not sent
    assert out["ok"]
    assert "scale photo does not match its signed fingerprint: not kept" in out["flags"]
    assert "meter photo not received" in out["flags"]
    kept = store.receipt(p2["id"])
    assert kept["photos"] == {} and kept["flags"] == out["flags"]
    assert [a["ref"] for a in store.alerts(seed.SHOP) if a["kind"] == "photo_mismatch"] == [p2["id"]]


def test_a_receipt_without_fingerprints_keeps_its_photos_as_before():
    store.reset()
    store.upsert_shop(seed.SHOP, "Demo Jewellers", "Mandya")
    key = ec.generate_private_key(ec.SECP256R1())
    kid = store.enrol(seed.SHOP, "Test phone", "Counter 1", R.jwk_of(key))["kid"]
    p = seed.build_payload(kid=kid, seq=1, prev=R.ZERO, **ARGS)
    out = store.ingest(p, R.sign(p, key), photos={"scale": SCALE})
    assert out["ok"] and out["flags"] == [] and store.receipt(p["id"])["photos"] == {"scale": SCALE}
