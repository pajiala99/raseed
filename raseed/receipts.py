"""Signed receipts: the canonical form both sides sign and check, and the checks the server runs on sync.

A receipt's signed payload holds integers only (milligrams, basis points, paise), so JavaScript's
JSON.stringify and Python's json.dumps write identical bytes: floats like 20.0 would come out as "20" in
JavaScript and "20.0" in Python and break every signature.

The phone signs canonical(payload) with an ECDSA P-256 key held in its keystore (WebCrypto in the browser
build), producing a 64-byte IEEE P1363 signature (r || s). The server holds only public keys.
"""
from __future__ import annotations

import base64
import hashlib
import json
from datetime import datetime

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature, encode_dss_signature

ZERO = "0" * 64
B32 = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"   # no I, O, 0, 1: easy to read out over a phone


def canonical(payload: dict) -> bytes:
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode()


def digest(payload: dict) -> str:
    return hashlib.sha256(canonical(payload)).hexdigest()


def b64u(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def unb64u(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def key_id(jwk: dict) -> str:
    """Short, readable id of a public key: 'K' + 7 characters of its fingerprint."""
    h = hashlib.sha256(unb64u(jwk["x"]) + unb64u(jwk["y"])).digest()
    return "K" + "".join(B32[b % 32] for b in h[:7])


def receipt_code(payload: dict, sig_b64u: str) -> str:
    """The code sent by SMS: 8 characters, XXXX-XXXX, derived from the signed receipt."""
    h = hashlib.sha256(canonical(payload) + sig_b64u.encode()).digest()
    s = "".join(B32[b % 32] for b in h[:8])
    return f"{s[:4]}-{s[4:]}"


def public_key(jwk: dict) -> ec.EllipticCurvePublicKey:
    if jwk.get("kty") != "EC" or jwk.get("crv") != "P-256":
        raise ValueError("only EC P-256 keys are accepted")
    x, y = int.from_bytes(unb64u(jwk["x"]), "big"), int.from_bytes(unb64u(jwk["y"]), "big")
    return ec.EllipticCurvePublicNumbers(x, y, ec.SECP256R1()).public_key()


def verify(payload: dict, sig_b64u: str, jwk: dict) -> bool:
    try:
        raw = unb64u(sig_b64u)
    except Exception:
        return False
    if len(raw) != 64:
        return False
    der = encode_dss_signature(int.from_bytes(raw[:32], "big"), int.from_bytes(raw[32:], "big"))
    try:
        public_key(jwk).verify(der, canonical(payload), ec.ECDSA(hashes.SHA256()))
        return True
    except (InvalidSignature, ValueError):
        return False


def sign(payload: dict, private_key: ec.EllipticCurvePrivateKey) -> str:
    """Server-side signing, used only to seed the demo shop's history."""
    r, s = decode_dss_signature(private_key.sign(canonical(payload), ec.ECDSA(hashes.SHA256())))
    return b64u(r.to_bytes(32, "big") + s.to_bytes(32, "big"))


def jwk_of(private_key: ec.EllipticCurvePrivateKey) -> dict:
    n = private_key.public_key().public_numbers()
    return {"kty": "EC", "crv": "P-256", "x": b64u(n.x.to_bytes(32, "big")), "y": b64u(n.y.to_bytes(32, "big"))}


def parse_ts(ts: str) -> datetime:
    return datetime.fromisoformat(ts.replace("Z", "+00:00"))


def rupees(paise: int) -> str:
    """Indian grouping: 25519200 paise -> 2,55,192"""
    r = (2 * paise + 100) // 200          # Math.round(paise / 100), as the phone prints it
    s = str(abs(r))
    if len(s) > 3:
        head, tail, groups = s[:-3], s[-3:], []
        while len(head) > 2:
            groups.insert(0, head[-2:])
            head = head[:-2]
        if head:
            groups.insert(0, head)
        s = ",".join(groups) + "," + tail
    return ("-" if r < 0 else "") + s


def masked(payload: dict) -> dict:
    """What the public verifier may show: no full phone number, no photos, no names."""
    conf = dict(payload.get("conf") or {})
    if conf.get("phone"):
        conf["phone"] = conf["phone"][:3] + "******" + conf["phone"][-2:]
    conf.pop("name", None)
    out = {k: v for k, v in payload.items() if k != "conf"}
    out["conf"] = conf
    return out
