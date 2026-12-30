"""The copy of the demo on GitHub Pages has no server: raseed/ui/local answers the pages' /api/ calls in the visitor's
browser. These tests play the same requests to it (in Node) and to the Python server, and compare every answer."""
import asyncio
import copy
import json
import os
import random
import shutil
import subprocess
import tempfile
from datetime import datetime, timedelta
from pathlib import Path

os.environ.setdefault("RASEED_DB", os.path.join(tempfile.mkdtemp(), "test.db"))

import pytest  # noqa: E402
from cryptography.hazmat.primitives.asymmetric import ec  # noqa: E402

from raseed import rates, seed, store  # noqa: E402
from raseed import receipts as R  # noqa: E402
from raseed.server import app  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
pytestmark = pytest.mark.skipif(shutil.which("node") is None, reason="needs Node 20+")
PIN = {"pin": "2468"}


def private_jwk(key) -> dict:
    return {**R.jwk_of(key), "d": R.b64u(key.private_numbers().private_value.to_bytes(32, "big"))}


def freeze(monkeypatch, clock: str) -> datetime:
    """Both servers read the time as `clock` (IST); the rate is one read live two hours before."""
    at = datetime.fromisoformat(clock).replace(tzinfo=store.IST)

    class Clock(datetime):
        @classmethod
        def now(cls, tz=None):
            return at

    monkeypatch.setattr(seed, "datetime", Clock)
    monkeypatch.setattr(store, "datetime", Clock)
    rate = {"g24_paise": 1318050, "src": "IBJA 999 AM (ibjarates.com)", "at": (at - timedelta(hours=2)).isoformat(), "live": True}
    monkeypatch.setattr(rates, "current", lambda: rate)
    return at


def in_python(requests: list[dict]) -> list[dict]:
    async def ask(i, r):
        sent, body = [], json.dumps(r.get("body") or {}).encode()

        async def receive():
            return {"type": "http.request", "body": body, "more_body": False}

        async def send(m):
            sent.append(m)

        await app({"type": "http", "asgi": {"version": "3.0"}, "http_version": "1.1", "method": r["method"], "path": "/api/" + r["path"],
                   "raw_path": b"", "query_string": b"", "root_path": "", "scheme": "http", "server": ("test", 80), "client": ("test", 1),
                   "headers": [(b"content-type", b"application/json"), (b"x-forwarded-for", f"198.18.{i // 250}.{i % 250}".encode())]}, receive, send)
        return {"status": sent[0]["status"], "body": json.loads(b"".join(m.get("body", b"") for m in sent[1:]))}

    async def every():
        return [await ask(i, r) for i, r in enumerate(requests)]
    return asyncio.run(every())


def in_browser(requests: list[dict], at: datetime, state: dict | None = None) -> list[dict]:
    job = {"now": round(at.timestamp() * 1000), "rate": rates.current(), "keys": {s: private_jwk(k) for s, k in seed.demo_keys().items()},
           "state": state, "requests": requests}
    p = subprocess.run(["node", "tests/js_local_server.mjs"], cwd=ROOT, input=json.dumps(job), capture_output=True, text=True, encoding="utf-8", timeout=120)
    assert p.returncode == 0, p.stderr[-2000:]
    return json.loads(p.stdout)


def as_js_state(at: datetime) -> dict:
    """The Python server's database as the browser keeps it, so both start from the same receipts and signatures."""
    def rows(table, order="rowid", **read):
        return [{k: read[k](v) if k in read else v for k, v in dict(r).items()} for r in store.db().execute(f"select * from {table} order by {order}")]
    load = lambda v: json.loads(v) if v else None   # noqa: E731
    alerts = rows("alerts")
    return {"v": 1, "shops": rows("shop", policy=load), "devices": rows("devices", jwk=load), "receipts": rows("receipts", payload=load, flags=load), "alerts": alerts,
            "melts": rows("melts", payload=load, flags=load, sim=bool), "melted": rows("melted"), "next_alert": max([a["id"] for a in alerts], default=0) + 1,
            "topped": round(at.timestamp() * 1000)}


