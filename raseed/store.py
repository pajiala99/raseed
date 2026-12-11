"""Raseed's ledger: SQLite tables and every check the server runs when a phone syncs.

Tables
    shop      one row per shop: name, town, posted deduction policy
    devices   enrolled counter phones: public key (JWK), enrolment and revocation times, last receipt number
    receipts  every synced receipt: the signed payload, its signature, hash, SMS code and the checks' results
    alerts    things the owner should look at: staff over policy, repeated HUIDs, numbering gaps, disputes
    photos    small evidence photos (display crops, hallmark) per receipt
    melts     every melt of old gold: the bar's weight and purity, the fine gold counted into it and got back (7 Dec)
    melted    which melt each piece went into, with the counter that bought it and the fine gold counted in it

Times are ISO-8601 strings in IST (+05:30). Money is paise, weight milligrams, purity basis points.
"""
from __future__ import annotations

import functools
import json
import os
import sqlite3
import threading
from datetime import datetime, timedelta, timezone
from pathlib import Path

from . import receipts as R

IST = timezone(timedelta(hours=5, minutes=30))
ROOT = Path(__file__).resolve().parent.parent
DB_PATH = Path(os.environ.get("RASEED_DB", ROOT / "out" / "raseed.db"))
_lock = threading.RLock()


def _locked(fn):
    """The server's worker threads share one SQLite connection, so every use of it, reads included, holds the lock.
    Unlocked reads beside writes failed under load: 20 phones syncing while 10 readers loaded the dashboard got 129
    errors (sqlite3.InterfaceError, garbled rows) in 170 requests."""
    @functools.wraps(fn)
    def run(*args, **kwargs):
        with _lock:
            return fn(*args, **kwargs)
    return run

SCHEMA = """
create table if not exists shop(id text primary key, name text, town text, policy text);
create table if not exists devices(kid text primary key, shop text, label text, staff text, jwk text,
    enrolled_at text, revoked_at text, last_seq integer default 0, last_hash text, last_sync text);
create table if not exists receipts(id text primary key, kid text, shop text, seq integer, prev text, hash text,
    payload text, sig text, code text unique, ts text, synced_at text, status text, staff text, huid text,
    item text, net_mg integer, cut_bp integer, payout_paise integer, flags text, settle text);
create table if not exists alerts(id integer primary key autoincrement, kind text, shop text, ref text, title text,
    detail text, created_at text, status text default 'open', resolved_at text, note text);
create table if not exists photos(receipt_id text, kind text, data_url text);
create index if not exists receipts_ts on receipts(ts);
create index if not exists receipts_huid on receipts(huid);
create table if not exists melts(id text primary key, shop text, kind text, ts text, bar_mg integer, bar_bp integer,
    src text, counted_mg integer, got_mg integer, n integer, note text, sim integer, of_id text, value_paise integer,
    kid text, seq integer, payload text, sig text, hash text, status text, flags text, created_at text);
create table if not exists melted(receipt_id text primary key, melt_id text, staff text, counted_mg integer);
create index if not exists melted_melt on melted(melt_id);
create index if not exists melts_shop on melts(shop, ts);
"""

DEFAULT_POLICY = {"melting_loss_bp": 200, "owner_approval_above_bp": 200, "staff_alert_margin_bp": 50,
                  "rate_stale_hours": 6, "purity_agree_bp": 50, "melt_tolerance_bp": 50}


def now() -> str:
    return datetime.now(IST).isoformat(timespec="seconds")


def conn() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    c = sqlite3.connect(DB_PATH, check_same_thread=False)
    c.row_factory = sqlite3.Row
    return c


_db = None


def _migrate(c: sqlite3.Connection):
    """Columns added after a database was first made (a deploy starts a fresh one; a laptop's local one doesn't)."""
    have = {r[1] for r in c.execute("pragma table_info(alerts)")}
    for col in ("resolved_at", "note"):   # 4 Dec: a reviewed alert keeps when, and the owner's note
        if col not in have:
            c.execute(f"alter table alerts add column {col} text")
    cols = {r[1] for r in c.execute("pragma table_info(receipts)")}   # none: the table is still to be made, with it
    if cols and "settle" not in cols:   # 7 Dec: settled after melting
        c.execute("alter table receipts add column settle text")
    c.commit()


def db() -> sqlite3.Connection:
    global _db
    if _db is None:
        with _lock:
            if _db is None:
                c = conn()
                c.executescript(SCHEMA)
                _migrate(c)
                _db = c
    return _db


def db_bytes() -> int:
    """The database's size on disk (StorageCap in server.py keeps the demo under a cap)."""
    return DB_PATH.stat().st_size if DB_PATH.exists() else 0


def reset():
    """Drop everything (used before reseeding the demo)."""
    global _db
    with _lock:
        if _db is not None:
            _db.close()
            _db = None
        if DB_PATH.exists():
            DB_PATH.unlink()
        db()


# ------------------------------------------------------------------ shop and policy
def upsert_shop(shop_id: str, name: str, town: str, policy: dict | None = None):
    with _lock:
        db().execute("insert or replace into shop(id, name, town, policy) values(?,?,?,?)",
                     (shop_id, name, town, json.dumps(policy or DEFAULT_POLICY)))
        db().commit()


@_locked
def shop(shop_id: str) -> dict | None:
    r = db().execute("select * from shop where id=?", (shop_id,)).fetchone()
    if not r:
        return None
    return {"id": r["id"], "name": r["name"], "town": r["town"], "policy": {**DEFAULT_POLICY, **json.loads(r["policy"])}}


@_locked
def shops() -> list[dict]:
    return [shop(r["id"]) for r in db().execute("select id from shop order by id")]


# what a posted policy may say: (lowest, highest, name, unit); "bp" values are hundredths of a percent
POLICY_LIMITS = {"melting_loss_bp": (0, 1000, "Melting loss", "bp"),
                 "owner_approval_above_bp": (0, 1000, "Owner approval threshold", "bp"),
                 "staff_alert_margin_bp": (0, 500, "Staff alert margin", "bp"),
                 "rate_stale_hours": (1, 48, "Rate freshness", "hours"),
                 "purity_agree_bp": (0, 200, "Purity agreement", "bp"),
                 "melt_tolerance_bp": (10, 300, "Melt tolerance", "bp")}


def set_policy(shop_id: str, policy: dict) -> dict:
    """Raises ValueError, with a message for the owner, on a value outside POLICY_LIMITS."""
    s = shop(shop_id)
    if not s:
        raise KeyError(shop_id)
    clean = {}
    for k, v in policy.items():
        if k not in DEFAULT_POLICY:
            continue
        lo, hi, name, unit = POLICY_LIMITS[k]
        show = (lambda n: f"{n / 100:g}%") if unit == "bp" else (lambda n: f"{n} hours")
        if isinstance(v, bool) or not isinstance(v, (int, float)) or v != v:
            raise ValueError(f"{name} must be a number")
        if not lo <= v <= hi:
            raise ValueError(f"{name} must be between {show(lo)} and {show(hi)}")
        clean[k] = int(v)
    merged = {**s["policy"], **clean}
    # The owner approves a cut above what the shop posted. A threshold below the posted rate meant every exchange at
    # that rate was signed with no approval asked, then flagged "cut above the posted policy without owner approval".
    if merged["owner_approval_above_bp"] < merged["melting_loss_bp"]:
        raise ValueError(f"Owner approval must start at or above the posted melting loss "
                         f"({merged['melting_loss_bp'] / 100:g}%)")
    with _lock:
        db().execute("update shop set policy=? where id=?", (json.dumps(merged), shop_id))
        db().commit()
    return merged


