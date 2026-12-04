"""Raseed's ledger: SQLite tables and every check the server runs when a phone syncs.

Tables
    shop      one row per shop: name, town, posted deduction policy
    devices   enrolled counter phones: public key (JWK), enrolment and revocation times, last receipt number
    receipts  every synced receipt: the signed payload, its signature, hash, SMS code and the checks' results
    alerts    things the owner should look at: staff over policy, repeated HUIDs, numbering gaps, disputes
    photos    small evidence photos (display crops, hallmark) per receipt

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
    item text, net_mg integer, cut_bp integer, payout_paise integer, flags text);
create table if not exists alerts(id integer primary key autoincrement, kind text, shop text, ref text, title text,
    detail text, created_at text, status text default 'open', resolved_at text, note text);
create table if not exists photos(receipt_id text, kind text, data_url text);
create index if not exists receipts_ts on receipts(ts);
create index if not exists receipts_huid on receipts(huid);
"""

DEFAULT_POLICY = {"melting_loss_bp": 200, "owner_approval_above_bp": 200, "staff_alert_margin_bp": 50,
                  "rate_stale_hours": 6, "purity_agree_bp": 50}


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
                 "purity_agree_bp": (0, 200, "Purity agreement", "bp")}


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
                      f"Missing {gap} from {dev['label']}",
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
            for other in db().execute("select id, shop, item, net_mg from receipts where huid=?", (huid,)):
                same_piece = other["item"] == item.get("desc") and abs(other["net_mg"] - net_mg) <= max(200, net_mg * 0.03)
                if not same_piece:
                    flags.append(f"repeated HUID {huid}: also on {other['id']} ({other['item']}, "
                                 f"{other['net_mg'] / 1000:.2f} g)")
                    add_alert("repeated_huid", dev["shop"], huid, f"HUID {huid} seen on two different pieces",
                              f"{payload['id']} ({item.get('desc')}, {net_mg / 1000:.2f} g) and {other['id']} "
                              f"({other['item']}, {other['net_mg'] / 1000:.2f} g, shop {other['shop']}). Resale or "
                              "repair can explain it; check the piece before accepting. Official HUID checks: BIS CARE.")
        status = payload.get("status", "confirmed")
        if status == "disputed":
            flags.append("family disagreed: hold the piece for a re-test before melting")
            add_alert("dispute", dev["shop"], payload["id"], f"Re-test requested on {payload['id']}",
                      "The family disagreed with a reading. Keep the piece unmelted and take it to a BIS-recognised "
                      "Assaying & Hallmarking Centre with the receipt.")
        policy = (shop(dev["shop"]) or {}).get("policy", DEFAULT_POLICY)
        for c in payload.get("cuts", []):
            if c.get("k") == "melting_loss" and int(c.get("bp", 0)) > policy["owner_approval_above_bp"] and not c.get("approved"):
                flags.append("cut above the posted policy without owner approval")
        code = R.receipt_code(payload, sig)
        db().execute(
            "insert into receipts(id, kid, shop, seq, prev, hash, payload, sig, code, ts, synced_at, status, staff, huid,"
            " item, net_mg, cut_bp, payout_paise, flags) values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (payload["id"], kid, dev["shop"], seq, payload.get("prev"), h, json.dumps(payload), sig, code, ts,
             synced_at or now(), status, payload.get("staff", ""), huid, item.get("desc", ""), net_mg, cut_bp,
             int(payload.get("payout_paise", 0)), json.dumps(flags)))
        if seq > last_seq:
            db().execute("update devices set last_seq=?, last_hash=?, last_sync=? where kid=?", (seq, h, now(), kid))
        for kind, data_url in (photos or {}).items() if isinstance(photos, dict) else ():
            if R.photo_ok(kind, data_url):
                db().execute("insert into photos(receipt_id, kind, data_url) values(?,?,?)", (payload["id"], kind, data_url))
        db().commit()
    staff_check(dev["shop"], payload.get("staff", ""))
    return {"ok": True, "id": payload["id"], "code": code, "flags": flags, "errors": errors}


@_locked
def staff_check(shop_id: str, staff: str, days: int = 7):
    """Rule-based staff alert: a staff member's average melting-loss cut this week above the posted policy."""
    if not staff:
        return
    policy = (shop(shop_id) or {}).get("policy", DEFAULT_POLICY)
    since = (datetime.now(IST) - timedelta(days=days)).isoformat(timespec="seconds")
    rows = db().execute("select cut_bp from receipts where shop=? and staff=? and ts>=?", (shop_id, staff, since)).fetchall()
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
    for r in db().execute("select id, ts, huid, item, net_mg, status, payload from receipts where shop=? and huid != '' "
                          "order by ts desc", (shop_id,)):
        p = json.loads(r["payload"])
        out.append({"huid": r["huid"], "item": r["item"], "hallmark": (p.get("item") or {}).get("hallmark", ""),
                    "net_mg": r["net_mg"], "direction": "in" if p.get("kind", "exchange") == "exchange" else "out",
                    "receipt": r["id"], "ts": r["ts"], "status": "hold: re-test" if r["status"] == "disputed" else "exchanged in"})
    return out


@_locked
def summary(shop_id: str) -> dict:
    today = datetime.now(IST).date().isoformat()
    since7 = (datetime.now(IST) - timedelta(days=7)).isoformat(timespec="seconds")
    rows = [dict(r) for r in db().execute("select * from receipts where shop=? and ts>=?", (shop_id, since7))]
    todays = [r for r in rows if r["ts"][:10] == today]
    policy = (shop(shop_id) or {}).get("policy", DEFAULT_POLICY)
    otp = sum(1 for r in rows if json.loads(r["payload"]).get("conf", {}).get("by") == "otp")
    avg_cut = (sum(r["cut_bp"] for r in rows) / len(rows)) if rows else 0
    by_day = {}
    for r in rows:
        by_day.setdefault(r["ts"][:10], {"n": 0, "payout_paise": 0})
        by_day[r["ts"][:10]]["n"] += 1
        by_day[r["ts"][:10]]["payout_paise"] += r["payout_paise"]
    by_staff = {}
    for r in rows:
        s = by_staff.setdefault(r["staff"] or "unknown", {"n": 0, "cut_sum": 0})
        s["n"] += 1
        s["cut_sum"] += r["cut_bp"]
    return {
        "today": {"n": len(todays), "payout_paise": sum(r["payout_paise"] for r in todays)},
        "week": {"n": len(rows), "avg_cut_bp": round(avg_cut), "policy_bp": policy["melting_loss_bp"],
                 "otp_share": round(otp / len(rows), 3) if rows else 0,
                 "disputes": sum(1 for r in rows if r["status"] == "disputed"),
                 "flagged": sum(1 for r in rows if json.loads(r["flags"] or "[]"))},
        "by_day": [{"day": k, **v} for k, v in sorted(by_day.items())],
        "by_staff": [{"staff": k, "n": v["n"], "avg_cut_bp": round(v["cut_sum"] / v["n"])} for k, v in sorted(by_staff.items())],
        "open_alerts": len(alerts(shop_id)),
    }