@pytest.mark.parametrize("clock", ["2026-12-10T09:17", "2026-12-28T06:17", "2026-12-30T21:17"])
def test_both_make_the_same_demo_shop(monkeypatch, clock):
    """The same week of receipts, cuts, alerts and melts, on the same clock and keys. Only the signatures differ (each
    is made with a fresh random number), and with them the receipt codes and the one melt record that names a code."""
    at = freeze(monkeypatch, clock)
    seed.seed()
    seed.top_up(rate=rates.current())
    ask = [{"method": "GET", "path": "dashboard"}, {"method": "GET", "path": "config"}, {"method": "GET", "path": "keys"}, {"method": "GET", "path": "melts"}]
    python, browser = in_python(ask), in_browser(ask, at)
    assert len(python[0]["body"]["receipts"]) > 20 and python[0]["body"]["alerts"] and python[0]["body"]["melt"]["book"]
    for answers in (python, browser):
        for r in answers[0]["body"]["receipts"]:
            r.pop("code")
        for m in answers[0]["body"]["melt"]["book"] + answers[3]["body"]["book"]:
            if m["kind"] == "piece":
                m.pop("hash")
    assert browser == python


def test_both_answer_every_request_the_same(monkeypatch):
    """A morning at the counter and in the owner's view, bad and good requests alike, on a shop both already have."""
    at = freeze(monkeypatch, "2026-12-30T17:40")
    seed.seed()
    seed.top_up(rate=rates.current())
    state, asks = as_js_state(at), []

    def ask(method, path, body=None):
        asks.append({"method": method, "path": path, "body": body})

    key, other, lost = (ec.generate_private_key(ec.SECP256R1()) for _ in range(3))
    kid, chain = R.key_id(R.jwk_of(key)), {"seq": 0, "prev": R.ZERO, "t": at - timedelta(hours=6)}
    for k, staff in ((key, "Counter 3"), (lost, "Counter 1")):
        ask("POST", "devices", {"shop": seed.SHOP, "label": "Counter phone 3", "staff": staff, "jwk": R.jwk_of(k)})
    for bad in ({"label": " "}, {"label": "x" * 201}, {"staff": "a\nb"}, {"shop": "S-NONE"}, {"jwk": {"kty": "EC"}}, {"jwk": {**R.jwk_of(key), "crv": "P-384"}}):
        ask("POST", "devices", {"shop": seed.SHOP, "label": "Counter phone 3", "staff": "Counter 3", "jwk": R.jwk_of(key), **bad})
    ask("POST", "devices", {})

    def made(edit=None, **kw):
        """The next receipt of the new phone's chain, signed; `edit` changes the payload before it is signed."""
        chain["seq"] += 1
        chain["t"] += timedelta(minutes=5)
        a = {"kid": kid, "shop": seed.SHOP, "seq": chain["seq"], "prev": chain["prev"], "ts": chain["t"].isoformat(), "staff": "Counter 3", "desc": "Chain", "huid": f"K7M4{chain['seq']:02d}",
             "hallmark": "22K916", "hallmark_bp": 9160, "gross_mg": 20400, "stones_mg": 400, "meter_bp": 9142, "rate_paise": 1318050, "rate_src": "IBJA 999 AM (ibjarates.com)",
             "rate_at": at.isoformat(), "cut_bp": 200, **kw}
        p = seed.build_payload(**a)
        if edit:
            edit(p)
        chain["prev"] = R.digest(p)
        return p

    def sync(*sent, melts=()):
        ask("POST", "sync", {"receipts": [s if "payload" in s else {"payload": s, "sig": R.sign(s, key)} for s in sent], "melts": [{"payload": m, "sig": R.sign(m, key)} for m in melts]})

    first = made()
    sync(first)
    sync(first)                                                                                   # the same receipt signed again: another signature
    sync({"payload": first, "sig": "A" * 86}, {"payload": first, "sig": 5}, {"payload": made(), "sig": R.sign(first, other)}, {"payload": "x", "sig": "y"})
    chain["seq"] -= 1
    sync(made(desc="Ring", huid="XY9Z8W", gross_mg=5005, stones_mg=0), made(huid="K7M401", gross_mg=31000))   # HUIDs already seen on other pieces
    chain["seq"] += 2
    sync(made())                                                                                  # a gap of two, and one of one
    chain["seq"] += 1
    sync(made(lambda p: p.update(prev="f" * 64)))
    sync(made(status="disputed"), made(hallmark="", hallmark_bp=0, meter_bp=9100, spot2_bp=8700), made(cut_bp=350), made(cut_bp=350, approved="owner PIN"), made(cut_bp=900, huid=""))
    photo = "data:image/png;base64," + "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
    p = made(lambda p: p.update(ph={"scale": R.photo_sha(photo), "meter": "0" * 64, "hallmark": "1" * 64}, lm={"cert": "KA/123", "until": "2026-11-30"},
                                pay={"mode": "cash", "warn": "cash_out_10k,cash_out_2l,pan"}))
    sync({"payload": p, "sig": R.sign(p, key), "photos": {"scale": photo, "meter": photo, "bad!": photo, "x": "javascript:1"}})
    ask("GET", f"receipts/{p['id']}/full")
    sync(made(lambda p: p.update(ts=(at + timedelta(days=2)).isoformat())))
    chain["seq"] -= 1
    rng, base = random.Random(7), made()
    chain["seq"] -= 1
    odd = [None, "", "x", "melt", -1, 1, 20.5, 10**13, True, [], [1], {}, {"k": 1}, "x" * 201, "2026-13-45T10:00:00+05:30", "2026-12-04T10:30:00Z", "+91******12", "otp"]
    hand_made = []
    for path in [(k,) for k in [*base, "ph", "lm", "pay", "buy", "settle"]] + [(k, f) for k in ("item", "w", "p", "rate", "conf") for f in base[k]] + [("p", "spot2_bp"), ("p", "check")]:
        for v in rng.sample(odd, 6):
            q = copy.deepcopy(base)
            (q if len(path) == 1 else q[path[0]])[path[-1]] = v
            if isinstance(q.get("cuts"), list) or q.get("cuts") is None:   # a hand-made receipt; one whose parts aren't objects at all is refused in Python's own words
                if all(isinstance(q.get(k), dict) or not q.get(k) for k in ("item", "w", "p", "rate", "conf")):
                    hand_made.append({"payload": q, "sig": "A" * 86})
    for i in range(0, len(hand_made), 100):
        sync(*hand_made[i:i + 100])
    for extra in ({"pay": {"mode": "cash", "pan": "ABCDE1234F"}}, {"pay": {"mode": "", "warn": ""}}, {"pay": {"mode": "gold"}}, {"pay": {"mode": "upi", "pan": "no"}}, {"pay": {"mode": "upi", "warn": "A B"}},
                  {"lm": {"cert": "", "until": "2027-01-01"}}, {"lm": {"cert": "a", "until": "2027-02-30"}}, {"ph": {"scale": "zz"}}, {"settle": "melt"}, {"cuts": [{"k": "making", "bp": 1, "amt": 1}]}, {"cuts": [{"k": "melting_loss", "bp": "2"}]}):
        sync({"payload": {**base, **extra}, "sig": "A" * 86})

    settled = made(cut_bp=0, settle="melt")
    sig = R.sign(settled, key)

    def melt(**kw):
        return seed.build_melt(**{"kid": kid, "shop": seed.SHOP, "seq": 1, "prev": R.ZERO, "ts": (chain["t"] + timedelta(minutes=30)).isoformat(), "staff": "Counter 3", "receipt": settled,
                                  "receipt_hash": R.digest(settled), "receipt_code": R.receipt_code(settled, sig), "bar_mg": 19900, "bar_bp": 9170, **kw})
    sync(melts=[melt()])                                                                          # before its receipt has arrived
    ask("POST", "sync", {"receipts": [{"payload": settled, "sig": sig}], "melts": []})
    ask("GET", f"receipt/{settled['id']}")
    early = melt(ts=(chain["t"] - timedelta(days=1)).isoformat())
    sync(melts=[early, melt(receipt_code="AAAA-AAAA"), {**melt(), "value_paise": 1}, {**melt(), "note": "x"}, {**melt(), "bar": {"mg": 0}}, {**melt(), "of": None, "fine": None, "rate": None, "conf": None, "sim": 1, "prev": "x"}])
    bar = melt(bar_mg=20100, status="disputed")
    ask("POST", "sync", {"melts": [{"payload": bar, "sig": (bar_sig := R.sign(bar, key))}, {"payload": bar, "sig": bar_sig}]})
    sync(melts=[melt(bar_mg=19950), melt(seq=2, prev="a" * 64)])
    for ref in (settled["id"], R.receipt_code(settled, sig).lower().replace("-", " ")):
        ask("GET", f"receipt/{ref}")
        ask("GET", f"receipts/{ref}/full")
    ask("GET", "receipts/RS-NONE/full")
    ask("GET", "sample")
    ask("GET", "melts")

    ask("POST", "melts", {"bar_mg": 1000, "bar_bp": 9000})
    for b in ({"bar_mg": 0, "bar_bp": 9000}, {"bar_mg": 1000, "bar_bp": 0}, {"bar_mg": 1000, "bar_bp": 9000, "src": "guess"}, {"bar_mg": 1000, "bar_bp": 9000, "note": "x" * 201},
              {"bar_mg": 1000, "bar_bp": 9000, "staff": "Nobody"}, {"bar_mg": 1000, "bar_bp": 9000, "staff": 5}, {"bar_mg": 90_000_000, "bar_bp": 9000}, {"bar_mg": 1000, "bar_bp": 9000}, {"bar_mg": 1.5, "bar_bp": 9000}):
        ask("POST", "melts", {**PIN, **b})
    # what the pot holds by then, worked out on the Python side: a bar 7% short is asked about, then recorded when sure
    pots = {"net": 0, "fine": 0}
    before = in_python(asks)
    free = [x for x in store.unmelted(seed.SHOP) if not x["held"]]
    pots["net"], pots["fine"] = sum(x["net_mg"] for x in free), sum(x["fine_mg"] for x in free)
    n, bar_mg = len(asks), round(pots["net"] * 0.99)
    short, near = round(pots["fine"] * 0.93 * 10_000 / bar_mg), round(pots["fine"] * 0.999 * 10_000 / bar_mg)
    ask("POST", "melts", {**PIN, "bar_mg": bar_mg, "bar_bp": short})
    ask("POST", "melts", {**PIN, "bar_mg": bar_mg, "bar_bp": short, "sure": True, "src": "fire", "note": "  two   words "})
    ask("POST", "melts/MB-20261230-1/undo", PIN)
    ask("POST", "melts/MB-20261230-1/undo", PIN)
    ask("POST", "melts", {**PIN, "bar_mg": bar_mg, "bar_bp": near})
    ask("POST", f"melts/{melt()['id']}/undo", PIN)

    ask("POST", "alerts/1/resolve", {"pin": "0000"})
    ask("POST", "alerts/1/resolve", {**PIN, "note": "x" * 201})
    for _ in range(2):
        ask("POST", "alerts/1/resolve", {**PIN, "note": " seen\n and  asked "})
    for body in ({"melting_loss_bp": "2"}, {"melting_loss_bp": 1001}, {"rate_stale_hours": 0}, {"melting_loss_bp": 300}, {"melting_loss_bp": 150.7, "melt_tolerance_bp": 80, "other": 1}):
        ask("POST", "policy", {**PIN, **body})
    ask("POST", "policy", {"melting_loss_bp": 100})
    ask("POST", f"devices/{kid}/revoke", {})
    ask("POST", "devices/KNONE/revoke", PIN)
    ask("POST", f"devices/{R.key_id(R.jwk_of(lost))}/revoke", PIN)
    ask("POST", f"devices/{kid}/revoke", PIN)
    sync(made(lambda p: p.update(ts=at.isoformat())), melts=[melt(seq=3, ts=at.isoformat())])
    ask("POST", "sync", {"receipts": {"a": 1}})
    ask("POST", "sync", {"receipts": [], "melts": "x"})
    for path in ("dashboard", "keys", "config", "melts", "sample"):
        ask("GET", path)

    python, browser = before + in_python(asks[n:]), in_browser(asks, at, state)
    assert len({r["status"] for r in python}) >= 4
    refused = sum(len(x["errors"]) for r in python for x in r["body"].get("results", []) if not x["ok"])
    assert refused > 200   # hand-made receipts really were refused, for reasons compared word for word below
    for i, (a, p, b) in enumerate(zip(asks, python, browser)):
        # a hand-made melt's or receipt's own Python error text ("could not read: ...") is the one thing not compared
        for answer in (p, b):
            for x in answer["body"].get("results", []) + answer["body"].get("melts", []) if a["path"] == "sync" and answer["status"] == 200 else []:
                x["errors"] = [e if not e.startswith("could not read") else "could not read" for e in x.get("errors", [])]
        assert b == p, (i, a["method"], a["path"], json.dumps(a["body"])[:300])