# ------------------------------------------------------------------ devices and keys
def enrol(shop_id: str, label: str, staff: str, jwk: dict) -> dict:
    """Raises ValueError, with a message, on anything a counter app would never send. Anyone can enrol on the public
    demo, and every counter app and checker downloads each phone's label and key at every sync: a label sent as an
    object gave 500, and a 1 MB label or an unknown shop was stored (4 Dec and before)."""
    for name, text in (("label", label), ("staff name", staff)):
        if (not isinstance(text, str) or not text.strip() or len(text) > R.MAX_TEXT
                or any(ord(c) < 32 or ord(c) == 127 for c in text)):
            raise ValueError(f"the phone's {name} must be one line of text, 1 to {R.MAX_TEXT} characters")
    if not isinstance(shop_id, str) or not shop(shop_id):
        raise ValueError("no such shop")
    if not isinstance(jwk, dict) or not all(isinstance(jwk.get(k), str) for k in ("x", "y")):
        raise ValueError("bad key: send the phone's P-256 public key as a JWK")
    try:
        R.public_key(jwk)   # rejects anything that isn't a valid P-256 point
    except ValueError as e:
        raise ValueError(f"bad key: {e}") from None
    jwk = {k: jwk[k] for k in ("kty", "crv", "x", "y")}   # only the public coordinates are kept and published
    kid = R.key_id(jwk)
    with _lock:
        row = db().execute("select * from devices where kid=?", (kid,)).fetchone()
        if row is None:
            db().execute("insert into devices(kid, shop, label, staff, jwk, enrolled_at) values(?,?,?,?,?,?)",
                         (kid, shop_id, label, staff, json.dumps(jwk), now()))
            db().commit()
    return device(kid)


@_locked
def device(kid: str) -> dict | None:
    r = db().execute("select * from devices where kid=?", (kid,)).fetchone()
    if not r:
        return None
    d = dict(r)
    d["jwk"] = json.loads(d["jwk"])
    return d


@_locked
def devices(shop_id: str | None = None) -> list[dict]:
    q = "select kid from devices" + (" where shop=?" if shop_id else "") + " order by enrolled_at"
    return [device(r["kid"]) for r in db().execute(q, (shop_id,) if shop_id else ())]


def revoke(kid: str) -> dict:
    with _lock:
        db().execute("update devices set revoked_at=? where kid=? and revoked_at is null", (now(), kid))
        db().commit()
    d = device(kid)
    # A phone enrolled from the counter app is labelled "Counter phone (Counter 3)": the staff name once, and the time
    # as the dashboard writes times ("Counter phone (Counter 3) (Counter 3) ... before 2026-12-04T16:37:55+05:30").
    who = d["label"] if d["staff"] in d["label"] else f"{d['label']} ({d['staff']})"
    at = R.parse_ts(d["revoked_at"])
    add_alert("key_revoked", d["shop"], kid, f"Phone key {kid} revoked",
              f"{who} can no longer sign new receipts. Receipts it signed before {at.day} {at:%b %Y, %H:%M} still verify.")
    return d


@_locked
def public_keys() -> list[dict]:
    """The registry the verifier and every counter app cache: who may sign, and since/until when."""
    return [{"kid": d["kid"], "shop": d["shop"], "label": d["label"], "jwk": d["jwk"],
             "enrolled_at": d["enrolled_at"], "revoked_at": d["revoked_at"]} for d in devices()]


# The payment step's cash warnings (core.js payWarnings), as the owner reads them in an alert.
CASH_WARN = {
    "cash_in_2l": "The family paid Rs 2 lakh or more in cash in one day: the shop that takes it faces a penalty of the same amount.",
    "cash_out_10k": "The shop paid above Rs 10,000 in cash to one person in one day: it cannot count that as an expense.",
    "cash_out_2l": "The family took Rs 2 lakh or more in cash in one day: whoever takes it faces a penalty of the same amount.",
}

# ------------------------------------------------------------------ alerts
def add_alert(kind: str, shop_id: str, ref: str, title: str, detail: str):
    with _lock:
        exists = db().execute("select 1 from alerts where kind=? and ref=? and status='open'", (kind, ref)).fetchone()
        if not exists:
            db().execute("insert into alerts(kind, shop, ref, title, detail, created_at) values(?,?,?,?,?,?)",
                         (kind, shop_id, ref, title, detail, now()))
            db().commit()


@_locked
def alerts(shop_id: str | None = None, status: str = "open") -> list[dict]:
    q = "select * from alerts where status=?" + (" and shop=?" if shop_id else "") + " order by id desc"
    return [dict(r) for r in db().execute(q, (status, shop_id) if shop_id else (status,))]


def resolve_alert(alert_id: int, note: str = "") -> bool:
    """Mark an open alert reviewed, keeping when and the owner's note (one line, at most MAX_TEXT characters). False
    when no open alert has that id. The note used to be added to the end of the alert's text, again at every call and
    at any length, and no page showed it (4 Dec and before)."""
    if not isinstance(note, str) or len(note) > R.MAX_TEXT:
        raise ValueError(f"The note can be at most {R.MAX_TEXT} characters")
    with _lock:
        cur = db().execute("update alerts set status='resolved', resolved_at=?, note=? where id=? and status='open'",
                           (now(), " ".join(note.split()), alert_id))
        db().commit()
    return cur.rowcount == 1


@_locked
def reviewed_alerts(shop_id: str, limit: int = 20) -> list[dict]:
    """The alerts the owner marked reviewed, latest first, with the note."""
    q = ("select * from alerts where status='resolved' and shop=? "
         "order by coalesce(resolved_at, created_at) desc, id desc limit ?")
    return [dict(r) for r in db().execute(q, (shop_id, limit))]


