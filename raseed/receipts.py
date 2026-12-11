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
    if conf.get("phone") and not MASKED_PHONE.match(conf["phone"]):   # signed masked: shown as signed, or the check fails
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
              "sim": "bool", "balance_paise": "int", "settle": "text"},   # settle: "melt" since 7 Dec
         "item": {"desc": "text", "huid": "text", "huid_src": "text", "hallmark": "text"},
         "w": {"src": "text", "conf": "int", "sim": "bool"},
         "p": {"basis": "text", "src": "text", "conf": "int", "sim": "bool",
               "spot2_bp": "int", "spot2_src": "text", "spot2_conf": "int", "check": "text",   # spot readings, 7 Dec
               "xrf": "text"},   # what a photographed XRF report showed besides gold, 8 Dec
         "rate": {"src": "text", "at": "text", "stale": "bool"},
         "conf": {"by": "text", "at": "text", "phone": "text", "lang": "text", "heard": "bool"},
         "buy": {"desc": "text", "net_mg": "int", "fine_bp": "int", "making_bp": "int", "value_paise": "int",
                 "making_paise": "int", "total_paise": "int"},
         "pay": {"mode": "text", "warn": "text", "pan": "text"},   # how the money moved, 7 Dec
         "lm": {"cert": "text", "until": "text"}}   # the scale's Legal Metrology verification, as declared, 7 Dec
KIND_WORDS = {"text": "text", "int": "a whole number", "bool": "true or false"}
# Added 7 Dec, all optional, so every receipt made before still passes: the second purity reading, the photos'
# fingerprints (SHA-256 of each photo's bytes, signed with the receipt) and how the money moved.
HEX64 = re.compile(r"^[0-9a-f]{64}$")
PAY_MODES, PAN_TICKS = ("set_off", "upi", "bank", "cash"), ("", "pan", "form97")
PAY_WARN = re.compile(r"^(?:[a-z0-9_]{1,24}(?:,[a-z0-9_]{1,24}){0,7})?$")   # core.js payWarnings codes, comma-joined
# How the family confirmed, their number and the read-aloud language, as every counter app has signed them since the
# first version (11 Dec): every page says "confirmed in person" for anything but "otp", and the public checker
# re-masks the number before it checks the signature.
CONF_BY, LANGS = ("otp", "in_person"), ("hi", "en", "kn", "ta", "te", "mr", "bn")
MASKED_PHONE = re.compile(r"^(?:\+91\*{6}\d{1,2})?$")   # one digit: a number only begun, as counter apps before 11 Dec sent it


def _added_fields(payload: dict) -> list[str]:
    out = []
    p = payload.get("p") if isinstance(payload.get("p"), dict) else {}
    s2 = p.get("spot2_bp")
    if s2 is not None and not (isinstance(s2, int) and not isinstance(s2, bool) and 0 < s2 <= 10_000):
        out.append("p.spot2_bp must be a whole number from 1 to 10000")
    if p.get("check") not in (None, "", "expert"):
        out.append('p.check must be "expert" when it is there')
    ph = payload.get("ph")
    if ph is not None and not (isinstance(ph, dict) and 0 < len(ph) <= 6 and all(
            isinstance(k, str) and k.isalnum() and len(k) <= 12 and isinstance(v, str) and HEX64.match(v)
            for k, v in ph.items())):
        out.append("ph must give each photo's SHA-256 as 64 hex characters")
    pay = payload.get("pay")
    if pay is not None:
        if isinstance(pay, dict) and not set(pay) <= {"mode", "warn", "pan"}:
            out.append("pay holds only mode, warn and pan: never the PAN itself")
        elif not isinstance(pay, dict) or pay.get("mode", "") not in ("",) + PAY_MODES:
            out.append("pay.mode must be set_off, upi, bank, cash or empty")
        elif pay.get("pan", "") not in PAN_TICKS:
            out.append('pay.pan must be "pan", "form97" or empty')
        elif not isinstance(pay.get("warn", ""), str) or not PAY_WARN.match(pay.get("warn", "")):
            out.append("pay.warn must be warning codes joined by commas")
        elif not pay.get("mode") and not pay.get("pan"):
            out.append("pay must note how it was paid or the PAN tick")
    lm = payload.get("lm")
    if lm is not None and not (isinstance(lm, dict) and set(lm) == {"cert", "until"} and isinstance(lm["cert"], str)
                               and 0 < len(lm["cert"].strip()) <= 40 and _is_date(lm["until"])):
        out.append("lm must give the scale's certificate (1 to 40 characters) and the date it is valid until, like 2027-03-31")
    settle = payload.get("settle")   # settled on the melted bar (7 Dec): no blanket melting-loss cut on the receipt
    if settle is not None:
        cut = (payload.get("cuts") or [{}])[0] if isinstance(payload.get("cuts"), list) else {}
        if settle != "melt":
            out.append('settle must be "melt" when it is there')
        elif not isinstance(cut, dict) or cut.get("bp") != 0 or cut.get("amt") != 0:
            out.append("a receipt settled after melting takes no melting-loss cut: the melted bar decides the amount")
    return out


