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
import re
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


def grams(mg: int) -> str:
    """A weight as the scale showed it, as the phone shows it (core.js grams): 20405 mg -> "20.405", 20400 -> "20.40"."""
    a = abs(int(mg))
    s = f"{a // 1000}.{a % 1000:03d}"
    return ("-" if mg < 0 else "") + (s if a % 10 else s[:-1])


def masked(payload: dict) -> dict:
    """What the public verifier may show: no full phone number, no photos, no names."""
    conf = dict(payload.get("conf") or {})
    if conf.get("phone"):
        conf["phone"] = conf["phone"][:3] + "******" + conf["phone"][-2:]
    conf.pop("name", None)
    out = {k: v for k, v in payload.items() if k != "conf"}
    out["conf"] = conf
    return out


# ------------------------------------------------------------------ what a synced receipt may contain
# The demo is public: anyone can enrol a key and sync a receipt they wrote by hand. These limits refuse anything a
# counter phone would never send, before it reaches the ledger or the owner's screen. They are generous on purpose.
MAX_PAYLOAD_BYTES, MAX_TEXT = 8_000, 200
ID_RE = re.compile(r"^RS-[A-Z2-9]{8}-\d{6}$")
TS_RE = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+05:30$")
PHOTO_RE = re.compile(r"^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$")
INTS = {("w", "gross_mg"): 10_000_000, ("w", "stones_mg"): 10_000_000, ("w", "net_mg"): 10_000_000,
        ("p", "meter_bp"): 10_000, ("p", "used_bp"): 10_000, ("rate", "g24_paise"): 100_000_000,
        ("", "value_paise"): 10**12, ("", "payout_paise"): 10**12, ("", "seq"): 10**6}
# What each other field holds when it is there: the shape every counter app has built since the first version
# (buildPayload in raseed/ui/shared/core.js, build_payload in seed.py; unchanged since 30 Nov). The dashboard and the
# checker read these without checking, so one hand-made receipt with no "item" emptied the owner's receipts list for
# everyone, and a time that was a number broke every page that showed it (4 Dec and before).
SHAPE = {"": {"v": "int", "kind": "text", "prev": "text", "kid": "text", "shop": "text", "staff": "text",
              "sim": "bool", "balance_paise": "int"},
         "item": {"desc": "text", "huid": "text", "huid_src": "text", "hallmark": "text"},
         "w": {"src": "text", "conf": "int", "sim": "bool"},
         "p": {"basis": "text", "src": "text", "conf": "int", "sim": "bool"},
         "rate": {"src": "text", "at": "text", "stale": "bool"},
         "conf": {"by": "text", "at": "text", "phone": "text", "lang": "text", "heard": "bool"},
         "buy": {"desc": "text", "net_mg": "int", "fine_bp": "int", "making_bp": "int", "value_paise": "int",
                 "making_paise": "int", "total_paise": "int"}}
KIND_WORDS = {"text": "text", "int": "a whole number", "bool": "true or false"}


def _holds(v, kind: str) -> bool:
    """A field that is there holds its kind; one left out (or null) is fine: a phone may not have it."""
    if v is None:
        return True
    if kind == "int":
        return isinstance(v, int) and not isinstance(v, bool) and abs(v) <= 10**12
    return isinstance(v, str if kind == "text" else bool)


def problems(payload) -> list[str]:
    """Why a synced payload is not a receipt a counter phone could have made (empty when it is fine)."""
    if not isinstance(payload, dict):
        return ["the receipt is not a JSON object"]
    out = []
    if len(canonical(payload)) > MAX_PAYLOAD_BYTES:
        out.append(f"the receipt is larger than {MAX_PAYLOAD_BYTES} bytes")

    def texts(v):
        if isinstance(v, str):
            yield v
        elif isinstance(v, dict):
            for x in v.values():
                yield from texts(x)
        elif isinstance(v, list):
            for x in v:
                yield from texts(x)
    if any(len(t) > MAX_TEXT for t in texts(payload)):
        out.append(f"a text field is longer than {MAX_TEXT} characters")
    rid, kid, seq = payload.get("id"), payload.get("kid"), payload.get("seq")
    if not isinstance(rid, str) or not ID_RE.match(rid):
        out.append("the receipt id is not RS-<key>-<6-digit number>")
    elif not (isinstance(seq, int) and rid == f"RS-{kid}-{seq:06d}"):
        out.append("the receipt id does not match its key and number")
    for (part, field), hi in INTS.items():
        v = (payload.get(part) or {}).get(field) if part else payload.get(field)
        if not isinstance(v, int) or isinstance(v, bool) or not 0 <= v <= hi:
            out.append(f"{(part + '.' if part else '') + field} must be a whole number from 0 to {hi}")
    for c in payload.get("cuts") or []:
        if not isinstance(c, dict) or not all(isinstance(c.get(k), int) and not isinstance(c.get(k), bool)
                                              and 0 <= c.get(k) <= 10**12 for k in ("bp", "amt")):
            out.append("each cut needs whole-number bp and amt")
            break
        if not (_holds(c.get("k"), "text") and _holds(c.get("policy_bp"), "int") and _holds(c.get("approved"), "text")):
            out.append("a cut's k, policy_bp or approved is not what a counter phone sends")
            break
    cuts = payload.get("cuts")
    if not (isinstance(cuts, list) and 1 <= len(cuts) <= 5 and isinstance(cuts[0], dict)
            and cuts[0].get("k") == "melting_loss"):
        out.append("cuts must start with the melting loss")
    for part in ("item", "w", "p", "rate", "conf"):
        if not isinstance(payload.get(part), dict):
            out.append(f"{part} must be an object")
    if payload.get("buy") is not None and not isinstance(payload.get("buy"), dict):
        out.append("buy must be an object")
    for part, fields in SHAPE.items():
        obj = payload.get(part) if part else payload
        for field, kind in fields.items() if isinstance(obj, dict) else ():
            if not _holds(obj.get(field), kind):
                out.append(f"{(part + '.' if part else '') + field} must be {KIND_WORDS[kind]}")
    # As the counter app writes it (IST, to the second): the dashboard's "today" and 7-day figures compare these as text,
    # so a hand-made "...Z" time landed on the wrong day.
    ts = payload.get("ts")
    try:
        if not isinstance(ts, str) or not TS_RE.match(ts):
            raise ValueError
        parse_ts(ts)   # and a real date: not 2026-13-45
    except ValueError:
        out.append("ts must be the time in India to the second, like 2026-12-04T10:30:00+05:30")
    if payload.get("status", "confirmed") not in ("confirmed", "disputed"):
        out.append('status must be "confirmed" or "disputed"')
    return out


def photo_ok(kind, data_url) -> bool:
    """A display photo the phone took: a short kind and a plain base64 JPEG, PNG or WebP under 400 KB."""
    return (isinstance(kind, str) and kind.isalnum() and len(kind) <= 12 and isinstance(data_url, str)
            and len(data_url) < 400_000 and bool(PHOTO_RE.match(data_url)))