# ------------------------------------------------------------------ sync: the checks
def ingest(payload: dict, sig: str, photos: dict | None = None, synced_at: str | None = None) -> dict:
    """Check one signed receipt from a phone and store it. Returns {ok, id, code, flags, errors}."""
    errors, flags = [], []
    bad = R.problems(payload)
    if bad:
        return {"ok": False, "id": payload.get("id") if isinstance(payload, dict) else None, "errors": bad}
    kid = payload.get("kid")
    dev = device(kid) if kid else None
    if not dev:
        return {"ok": False, "id": payload.get("id"), "errors": ["unknown key: this phone is not enrolled"]}
    ts = payload.get("ts", "")
    if dev["revoked_at"] and R.parse_ts(ts) >= R.parse_ts(dev["revoked_at"]):
        return {"ok": False, "id": payload.get("id"), "errors": [f"key {kid} was revoked at {dev['revoked_at']}; "
                                                                  "receipts signed after that are refused"]}
    if not R.verify(payload, sig, dev["jwk"]):
        return {"ok": False, "id": payload.get("id"), "errors": ["signature does not match: the receipt was changed or "
                                                                  "signed by another key"]}
    # A receipt dated a year ahead sat at the top of the owner's lists for good (4 Dec and before). The seed's own
    # receipts are checked against the time they synced, which it gives.
    clock = R.parse_ts(synced_at) if synced_at else datetime.now(IST)
    if R.parse_ts(ts) > clock + timedelta(days=1):
        return {"ok": False, "id": payload.get("id"), "errors": ["the receipt's time is more than a day ahead of the "
                                                                  "server's clock: check the phone's date and time"]}
    h = R.digest(payload)
    with _lock:
        known = db().execute("select sig, code from receipts where id=?", (payload["id"],)).fetchone()
        if known and known["sig"] == sig:   # the same receipt again: a retry, or a re-enrolled phone re-sending
            return {"ok": True, "id": payload["id"], "code": known["code"], "flags": ["already synced"]}
        if known:
            # Another receipt with a number already kept (the same figures signed twice have another signature and
            # code). It was answered "ok, already synced" with its own code, so a phone that signed twice showed the
            # family a code the server never kept (4 Dec and before).
            add_alert("chain_break", dev["shop"], payload["id"], f"Two receipts numbered {payload['id']}",
                      f"{dev['label']} sent a second receipt with a number already kept (code {known['code']}); the "
                      f"second (code {R.receipt_code(payload, sig)}) was refused. Check which code the family was given.")
            return {"ok": False, "id": payload["id"], "errors": [f"another receipt numbered {payload['id']} is already "
                                                                  f"on the server (code {known['code']}): this one was not kept"]}
        seq, last_seq = int(payload.get("seq", 0)), int(dev["last_seq"] or 0)
        if seq > last_seq + 1:
            gap = f"receipt {last_seq + 1}" if seq - 1 == last_seq + 1 else f"receipts {last_seq + 1}-{seq - 1}"
            flags.append(f"numbering gap: {gap} from {kid} {'has' if gap.startswith('receipt ') else 'have'} not arrived")
            add_alert("numbering_gap", dev["shop"], f"{kid}:{last_seq + 1}-{seq - 1}",
                      f"{dev['staff'] or dev['label']}'s phone: {gap} never arrived",
                      "Receipts are numbered per phone. A gap means receipts were made but not synced, or deleted. "
                      "Ask the counter to sync; if they never arrive, review that day's exchanges.")
        prev_row = db().execute("select hash from receipts where kid=? and seq=?", (kid, seq - 1)).fetchone()
        if prev_row and payload.get("prev") != prev_row["hash"]:
            flags.append("chain break: this receipt does not follow the previous one from this phone")
            add_alert("chain_break", dev["shop"], payload["id"], f"Chain break at {payload['id']}",
                      "The receipt's link to the previous one doesn't match. Someone may have made two different "
                      "receipts with the same number.")
        item = payload.get("item") or {}
        huid = (item.get("huid") or "").upper()
        net_mg = int((payload.get("w") or {}).get("net_mg", 0))
        cut_bp = sum(int(c.get("bp", 0)) for c in payload.get("cuts", []) if c.get("k") == "melting_loss")
        if huid:
            for other in db().execute("select id, shop, item, net_mg, staff, ts from receipts where huid=?", (huid,)):
                same_piece = other["item"] == item.get("desc") and abs(other["net_mg"] - net_mg) <= max(200, net_mg * 0.03)
                if not same_piece:
                    flags.append(f"repeated HUID {huid}: also on {other['id']} ({other['item']}, "
                                 f"{R.grams(other['net_mg'])} g)")
                    # the pieces and counters, not two receipt ids and the other shop's id (11 Dec)
                    seen = datetime.fromisoformat(other["ts"])
                    where = (f"from {other['staff'] or 'a counter'}, {seen.day} {seen:%b}" if other["shop"] == dev["shop"]
                             else "at another Raseed shop")
                    add_alert("repeated_huid", dev["shop"], huid, f"HUID {huid} seen on two different pieces",
                              f"Two different pieces carry it: {item.get('desc') or 'a piece'} ({R.grams(net_mg)} g) "
                              f"from {dev['staff'] or dev['label']}, and {other['item']} ({R.grams(other['net_mg'])} g) "
                              f"{where}. Resale or repair can explain it; check the piece before accepting. Official "
                              "HUID checks: BIS CARE.")
        status = payload.get("status", "confirmed")
        if status == "disputed":
            flags.append("family disagreed: hold the piece for a re-test before melting")
            add_alert("dispute", dev["shop"], payload["id"],
                      f"Family asked for a re-test: {item.get('desc') or 'a piece'} from {dev['staff'] or dev['label']}",
                      "The family disagreed with a reading. Keep the piece unmelted and take it to a BIS-recognised "
                      "Assaying & Hallmarking Centre with the receipt.")
        if (payload.get("p") or {}).get("check") == "expert":   # spot readings that disagree (7 Dec)
            p = payload["p"]
            two = "touchstone estimates" if p.get("src") == "touchstone" else "meter readings"   # as taken (7 Dec)
            flags.append("purity readings disagree: expert check before melting")
            add_alert("expert_check", dev["shop"], payload["id"],
                      f"Expert check before melting: {item.get('desc') or 'a piece'} from {dev['staff'] or dev['label']}",
                      f"Two {two} at different spots disagree ({p.get('meter_bp', 0) / 100:.2f}% and "
                      f"{p.get('spot2_bp', 0) / 100:.2f}%{', hallmark ' + item.get('hallmark') if item.get('hallmark') else ', no hallmark'}). "
                      "Plating or mixed metal can do this. Keep the piece unmelted until an expert has checked it.")
        warn = [c for c in str((payload.get("pay") or {}).get("warn") or "").split(",") if c]   # the payment step (7 Dec)
        cash = [CASH_WARN[c] for c in warn if c in CASH_WARN]
        if cash and status == "confirmed":
            flags.append("cash over a tax limit: " + " ".join(cash))
            add_alert("cash_limit", dev["shop"], payload["id"],
                      f"Cash over a tax limit: {item.get('desc') or 'a piece'} from {dev['staff'] or dev['label']}",
                      " ".join(cash) + " The counter saw this warning before signing. A record, not tax advice.")
        if "pan" in warn:
            flags.append("above Rs 2 lakh with no PAN or Form No. 97 noted")
        lm = payload.get("lm")   # the scale's Legal Metrology verification, as the shop declared it (7 Dec)
        if lm and lm["until"] < ts[:10]:
            flags.append(f"the scale's Legal Metrology verification had lapsed (valid to {lm['until']}, as declared)")
            add_alert("scale_lapsed", dev["shop"], f"{kid}:{lm['until']}", f"Scale verification lapsed on {dev['label']}",
                      f"{payload['id']} was weighed on a scale whose Legal Metrology verification ran to {lm['until']} "
                      f"(certificate {lm['cert']}, as the shop declared it). Get the scale re-verified by the state Legal "
                      "Metrology department, then note the new certificate on the phone.")
        policy = (shop(dev["shop"]) or {}).get("policy", DEFAULT_POLICY)
        for c in payload.get("cuts", []):
            if c.get("k") == "melting_loss" and int(c.get("bp", 0)) > policy["owner_approval_above_bp"] and not c.get("approved"):
                flags.append("cut above the posted policy without owner approval")
        code = R.receipt_code(payload, sig)
        db().execute(
            "insert into receipts(id, kid, shop, seq, prev, hash, payload, sig, code, ts, synced_at, status, staff, huid,"
            " item, net_mg, cut_bp, payout_paise, flags, settle) values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (payload["id"], kid, dev["shop"], seq, payload.get("prev"), h, json.dumps(payload), sig, code, ts,
             synced_at or now(), status, payload.get("staff", ""), huid, item.get("desc", ""), net_mg, cut_bp,
             int(payload.get("payout_paise", 0)), json.dumps(flags), payload.get("settle")))
        if seq > last_seq:
            db().execute("update devices set last_seq=?, last_hash=?, last_sync=? where kid=?", (seq, h, now(), kid))
        prints = payload.get("ph") or {}   # photo fingerprints signed with the receipt (since 7 Dec)
        for kind, data_url in (photos or {}).items() if isinstance(photos, dict) else ():
            if R.photo_ok(kind, data_url):
                if kind in prints and R.photo_sha(data_url) != prints[kind]:
                    flags.append(f"{kind} photo does not match its signed fingerprint: not kept")
                    add_alert("photo_mismatch", dev["shop"], payload["id"], f"Photo changed on {payload['id']}",
                              f"The {kind} photo sent with this receipt is not the one the phone signed. It was not "
                              "kept. Ask the counter which phone sent it and check the exchange.")
                    continue
                db().execute("insert into photos(receipt_id, kind, data_url) values(?,?,?)", (payload["id"], kind, data_url))
        sent = {k for k, v in (photos or {}).items() if R.photo_ok(k, v)} if isinstance(photos, dict) else set()
        photo_flags = [f for f in flags if " photo " in f]
        flags += [f"{kind} photo not received" for kind in sorted(prints) if kind not in sent]
        if photo_flags or any(kind not in sent for kind in prints):   # found after the row was written
            db().execute("update receipts set flags=? where id=?", (json.dumps(flags), payload["id"]))
        db().commit()
    staff_check(dev["shop"], payload.get("staff", ""))
    return {"ok": True, "id": payload["id"], "code": code, "flags": flags, "errors": errors}