def _is_date(s) -> bool:
    try:
        return isinstance(s, str) and bool(re.fullmatch(r"\d{4}-\d{2}-\d{2}", s)) and bool(datetime.strptime(s, "%Y-%m-%d"))
    except ValueError:
        return False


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
    # A hand-made receipt with another value was shown as confirmed in person, and one with a full or odd number as Not
    # valid on the public checker while the owner's view showed it as fine (11 Dec). The number is masked on the phone,
    # so a full one never reaches the server.
    conf = payload.get("conf") if isinstance(payload.get("conf"), dict) else {}
    if isinstance(payload.get("conf"), dict) and conf.get("by") not in CONF_BY:
        out.append('conf.by must be "otp" or "in_person"')
    if isinstance(conf.get("phone"), str) and not MASKED_PHONE.match(conf["phone"]):
        out.append("conf.phone must be the family's number masked to its last two digits, like +91******12, or empty")
    if isinstance(conf.get("lang"), str) and conf["lang"] not in LANGS:
        out.append(f"conf.lang must be one of {', '.join(LANGS)}")
    if payload.get("pay") is not None and not isinstance(payload.get("pay"), dict):
        out.append("pay must be an object")
    return out + _added_fields(payload)


def photo_sha(data_url: str) -> str:
    """The fingerprint the phone signs for a photo (core.js photoPrints): SHA-256 of the image's own bytes."""
    return hashlib.sha256(base64.b64decode(data_url.split(",", 1)[1])).hexdigest()


def photo_ok(kind, data_url) -> bool:
    """A display photo the phone took: a short kind and a plain base64 JPEG, PNG or WebP under 400 KB."""
    return (isinstance(kind, str) and kind.isalnum() and len(kind) <= 12 and isinstance(data_url, str)
            and len(data_url) < 400_000 and bool(PHOTO_RE.match(data_url)))


def half_up(num: int, den: int) -> int:
    """Math.round(num / den) exactly as the phone computes it, for num >= 0 (Python's round() goes to even on .5)."""
    return (2 * num + den) // (2 * den)


# ------------------------------------------------------------------ melts (7 Dec): what the melted bar gave back
# A piece settled after melting is melted alone, in front of the family, and a counter phone signs what the bar weighed
# and tested: a second signed record, numbered and chained on its own ("MT-"), pointing at the receipt it settles.
MELT_ID_RE = re.compile(r"^MT-[A-Z2-9]{8}-\d{6}$")
CODE_RE = re.compile(r"^[A-Z2-9]{4}-[A-Z2-9]{4}$")
MELT_FIELDS = {"v", "kind", "id", "seq", "prev", "kid", "shop", "ts", "staff", "of", "bar", "fine", "rate",
               "value_paise", "payout_paise", "conf", "status", "sim"}


def melt_value(bar_mg: int, bar_bp: int, g24_paise: int) -> int:
    """The bar's gold at the receipt's rate, in whole rupees (as paise), rounded as core.js meltValue rounds it."""
    return half_up(bar_mg * bar_bp * g24_paise, 1_000_000_000) * 100