@_locked
def staff_check(shop_id: str, staff: str, days: int = 7):
    """Rule-based staff alert: a staff member's average melting-loss cut this week above the posted policy. A piece
    settled after melting takes no cut (the bar decides its amount), so it is left out of the average."""
    if not staff:
        return
    policy = (shop(shop_id) or {}).get("policy", DEFAULT_POLICY)
    since = (datetime.now(IST) - timedelta(days=days)).isoformat(timespec="seconds")
    rows = db().execute("select cut_bp from receipts where shop=? and staff=? and ts>=? and coalesce(settle, '')=''",
                        (shop_id, staff, since)).fetchall()
    if len(rows) >= 3:
        avg = sum(r["cut_bp"] for r in rows) / len(rows)
        if avg > policy["melting_loss_bp"] + policy["staff_alert_margin_bp"]:
            add_alert("staff_over_policy", shop_id, f"{staff}:{datetime.now(IST):%G-W%V}",
                      f"{staff}: melting loss averaged {avg / 100:.1f}% this week",
                      f"Posted policy is {policy['melting_loss_bp'] / 100:.1f}%. {len(rows)} exchanges in the last "
                      f"{days} days. Review them with the staff member.")


# ------------------------------------------------------------------ reading
@_locked
def last_ts(kids: list[str]) -> str | None:
    """The newest receipt time from any of these phones."""
    if not kids:
        return None
    return db().execute(f"select max(ts) from receipts where kid in ({','.join('?' * len(kids))})", kids).fetchone()[0]


def _row(r) -> dict:
    d = dict(r)
    d["payload"] = json.loads(d["payload"])
    d["flags"] = json.loads(d["flags"] or "[]")
    return d


@_locked
def receipts(shop_id: str | None = None, limit: int = 200) -> list[dict]:
    q = "select * from receipts" + (" where shop=?" if shop_id else "") + " order by ts desc limit ?"
    return [_row(r) for r in db().execute(q, (shop_id, limit) if shop_id else (limit,))]


@_locked
def receipts_signed_by(kids: list[str], limit: int = 50) -> list[dict]:
    """The newest receipts these phones signed, newest first."""
    if not kids:
        return []
    q = f"select * from receipts where kid in ({','.join('?' * len(kids))}) order by ts desc limit ?"
    return [_row(r) for r in db().execute(q, (*kids, limit))]


@_locked
def receipt(ref: str) -> dict | None:
    """By receipt id, or by its 8-character code typed any way a family might: "fyb6 9fcr", "FYB69FCR", "FYB6-9FCR"."""
    ref = ref.strip().upper()
    compact = "".join(ch for ch in ref if ch.isalnum())
    code = f"{compact[:4]}-{compact[4:]}" if len(compact) == 8 else ref
    r = db().execute("select * from receipts where upper(id)=? or code=?", (ref, code)).fetchone()
    if not r:
        return None
    d = _row(r)
    d["photos"] = {p["kind"]: p["data_url"] for p in db().execute("select kind, data_url from photos where receipt_id=?", (d["id"],))}
    return d


@_locked
def huid_register(shop_id: str) -> list[dict]:
    out = []
    for r in db().execute("select id, ts, huid, item, net_mg, status, staff, payload from receipts where shop=? and huid != '' "
                          "order by ts desc", (shop_id,)):
        p = json.loads(r["payload"])
        out.append({"huid": r["huid"], "item": r["item"], "hallmark": (p.get("item") or {}).get("hallmark", ""),
                    "net_mg": r["net_mg"], "direction": "in" if p.get("kind", "exchange") == "exchange" else "out",
                    "receipt": r["id"], "ts": r["ts"], "status": "hold: re-test" if r["status"] == "disputed" else "exchanged in",
                    "staff": r["staff"] or ""})
    return out


@_locked
def summary(shop_id: str) -> dict:
    today = datetime.now(IST).date().isoformat()
    since7 = (datetime.now(IST) - timedelta(days=7)).isoformat(timespec="seconds")
    rows = [dict(r) for r in db().execute("select * from receipts where shop=? and ts>=?", (shop_id, since7))]
    todays = [r for r in rows if r["ts"][:10] == today]
    policy = (shop(shop_id) or {}).get("policy", DEFAULT_POLICY)
    otp = sum(1 for r in rows if json.loads(r["payload"]).get("conf", {}).get("by") == "otp")
    cuts = [r for r in rows if not r.get("settle")]   # a piece settled after melting takes no cut: not in the averages
    avg_cut = (sum(r["cut_bp"] for r in cuts) / len(cuts)) if cuts else 0
    paid = {m["of_id"]: m["value_paise"] for m in db().execute(   # what a settled piece was finally paid, from its melt
        "select of_id, value_paise from melts where shop=? and kind='piece'", (shop_id,))}
    for r in rows:
        if r.get("settle") and r["id"] in paid:
            r["payout_paise"] = paid[r["id"]]
    by_day = {}
    for r in rows:
        by_day.setdefault(r["ts"][:10], {"n": 0, "payout_paise": 0})
        by_day[r["ts"][:10]]["n"] += 1
        by_day[r["ts"][:10]]["payout_paise"] += r["payout_paise"]
    by_staff = {}
    for r in rows:
        s = by_staff.setdefault(r["staff"] or "unknown", {"n": 0, "cut_sum": 0, "cut_n": 0})
        s["n"] += 1
        if not r.get("settle"):
            s["cut_sum"] += r["cut_bp"]
            s["cut_n"] += 1
    return {
        "today": {"n": len(todays), "payout_paise": sum(r["payout_paise"] for r in todays)},
        "week": {"n": len(rows), "avg_cut_bp": round(avg_cut), "policy_bp": policy["melting_loss_bp"],
                 "otp_share": round(otp / len(rows), 3) if rows else 0,
                 "disputes": sum(1 for r in rows if r["status"] == "disputed"),
                 "flagged": sum(1 for r in rows if json.loads(r["flags"] or "[]"))},
        "by_day": [{"day": k, **v} for k, v in sorted(by_day.items())],
        "by_staff": [{"staff": k, "n": v["n"], "avg_cut_bp": round(v["cut_sum"] / v["cut_n"]) if v["cut_n"] else 0}
                     for k, v in sorted(by_staff.items())],
        "open_alerts": len(alerts(shop_id)),
    }


# ------------------------------------------------------------------ Melt match (7 Dec): what the melts gave back
# Old gold bought at the counter is melted, and the bar shows the fine gold that was really there. Every melt is kept
# with the pieces that went into it, so the fine gold counted at the counters can be matched with the fine gold the
# bars gave back, and a shortfall traced to the counters whose pieces were in the pot. A purity read high, a piece
# swapped or gold skimmed before the melt all come out the same way: less fine gold than was paid for.
BAR_SRC = {"xrf": "XRF reading of the bar", "fire": "fire assay", "refiner": "refiner's certificate"}
MELT_WINDOW_DAYS = 30     # the melts the counters are judged on
MELT_SIGMA_FLOOR_BP = 10  # no two bars test exactly alike: the spread is never taken as tighter than 0.1%
MELT_SURE_BP = 500        # a bar more than 5% off what was counted is recorded only when the owner confirms it
MELT_SURE = 0.95          # how sure the band is before a counter is named or the meter blamed. 0.99 kept honest
                          # counters no safer on simulated shops and caught a short one several melts later
                          # (model/melt_sim.py --sure 0.99)
MELT_SANITY_BP = 2500     # 25% off is a typing slip (18K typed for 22K), not a finding: never recorded


def fine_mg(payload: dict) -> int:
    """The fine gold the counter counted in a piece: its net weight times the purity it was paid on, in mg."""
    net = int((payload.get("w") or {}).get("net_mg") or 0)
    return R.half_up(net * int((payload.get("p") or {}).get("used_bp") or 0), 10_000)


def held(payload: dict, status: str) -> str:
    """Why a piece stays out of the shop's melting pot, or "" when it may go in."""
    if status == "disputed":
        return "re-test asked"
    if (payload.get("p") or {}).get("check") == "expert":
        return "expert check"
    if payload.get("settle") == "melt":
        return "melts alone"
    return ""


@_locked
def unmelted(shop_id: str, until: str | None = None) -> list[dict]:
    """The pieces a shop bought and has not melted yet, oldest first: fine gold counted, and why each is held."""
    q = ("select r.id, r.ts, r.staff, r.status, r.net_mg, r.cut_bp, r.payload from receipts r "
         "left join melted m on m.receipt_id = r.id where r.shop=? and m.receipt_id is null"
         + (" and r.ts<=?" if until else "") + " order by r.ts, r.id")
    out = []
    for r in db().execute(q, (shop_id, until) if until else (shop_id,)):
        p = json.loads(r["payload"])
        if p.get("kind", "exchange") != "exchange":
            continue
        out.append({"id": r["id"], "ts": r["ts"], "staff": r["staff"] or "unknown", "net_mg": r["net_mg"],
                    "fine_mg": fine_mg(p), "cut_bp": r["cut_bp"], "held": held(p, r["status"]),
                    "item": (p.get("item") or {}).get("desc") or "a piece"})
    return out


def _whole(v, lo: int, hi: int) -> bool:
    return isinstance(v, int) and not isinstance(v, bool) and lo <= v <= hi


def record_batch(shop_id: str, bar_mg, bar_bp, src: str = "xrf", note: str = "", ts: str | None = None,
                 staff: str | None = None, sim: bool = False, check: bool = True, sure: bool = False) -> dict:
    """The owner records a melt of the pot: every unmelted piece bought up to `ts` that is not held (only `staff`'s,
    when given: melting one counter's pieces apart settles a doubt about that counter), and the bar it gave: weight
    (mg), purity (bp) and how the purity was found. Raises KeyError for no such shop, and ValueError with a message
    for the owner. A bar more than MELT_SURE_BP off what was counted is refused unless `sure`: one typed digit would
    otherwise sit in the counters' figures for a month (the owner can also undo a melt, undo_batch)."""
    if not shop(shop_id):
        raise KeyError(shop_id)
    if not _whole(bar_mg, 1, 100_000_000):
        raise ValueError("The bar's weight must be between 0.001 g and 100 kg")
    if not _whole(bar_bp, 1, 10_000):
        raise ValueError("The bar's purity must be between 0.01% and 100%")
    if src not in BAR_SRC:
        raise ValueError("Say how the bar's purity was found: " + ", ".join(BAR_SRC.values()))
    if not isinstance(note, str) or len(note) > R.MAX_TEXT:
        raise ValueError(f"The note can be at most {R.MAX_TEXT} characters")
    if staff is not None and (not isinstance(staff, str) or len(staff) > R.MAX_TEXT):
        raise ValueError("Name the counter whose pieces were melted, or none for all")
    ts = ts or now()
    if not (isinstance(ts, str) and R.TS_RE.match(ts)):
        raise ValueError("The melt's time must be like 2026-12-07T20:30:00+05:30")
    with _lock:
        pot = [p for p in unmelted(shop_id, until=ts) if not p["held"] and (staff is None or p["staff"] == staff)]
        if not pot:
            raise ValueError("No unmelted pieces to melt" + (f" from {staff}" if staff else ""))
        net = sum(p["net_mg"] for p in pot)
        if bar_mg > net:
            raise ValueError(f"The bar can't weigh more than {'the piece' if len(pot) == 1 else f'the {len(pot)} pieces'} that went in ({R.grams(net)} g): "
                             "check the weight")
        counted, got = sum(p["fine_mg"] for p in pot), R.half_up(bar_mg * bar_bp, 10_000)
        off = abs(counted - got) * 10_000
        if off > MELT_SANITY_BP * counted:
            raise ValueError(f"The bar's fine gold ({R.grams(got)} g) is more than {MELT_SANITY_BP // 100}% off the "
                             f"{R.grams(counted)} g counted at the counter: check the weight and purity typed")
        if off > MELT_SURE_BP * counted and not sure:
            raise ValueError(f"The bar's fine gold ({R.grams(got)} g) is {off / counted / 100:.1f}% "
                             f"{'short of' if got < counted else 'over'} the {R.grams(counted)} g counted at the counter. "
                             "Check the weight and purity typed; if they are right, record it anyway.")
        # numbered after the day's highest: counting the day's melts gave a number still in use once one was undone
        day = ts[:10].replace("-", "")
        last = db().execute("select max(cast(substr(id, 13) as integer)) from melts where kind='batch' and id like ?",
                            (f"MB-{day}-%",)).fetchone()[0]
        mid = f"MB-{day}-{(last or 0) + 1}"
        db().execute("insert into melts(id, shop, kind, ts, bar_mg, bar_bp, src, counted_mg, got_mg, n, note, sim, "
                     "status, flags, created_at) values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                     (mid, shop_id, "batch", ts, bar_mg, bar_bp, src, counted, got, len(pot), " ".join(note.split()),
                      int(bool(sim)), "confirmed", "[]", now()))
        db().executemany("insert into melted(receipt_id, melt_id, staff, counted_mg) values(?,?,?,?)",
                         [(p["id"], mid, p["staff"], p["fine_mg"]) for p in pot])
        db().commit()
    if check:   # the seed records a week of melts, then checks once
        melt_check(shop_id)
    return melt(mid)