def melt_problems(payload) -> list[str]:
    """Why a synced melt record is not one a counter phone could have made (empty when it is fine)."""
    if not isinstance(payload, dict):
        return ["the melt record is not a JSON object"]
    out = []
    if len(canonical(payload)) > MAX_PAYLOAD_BYTES:
        out.append(f"the melt record is larger than {MAX_PAYLOAD_BYTES} bytes")

    def whole(v, lo, hi):
        return isinstance(v, int) and not isinstance(v, bool) and lo <= v <= hi

    def part(name):
        return payload.get(name) if isinstance(payload.get(name), dict) else {}

    mid, kid, seq = payload.get("id"), payload.get("kid"), payload.get("seq")
    if payload.get("v") != 1 or payload.get("kind") != "melt":
        out.append('a melt record has v 1 and kind "melt"')
    if not (isinstance(mid, str) and MELT_ID_RE.match(mid) and whole(seq, 1, 10**6) and mid == f"MT-{kid}-{seq:06d}"):
        out.append("the melt id is not MT-<key>-<6-digit number> matching its key and number")
    if not (isinstance(payload.get("prev"), str) and HEX64.match(payload["prev"])):
        out.append("prev must be the SHA-256 of this phone's previous melt record")
    for f in ("shop", "staff"):
        if not (isinstance(payload.get(f), str) and 0 < len(payload[f]) <= MAX_TEXT):
            out.append(f"{f} must be text")
    for where, ts in (("ts", payload.get("ts")), ("conf.at", part("conf").get("at"))):
        try:
            if not (isinstance(ts, str) and TS_RE.match(ts) and parse_ts(ts)):
                raise ValueError
        except ValueError:
            out.append(f"{where} must be the time in India to the second, like 2026-12-04T10:30:00+05:30")
    of = part("of")
    if not (set(of) == {"id", "hash", "code"} and isinstance(of["id"], str) and ID_RE.match(of["id"])
            and isinstance(of["hash"], str) and HEX64.match(of["hash"]) and isinstance(of["code"], str) and CODE_RE.match(of["code"])):
        out.append("of must name the receipt it settles: its id, SHA-256 and code")
    bar = part("bar")
    if not (set(bar) == {"mg", "bp", "src", "grains_mg", "sim"} and whole(bar["mg"], 1, 10_000_000)
            and whole(bar["bp"], 1, 10_000) and bar["src"] in ("ai", "manual") and whole(bar["grains_mg"], 0, 10_000_000)
            and isinstance(bar["sim"], bool)):
        out.append("bar must give the melted bar's weight (mg), purity (bp), how they were taken, grains removed (mg) and sim")
    fine = part("fine")
    if not (set(fine) == {"counted_mg", "got_mg"} and whole(fine["counted_mg"], 0, 10_000_000) and whole(fine["got_mg"], 0, 10_000_000)):
        out.append("fine must give the fine gold counted at the counter and got from the bar, in mg")
    rate = part("rate")
    if not (set(rate) == {"g24_paise"} and whole(rate["g24_paise"], 1, 100_000_000)):
        out.append("rate must give the receipt's 24K rate in paise")
    conf = part("conf")
    if not (set(conf) == {"by", "at", "lang", "heard"} and conf["by"] == "in_person" and isinstance(conf["lang"], str)
            and len(conf["lang"]) <= 8 and isinstance(conf["heard"], bool)):
        out.append("conf must say the family agreed in person, when, in which language and whether it was read aloud")
    if payload.get("status") not in ("confirmed", "disputed"):
        out.append('status must be "confirmed" or "disputed"')
    if not isinstance(payload.get("sim"), bool):
        out.append("sim must be true or false")
    if not (whole(payload.get("value_paise"), 0, 10**12) and payload.get("payout_paise") == payload.get("value_paise")):
        out.append("value_paise must be a whole number and the payout must equal it: no cut is taken after melting")
    extra = set(payload) - MELT_FIELDS
    if extra:
        out.append(f"a melt record holds no {', '.join(sorted(map(str, extra)))}")
    if not out:   # the arithmetic, as the phone does it
        if fine["got_mg"] != half_up(bar["mg"] * bar["bp"], 10_000):
            out.append("fine.got_mg must be the bar's weight times its purity")
        elif payload["value_paise"] != melt_value(bar["mg"], bar["bp"], rate["g24_paise"]):
            out.append("value_paise must be the bar's gold at the receipt's rate, in whole rupees")
    return out