def undo_batch(mid: str) -> bool:
    """Take back a melt the owner recorded (a typing slip): its pieces go back to the pot. A piece's own melt is a
    signed record the family agreed to, so it is never undone here. False when there is no such batch melt."""
    with _lock:
        r = db().execute("select shop from melts where id=? and kind='batch'", (mid,)).fetchone()
        if not r:
            return False
        db().execute("delete from melted where melt_id=?", (mid,))
        db().execute("delete from melts where id=?", (mid,))
        db().commit()
    return True


def ingest_melt(payload: dict, sig: str, synced_at: str | None = None) -> dict:
    """Check one signed melt record from a counter phone (a piece settled after melting, melted alone) and store it.
    Returns {ok, id, flags, errors}."""
    bad = R.melt_problems(payload)
    mid = payload.get("id") if isinstance(payload, dict) else None
    if bad:
        return {"ok": False, "id": mid, "errors": bad}
    dev = device(payload["kid"])
    if not dev:
        return {"ok": False, "id": mid, "errors": ["unknown key: this phone is not enrolled"]}
    if dev["revoked_at"] and R.parse_ts(payload["ts"]) >= R.parse_ts(dev["revoked_at"]):
        return {"ok": False, "id": mid, "errors": [f"key {dev['kid']} was revoked at {dev['revoked_at']}; "
                                                    "melt records signed after that are refused"]}
    if not R.verify(payload, sig, dev["jwk"]):
        return {"ok": False, "id": mid, "errors": ["signature does not match: the melt record was changed or signed "
                                                    "by another key"]}
    clock = R.parse_ts(synced_at) if synced_at else datetime.now(IST)
    if R.parse_ts(payload["ts"]) > clock + timedelta(days=1):
        return {"ok": False, "id": mid, "errors": ["the melt's time is more than a day ahead of the server's clock: "
                                                    "check the phone's date and time"]}
    of, flags = payload["of"], []
    with _lock:
        known = db().execute("select sig from melts where id=?", (mid,)).fetchone()
        if known:
            if known["sig"] == sig:
                return {"ok": True, "id": mid, "flags": ["already synced"], "errors": []}
            return {"ok": False, "id": mid, "errors": [f"another melt record numbered {mid} is already on the server: "
                                                        "this one was not kept"]}
        r = db().execute("select * from receipts where id=?", (of["id"],)).fetchone()
        if not r:
            return {"ok": False, "id": mid, "errors": [f"receipt {of['id']} has not reached the server: sync it first"]}
        rp = json.loads(r["payload"])
        errors = []
        if r["shop"] != dev["shop"]:
            errors.append("the receipt is another shop's")
        if rp.get("settle") != "melt":
            errors.append("that receipt was not settled after melting: its amount was final at the counter")
        if of["hash"] != r["hash"] or of["code"] != r["code"]:
            errors.append("the melt record does not name that receipt's own SHA-256 and code")
        if payload["fine"]["counted_mg"] != fine_mg(rp):
            errors.append("fine.counted_mg is not the fine gold the receipt counted")
        if payload["rate"]["g24_paise"] != (rp.get("rate") or {}).get("g24_paise"):
            errors.append("the melt must use the receipt's own rate, the one the family agreed to")
        if R.parse_ts(payload["ts"]) < R.parse_ts(r["ts"]):
            errors.append("the melt cannot be earlier than the receipt")
        done = db().execute("select melt_id from melted where receipt_id=?", (of["id"],)).fetchone()
        if done:
            errors.append(f"{of['id']} was already melted ({done['melt_id']})")
        if errors:
            return {"ok": False, "id": mid, "errors": errors}
        h = R.digest(payload)
        prev = db().execute("select hash from melts where kid=? and seq=?", (dev["kid"], payload["seq"] - 1)).fetchone()
        if prev and payload["prev"] != prev["hash"]:
            flags.append("chain break: this melt record does not follow the previous one from this phone")
            add_alert("chain_break", dev["shop"], mid, f"Chain break at {mid}",
                      "The melt record's link to the previous one from this phone doesn't match.")
        bar = payload["bar"]
        if bar["mg"] > r["net_mg"]:
            flags.append("the bar weighs more than the piece did at the counter")
        if payload["status"] == "disputed":
            flags.append("family disagreed with the bar's reading: re-test the bar")
            add_alert("dispute", dev["shop"], mid, f"Re-test asked on the bar of {of['id']}",
                      "The family disagreed with the melted bar's reading. Keep the bar and have it tested at a "
                      "BIS-recognised Assaying & Hallmarking Centre with the receipt.")
        db().execute("insert into melts(id, shop, kind, ts, bar_mg, bar_bp, src, counted_mg, got_mg, n, note, sim, of_id, "
                     "value_paise, kid, seq, payload, sig, hash, status, flags, created_at) "
                     "values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                     (mid, dev["shop"], "piece", payload["ts"], bar["mg"], bar["bp"], bar["src"],
                      payload["fine"]["counted_mg"], payload["fine"]["got_mg"], 1, "", int(bool(bar["sim"])), of["id"],
                      payload["value_paise"], dev["kid"], payload["seq"], json.dumps(payload), sig, h, payload["status"],
                      json.dumps(flags), synced_at or now()))
        db().execute("insert into melted(receipt_id, melt_id, staff, counted_mg) values(?,?,?,?)",
                     (of["id"], mid, r["staff"] or "unknown", payload["fine"]["counted_mg"]))
        db().commit()
    melt_check(dev["shop"])
    return {"ok": True, "id": mid, "flags": flags, "errors": []}


def _melt_row(r) -> dict:
    d = dict(r)
    d["payload"] = json.loads(d["payload"]) if d.get("payload") else None
    d["flags"] = json.loads(d["flags"] or "[]")
    d["sim"] = bool(d["sim"])
    d["short_bp"] = round((d["counted_mg"] - d["got_mg"]) * 10_000 / d["counted_mg"]) if d["counted_mg"] else 0
    d["by_staff"] = [{"staff": s["staff"], "n": s["n"], "counted_mg": s["c"]} for s in db().execute(
        "select staff, count(*) n, sum(counted_mg) c from melted where melt_id=? group by staff order by staff", (d["id"],))]
    return d


@_locked
def melt(mid: str) -> dict | None:
    r = db().execute("select * from melts where id=?", (mid,)).fetchone()
    return _melt_row(r) if r else None


@_locked
def melts(shop_id: str, since: str | None = None, limit: int = 500) -> list[dict]:
    """A shop's melts, latest first."""
    q = "select * from melts where shop=?" + (" and ts>=?" if since else "") + " order by ts desc, id desc limit ?"
    return [_melt_row(r) for r in db().execute(q, (shop_id, since, limit) if since else (shop_id, limit))]


@_locked
def melted_in(receipt_id: str) -> dict | None:
    """The melt a piece went into, batch or its own, if it has been melted."""
    r = db().execute("select melt_id from melted where receipt_id=?", (receipt_id,)).fetchone()
    return melt(r["melt_id"]) if r else None


@_locked
def piece_melt(receipt_id: str) -> dict | None:
    """The signed melt record that settled this receipt, if it was settled after melting and has been melted."""
    r = db().execute("select * from melts where of_id=? and kind='piece'", (receipt_id,)).fetchone()
    return _melt_row(r) if r else None


def _inverse(a: list[list[float]]) -> list[list[float]] | None:
    """Gauss-Jordan with partial pivoting; None when the matrix is singular (two counters never apart in any melt)."""
    n = len(a)
    m = [row[:] + [1.0 if i == j else 0.0 for j in range(n)] for i, row in enumerate(a)]
    for c in range(n):
        piv = max(range(c, n), key=lambda i: abs(m[i][c]))
        if abs(m[piv][c]) < 1e-9:
            return None
        m[c], m[piv] = m[piv], m[c]
        d = m[c][c]
        m[c] = [x / d for x in m[c]]
        for i in range(n):
            if i != c and m[i][c]:
                f = m[i][c]
                m[i] = [x - f * y for x, y in zip(m[i], m[c])]
    return [row[n:] for row in m]


# Student's t, two-sided, by degrees of freedom (melts less counters) 1 to 30: while the melts are few the spread is
# itself a guess, so the band is wider. Past 30, z + (z^3 + z) / 4df is within 0.01 of the exact value.
_T = {0.95: (12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.160, 2.145, 2.131,
             2.120, 2.110, 2.101, 2.093, 2.086, 2.080, 2.074, 2.069, 2.064, 2.060, 2.056, 2.052, 2.048, 2.045, 2.042),
      0.99: (63.657, 9.925, 5.841, 4.604, 4.032, 3.707, 3.499, 3.355, 3.250, 3.169, 3.106, 3.055, 3.012, 2.977, 2.947,
             2.921, 2.898, 2.878, 2.861, 2.845, 2.831, 2.819, 2.807, 2.797, 2.787, 2.779, 2.771, 2.763, 2.756, 2.750)}
_Z = {0.95: 1.960, 0.99: 2.576}


def t_band(df: int, sure: float = MELT_SURE) -> float:
    """How many standard errors either side the band reaches, with df degrees of freedom."""
    if df <= 30:
        return _T[sure][df - 1]
    z = _Z[sure]
    return z + (z ** 3 + z) / (4 * df)


def attribute(batches: list[dict], tol_bp: int, sure: float = MELT_SURE) -> dict:
    """Which counters' pieces the melts come up short on.

    Each melt b gives its shortfall r_b = (counted - got) / counted, in bp, and each counter c's share s_bc of the fine
    gold counted into it. Least squares fits r_b = sum_c s_bc * beta_c, so beta_c is how far short counter c's pieces
    come up, on average, whoever else's pieces shared the pot. The spread left over (never taken below
    MELT_SIGMA_FLOOR_BP) gives every figure a band, `sure` (95%) by Student's t, wider while the melts are few.

    While some counter's pieces come out inside the tolerance the meter reads right, and a counter is named "short"
    when its own band clears the shop's tolerance, or "over" when it clears it on the other side (pieces read below
    their true purity: the families were underpaid). When every counter is off beyond the tolerance the same way and
    their pooled band clears it, the likelier cause is what they all share, the meter or the melting. Then a counter is
    named only when its pieces are also off by more than the tolerance beyond the other counters' (that gap's own band
    clearing it), the clearest first; if the counters left are still all off alike, that is the "meter" answer and
    they read "shop". The rest read "within" (the band inside the tolerance) or "unclear". A one-counter shop can only
    get the meter answer: with nobody to compare against, the counter and the meter look the same. Pure Python on
    purpose: the server installs no numpy."""
    rows = [b for b in batches if b["counted_mg"] > 0]
    staff = sorted({s for b in rows for s in b["by_staff"]})
    n, k = len(rows), len(staff)
    out = {"melts": n, "counters": k, "need": k + 2, "enough": False, "sigma_bp": None, "sure": sure, "meter": None,
           "shop_bp": None, "shop_band_bp": None, "staff": []}
    if not k:
        return out
    S = [[b["by_staff"].get(s, 0) / b["counted_mg"] for s in staff] for b in rows]
    r = [(b["counted_mg"] - b["got_mg"]) * 10_000 / b["counted_mg"] for b in rows]
    a = [[sum(S[i][p] * S[i][q] for i in range(n)) for q in range(k)] for p in range(k)]
    inv = _inverse(a) if n >= k + 2 else None
    pieces = {s: sum(b["pieces"].get(s, 0) for b in rows) for s in staff}
    counted = {s: sum(b["by_staff"].get(s, 0) for b in rows) for s in staff}
    in_melts = {s: sum(1 for b in rows if b["by_staff"].get(s)) for s in staff}
    if inv is None:
        out["staff"] = [{"staff": s, "beta_bp": None, "se_bp": None, "band_bp": None, "apart_bp": None,
                         "verdict": "wait", "melts": in_melts[s], "pieces": pieces[s], "counted_mg": counted[s]}
                        for s in staff]
        return out
    y = [sum(S[i][p] * r[i] for i in range(n)) for p in range(k)]
    beta = [sum(inv[p][q] * y[q] for q in range(k)) for p in range(k)]
    rss = sum((r[i] - sum(S[i][p] * beta[p] for p in range(k))) ** 2 for i in range(n))
    sigma = max((rss / (n - k)) ** 0.5, MELT_SIGMA_FLOOR_BP)
    t = t_band(n - k, sure)
    w = [counted[s] for s in staff]

    def est(coef):   # a weighted sum of the betas, and its band's half-width
        var = sum(coef[p] * inv[p][q] * coef[q] for p in range(k) for q in range(k))
        return sum(c * b for c, b in zip(coef, beta)), t * sigma * max(var, 0) ** 0.5

    def pooled(group):   # the counters in group together, weighted by the fine gold each counted
        tot = sum(w[q] for q in group)
        return [w[q] / tot if q in group else 0.0 for q in range(k)]

    unit = lambda p: [1.0 if q == p else 0.0 for q in range(k)]
    own = [est(unit(p)) for p in range(k)]
    way = [("short" if b - h > tol_bp else "over" if b + h < -tol_bp else None) for b, h in own]

    def gap(p, group):   # counter p against the other counters in group, pooled
        others = [q for q in group if q != p]
        return est([x - y for x, y in zip(unit(p), pooled(others))]) if others else (None, None)

    def meter_of(group):   # every counter in group off beyond the tolerance the same way, the pooled band clearing it
        if not group:
            return None, None, None
        mu, h = est(pooled(group))
        for side, sign in (("short", 1), ("over", -1)):
            if all(sign * own[p][0] > tol_bp for p in group) and sign * mu - h > tol_bp:
                return side, mu, h
        return None, mu, h

    everyone = list(range(k))
    meter, mu, h = meter_of(everyone)
    if meter is None:   # some counter's pieces come out right, so the meter reads right: each counter on its own band
        named = {p: way[p] for p in everyone if way[p]}
    else:               # every counter off alike: a counter is named only for what it does not share with the rest
        named = {}
        while True:
            free = [p for p in everyone if p not in named]
            best = None
            for p in free:
                d, hd = gap(p, free)
                sign = {"short": 1, "over": -1}.get(way[p])
                if d is not None and sign and sign * d - hd > tol_bp and (best is None or sign * d - hd > best[0]):
                    best = (sign * d - hd, p)
            if best is None:
                break
            named[best[1]] = way[best[1]]
        meter, mu, h = meter_of([p for p in everyone if p not in named])
    out.update(enough=True, sigma_bp=round(sigma, 1), meter=meter, shop_bp=None if mu is None else round(mu),
               shop_band_bp=None if h is None else round(h))
    for p, s in enumerate(staff):
        b, hb = own[p]
        d = gap(p, everyone)[0]
        verdict = named.get(p) or ("shop" if meter else "within" if abs(b) + hb <= tol_bp else "unclear")
        out["staff"].append({"staff": s, "beta_bp": round(b), "se_bp": round(hb / t), "band_bp": round(hb),
                             "apart_bp": None if d is None else round(d), "verdict": verdict,
                             "melts": in_melts[s], "pieces": pieces[s], "counted_mg": counted[s]})
    return out


def _batches(shop_id: str, since: str) -> list[dict]:
    out = []
    for m in melts(shop_id, since=since):
        out.append({"id": m["id"], "counted_mg": m["counted_mg"], "got_mg": m["got_mg"],
                    "by_staff": {s["staff"]: s["counted_mg"] for s in m["by_staff"]},
                    "pieces": {s["staff"]: s["n"] for s in m["by_staff"]}})
    return out


@_locked
def melt_match(shop_id: str) -> dict:
    """Everything the owner's Melt match page shows: the melt book, each counter's shortfall, the pot not melted yet,
    and the melting loss charged to families on the melted pieces beside what the melts really lost."""
    policy = (shop(shop_id) or {}).get("policy", DEFAULT_POLICY)
    tol = policy.get("melt_tolerance_bp", DEFAULT_POLICY["melt_tolerance_bp"])
    since = (datetime.now(IST) - timedelta(days=MELT_WINDOW_DAYS)).isoformat(timespec="seconds")
    book = melts(shop_id, limit=200)
    recent = [m for m in book if m["ts"] >= since]
    att = attribute(_batches(shop_id, since), tol)
    batch_ids = [m["id"] for m in recent if m["kind"] == "batch"]
    charged = None
    if batch_ids:   # the cut families paid on the pieces in these melts, weighted by fine gold
        q = (f"select r.cut_bp, m.counted_mg from melted m join receipts r on r.id = m.receipt_id "
             f"where m.melt_id in ({','.join('?' * len(batch_ids))})")
        rows = db().execute(q, batch_ids).fetchall()
        tot = sum(x["counted_mg"] for x in rows)
        charged = round(sum(x["cut_bp"] * x["counted_mg"] for x in rows) / tot) if tot else None
    pot = unmelted(shop_id)
    free = [p for p in pot if not p["held"]]
    c_sum, g_sum = sum(m["counted_mg"] for m in recent), sum(m["got_mg"] for m in recent)
    bc = sum(m["counted_mg"] for m in recent if m["kind"] == "batch")
    bg = sum(m["got_mg"] for m in recent if m["kind"] == "batch")
    for m in book:   # the owner's book needs no signatures or full records
        m.pop("sig", None)
        m.pop("payload", None)
    return {
        "tolerance_bp": tol, "window_days": MELT_WINDOW_DAYS, "book": book[:60], "attribution": att,
        "totals": {"melts": len(recent), "counted_mg": c_sum, "got_mg": g_sum,
                   "short_bp": round((c_sum - g_sum) * 10_000 / c_sum) if c_sum else None,
                   "batch_short_bp": round((bc - bg) * 10_000 / bc) if bc else None, "charged_bp": charged},
        "pot": {"n": len(free), "fine_mg": sum(p["fine_mg"] for p in free), "net_mg": sum(p["net_mg"] for p in free),
                "staff": sorted({p["staff"] for p in free}),
                "by_staff": {st: {"n": sum(1 for p in free if p["staff"] == st),
                                  "fine_mg": sum(p["fine_mg"] for p in free if p["staff"] == st),
                                  "net_mg": sum(p["net_mg"] for p in free if p["staff"] == st)}
                             for st in sorted({p["staff"] for p in free})},
                "held": [{"id": p["id"], "staff": p["staff"], "why": p["held"], "fine_mg": p["fine_mg"],
                          "item": p["item"], "net_mg": p["net_mg"]}   # named by the piece: a cut-off id told the owner nothing (11 Dec)
                         for p in pot if p["held"]]},
        "sources": BAR_SRC,
    }


def melt_check(shop_id: str):
    """Alerts from the melts: a counter whose pieces come up short (or over) beyond the others', and what every counter
    not named shares (the meter, or the melting)."""
    mm = melt_match(shop_id)
    att, tol = mm["attribution"], mm["tolerance_bp"]
    if not att["enough"]:
        return
    pct = lambda bp: f"{abs(bp) / 100:.1f}%"
    named = [s for s in att["staff"] if s["verdict"] in ("short", "over")]
    sure = f"{round(att['sure'] * 100)}% sure"   # "95% band 0.1% either way" said the same in statistics' words (11 Dec)
    for s in named:
        gap = f", {pct(s['apart_bp'])} {'more' if s['verdict'] == 'short' else 'less'} than the other counters' pieces"
        if s["verdict"] == "short":
            add_alert("melt_short", shop_id, s["staff"],
                      f"{s['staff']}: pieces come up {pct(s['beta_bp'])} short in the melt",
                      f"Across {s['melts']} melts in {MELT_WINDOW_DAYS} days, the {s['pieces']} pieces {s['staff']} bought "
                      f"gave back {pct(s['beta_bp'])} less fine gold than was counted at the counter{gap} (give or "
                      f"take {pct(s['band_bp'])}, {sure}; the shop allows {pct(tol)}). Purity read high, a piece swapped or gold "
                      "kept back before the melt all look like this. Re-test a few of this counter's pieces before the "
                      "next melt, or melt them apart.")
        else:
            add_alert("melt_over", shop_id, s["staff"],
                      f"{s['staff']}: pieces give back {pct(s['beta_bp'])} more than counted",
                      f"Across {s['melts']} melts in {MELT_WINDOW_DAYS} days, the pieces {s['staff']} bought gave back "
                      f"{pct(s['beta_bp'])} more fine gold than was counted{gap} (give or take {pct(s['band_bp'])}, {sure}). "
                      "Families may have been paid on purity read below the truth. Check this counter's readings "
                      "against a known sample.")
    if att["meter"]:
        way = att["meter"]
        where = "the counter" if att["counters"] == 1 else "the other counters" if named else "every counter"
        add_alert("melt_meter", shop_id, f"{shop_id}:{way}",
                  f"Melts come up {pct(att['shop_bp'])} {'short of' if way == 'short' else 'over'} what was counted, "
                  f"at {where}",
                  f"Across {att['melts']} melts in {MELT_WINDOW_DAYS} days the pieces bought at {where} gave back "
                  f"{'less' if way == 'short' else 'more'} fine gold than was counted, beyond the {pct(tol)} tolerance. "
                  "When counters are off alike, check the purity meter against a known sample, and how the bars are "
                  "melted and tested, before looking at staff."
                  + (" Readings below the true purity underpay families." if way == "over" else ""))
