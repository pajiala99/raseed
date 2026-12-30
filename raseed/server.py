"""Raseed server: hosts the counter app, the public verifier and the owner's dashboard, and runs the ledger.

    .venv/bin/uvicorn raseed.server:app --host 0.0.0.0 --port 8780

Pages
  /             what Raseed is, with links to everything below
  /app/         the counter app (works offline once loaded; installable on Android)
  /verify/      anyone checks a receipt: scan the printout, or type the SMS code
  /dashboard/   the shop owner's view
  /instrument/  a simulated scale or purity-meter screen to photograph during the demo

API
  GET  /api/config                shop, posted policy, the day's rate, demo PIN
  GET  /api/health                up and since when (shows whether the free instance slept), and the visits that
                                  keep it awake: ?wake=self or ?wake=github counts one
  GET  /api/rate                  the day's rate with source and time
  POST /api/devices               enrol a counter phone's public key        {shop, label, staff, jwk}
  POST /api/devices/{kid}/revoke  stop a lost phone signing new receipts    {pin}
  GET  /api/keys                  every enrolled public key, with enrolment and revocation times
  POST /api/sync                  receipts signed on a phone                {receipts: [{payload, sig, photos}],
                                                                             melts: [{payload, sig}]}
  GET  /api/receipt/{ref}         one receipt by id or SMS code, masked for the public
  GET  /api/dashboard             the owner's figures, alerts, receipts, HUID register, phones
  POST /api/alerts/{id}/resolve   {pin, note}
  POST /api/policy                {pin, melting_loss_bp, owner_approval_above_bp, melt_tolerance_bp}
  GET  /api/melts                 Melt match: the melt book, each counter's shortfall, the pot not melted yet
  POST /api/melts                 record a melt of the pot                  {pin, bar_mg, bar_bp, src, note, staff, sure}
  POST /api/melts/{id}/undo       take back a melt typed wrong              {pin}
  GET  /api/metrics               the display reader's measured accuracy
  POST /api/demo/reset            reseed the demo shop                      {pin}
"""
from __future__ import annotations

import asyncio
import json
import logging
import mimetypes
import os
import time
import urllib.request
from contextlib import asynccontextmanager
from datetime import date
from pathlib import Path

from fastapi import Body, FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse, PlainTextResponse, RedirectResponse, Response
from fastapi.staticfiles import StaticFiles

from . import rates, seed, store
from . import receipts as R

UI = Path(__file__).parent / "ui"
DEMO_PIN = os.environ.get("RASEED_PIN", "2468")
UP_SINCE = int(time.time())
log = logging.getLogger("uvicorn.error")

# Render's free instance sleeps after 15 minutes without a visitor, and waking takes about half a minute and wipes
# its disk. A GitHub Actions schedule proved too unreliable to prevent that (GitHub delays or skips 5-minute
# schedules), so while judging runs the server visits its own public address every few minutes. It stops by itself
# after STAY_AWAKE_UNTIL, so it cannot use up the free hours after the finale (27 Dec); set RASEED_STAY_AWAKE_UNTIL to
# "off" to stop it sooner. It runs only where Render (or RASEED_PUBLIC_URL) gives a public address, never locally.
STAY_AWAKE_UNTIL = "2026-12-28"
STAY_AWAKE_EVERY_S = 300
# The keep-awake visits since this server started, counted where they arrive, by who sent them: the server itself
# ("self", every 5 minutes) and any outside schedule that calls it ("github", as a GitHub workflow did until the finale). "missed" counts
# the server's own visits that didn't get through. All start again from 0 whenever the server starts (a deploy, or
# Render waking it), because the free instance keeps no files; up_since says when that was. Shown under Settings.
WAKE = {"self": 0, "github": 0, "missed": 0, "last": None}


def stay_awake_plan(env=os.environ, today: date | None = None) -> tuple[str, date | None]:
    """The address to visit and the last day to keep visiting it, or ("", None) when the server should be left to sleep."""
    base = (env.get("RASEED_PUBLIC_URL") or env.get("RENDER_EXTERNAL_URL") or "").rstrip("/")
    until_text = env.get("RASEED_STAY_AWAKE_UNTIL", STAY_AWAKE_UNTIL).strip()
    try:
        until = date.fromisoformat(until_text)
    except ValueError:
        return "", None
    if not base.startswith("https://") or (today or date.today()) > until:
        return "", None
    return base + "/api/health?wake=self", until


def _visit(url: str) -> int:
    req = urllib.request.Request(url, headers={"User-Agent": "raseed-stay-awake"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.status


def _wake_visit(url: str) -> bool:
    """One keep-awake visit. One that doesn't get through is counted; it still leaves ten minutes before Render would
    put the instance to sleep, so the next one in five minutes is in time."""
    try:
        _visit(url)
        return True
    except Exception as e:
        WAKE["missed"] += 1
        log.warning("stay-awake visit failed: %s", e)
        return False


async def _stay_awake(url: str, until: date):
    while date.today() <= until:
        await asyncio.sleep(STAY_AWAKE_EVERY_S)
        await asyncio.to_thread(_wake_visit, url)
    log.info("stay-awake ended on %s; the free instance may sleep again", until)


async def _keep_shop_trading():
    """Before the server stayed up for weeks, every wake reseeded a fresh week of demo history. Now the demo shop's
    counters keep making simulated exchanges in shop hours instead, so its figures stay current and nothing is wiped."""
    while True:
        try:
            made = await asyncio.to_thread(lambda: seed.top_up(rate=rates.current()))
            if made:
                log.info("demo shop: %s new simulated exchanges", made)
        except Exception as e:
            log.warning("demo shop top-up failed: %s", e)
        await asyncio.sleep(600)


@asynccontextmanager
async def lifespan(app: FastAPI):
    store.db()
    rates.warm()
    if not store.shops():
        seed.seed(reset=False)
    url, until = stay_awake_plan()
    app.state.stay_awake = {"on": bool(url), "until": until.isoformat() if until else None}
    tasks = [asyncio.create_task(_keep_shop_trading())]
    if url:
        tasks.append(asyncio.create_task(_stay_awake(url, until)))
        log.info("stay-awake on: visiting %s every %ss until %s", url, STAY_AWAKE_EVERY_S, until)
    yield
    for task in tasks:
        task.cancel()


app = FastAPI(title="Raseed API", version="0.2.0", lifespan=lifespan,
              description="Signed, family-confirmed receipts for old-gold exchange. Prototype: every reading is simulated.")


def _pin(body: dict):
    if str(body.get("pin", "")) != DEMO_PIN:
        raise HTTPException(403, "owner PIN needed")


# ------------------------------------------------------------------ pages
class CacheRules:
    """Without a Cache-Control header browsers guess, and kept an old core.js for hours under a new page after a deploy.
    Pages, scripts, styles and the model are checked with the server on every load (a 304 when unchanged), so a
    retrained model reaches phones at once; only the 11 MB runtime, which changes with its version, is kept for a day.
    Plain ASGI, so large files still stream."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["path"].startswith("/api/"):
            return await self.app(scope, receive, send)
        rule = b"public, max-age=86400" if scope["path"].startswith("/vendor/") else b"no-cache"

        async def send_with_rule(message):
            if message["type"] == "http.response.start":
                headers = list(message.get("headers", []))
                if not any(k.lower() == b"cache-control" for k, _ in headers):
                    message = {**message, "headers": headers + [(b"cache-control", rule)]}
            await send(message)

        await self.app(scope, receive, send_with_rule)


app.add_middleware(CacheRules)


class SafeHeaders:
    """On every answer (11 Dec): a browser never guesses a file's type from its bytes (a receipt photo can't be run as a
    script), and another site a page links to learns only this one's address, never a page's path. No content policy:
    the model runs as WebAssembly with workers, and a policy that allows that would add little. No frame rules either,
    so a page can still be shown inside another site's frame."""

    HEADERS = [(b"x-content-type-options", b"nosniff"), (b"referrer-policy", b"strict-origin-when-cross-origin")]

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)

        async def send_with_headers(message):
            if message["type"] == "http.response.start":
                message = {**message, "headers": list(message.get("headers", [])) + self.HEADERS}
            await send(message)

        await self.app(scope, receive, send_with_headers)


app.add_middleware(SafeHeaders)


class BodyLimit:
    """The demo is public and the free instance has 512 MB, so refuse a request body over 25 MB (a counter phone's
    whole day of receipts with their display photos is a few MB) instead of reading it into memory."""

    def __init__(self, app, limit: int = 25_000_000):
        self.app, self.limit = app, limit

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] not in ("POST", "PUT", "PATCH"):
            return await self.app(scope, receive, send)
        declared = dict(scope.get("headers") or []).get(b"content-length")
        if declared is not None and (not declared.isdigit() or int(declared) > self.limit):
            return await JSONResponse({"detail": "request too large"}, status_code=413)(scope, receive, send)
        seen = 0

        async def counted():
            nonlocal seen
            message = await receive()
            seen += len(message.get("body", b""))
            if seen > self.limit:
                raise HTTPException(413, "request too large")
            return message

        await self.app(scope, counted, send)


app.add_middleware(BodyLimit)


class WriteLimit:
    """At most 60 writes (POST) a minute from one address, so a script can't fill the free instance's disk with
    enrolments or receipts. A counter phone syncs in one request and an owner clicks a few buttons; neither comes close.
    Behind Render's proxy the address is the first X-Forwarded-For entry."""

    def __init__(self, app, per_minute: int = 60):
        self.app, self.per_minute, self.seen = app, per_minute, {}

    def _who(self, scope) -> str:
        fwd = dict(scope.get("headers") or []).get(b"x-forwarded-for", b"").decode().split(",")[0].strip()
        return fwd or (scope.get("client") or ("?",))[0]

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] != "POST":
            return await self.app(scope, receive, send)
        now, who = time.monotonic(), self._who(scope)
        recent = [t for t in self.seen.get(who, []) if now - t < 60]
        if len(recent) >= self.per_minute:
            self.seen[who] = recent
            return await JSONResponse({"detail": "too many requests: wait a minute"}, status_code=429,
                                      headers={"Retry-After": "60"})(scope, receive, send)
        self.seen[who] = recent + [now]
        if len(self.seen) > 10_000:   # forget quiet addresses so the table stays small
            self.seen = {k: v for k, v in self.seen.items() if v and now - v[-1] < 60}
        await self.app(scope, receive, send)


app.add_middleware(WriteLimit)


class StorageCap:
    """Past a size (RASEED_DB_CAP_MB, 200 MB by default) the demo takes no more receipts, phones or melts, so a script
    that gets past WriteLimit (with an X-Forwarded-For of its own) can't fill the free instance's disk and take the
    demo down (11 Dec). Everything else goes on: reading and checking receipts, the owner's review, policy and
    revocations, and the reset on the dashboard's Settings page, which empties it."""
    GROWS = {"/api/sync", "/api/devices", "/api/melts"}

    def __init__(self, app, cap_mb: float | None = None):
        self.app = app
        self.cap = int(float(cap_mb if cap_mb is not None else os.environ.get("RASEED_DB_CAP_MB", "200")) * 1024 * 1024)

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http" and scope["method"] == "POST" and scope["path"] in self.GROWS and store.db_bytes() > self.cap:
            return await JSONResponse({"detail": "the demo is full. Reset it on the dashboard's Settings page."},
                                      status_code=507)(scope, receive, send)
        await self.app(scope, receive, send)


app.add_middleware(StorageCap)


# slim Linux images may lack these, and the browser refuses a module or WebAssembly file sent with the wrong type
for _type, _ext in (("application/wasm", ".wasm"), ("text/javascript", ".mjs"), ("application/manifest+json", ".webmanifest")):
    mimetypes.add_type(_type, _ext)
for name in ("app", "verify", "dashboard", "instrument", "collect", "shared", "vendor", "landing"):
    (UI / name).mkdir(parents=True, exist_ok=True)
    app.mount(f"/{name}", StaticFiles(directory=UI / name, html=True), name=name)


@app.get("/", include_in_schema=False)
def landing():
    return FileResponse(UI / "landing" / "index.html")


@app.get("/v", include_in_schema=False)
def short_verify():
    return RedirectResponse("/verify/")


# ------------------------------------------------------------------ for crawlers and AI agents
PAGES = ("/", "/app/", "/verify/", "/dashboard/", "/instrument/")
LLMS_TXT = """# Raseed

> Signed, family-confirmed receipts for old-gold exchange at small jewellers in India. A small model on the counter
> phone reads the scale's and the purity meter's displays, offline. It never estimates purity from a picture of the
> gold. A prototype for Tech4Bharat 2026, problem 2.1, by team Lightfos.

Every instrument reading in the demo shop is simulated and labelled so. Only a re-test at a BIS-recognised assaying
and hallmarking centre settles purity.

## Pages

- [Landing]({base}/): what Raseed does and what has been measured
- [Counter app]({base}/app/): enrol a phone, read the scale and meter, itemise, read the bill aloud, sign the receipt
- [Check a receipt]({base}/verify/): scan a printout or open a receipt code; the jury test adds a pen stroke to a
  printout and the checker says Altered
- [Owner's view]({base}/dashboard/): receipts, staff cuts against the posted policy, alerts (demo PIN 2468)
- [Simulated instruments]({base}/instrument/): a scale or purity-meter screen to photograph with the counter app

## Code and measurements

- [Source and README](https://github.com/pajiala99/raseed): how it works, how to run it, every measured number
- [Model card](https://github.com/pajiala99/raseed/blob/main/docs/MODEL_CARD.md): the display reader, where it goes
  wrong and what stops a misread becoming a receipt
- [Measured results]({base}/api/metrics): the numbers behind the results pages, as JSON
"""


def _public_base(request: Request) -> str:
    """The site's own address for absolute links: the configured public URL on Render, else this request's host."""
    return (os.environ.get("RASEED_PUBLIC_URL") or os.environ.get("RENDER_EXTERNAL_URL") or str(request.base_url)).rstrip("/")


@app.get("/robots.txt", include_in_schema=False)
def robots(request: Request):
    return PlainTextResponse(f"User-agent: *\nAllow: /api/metrics\nDisallow: /api/\n\nSitemap: {_public_base(request)}/sitemap.xml\n")


@app.get("/sitemap.xml", include_in_schema=False)
def sitemap(request: Request):
    base = _public_base(request)
    urls = "".join(f"<url><loc>{base}{p}</loc></url>" for p in PAGES)
    return Response(f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
                    f"{urls}</urlset>\n", media_type="application/xml")


@app.get("/llms.txt", include_in_schema=False)
def llms_txt(request: Request):
    return PlainTextResponse(LLMS_TXT.format(base=_public_base(request)))


@app.get("/favicon.ico", include_in_schema=False)
def favicon():
    return RedirectResponse("/app/icon-192.png", status_code=301)


@app.get("/app/sw.js", include_in_schema=False)
def service_worker():
    return FileResponse(UI / "app" / "sw.js", media_type="text/javascript", headers={"Service-Worker-Allowed": "/"})


# ------------------------------------------------------------------ API
@app.get("/api/config")
def config(shop: str = seed.SHOP):
    s = store.shop(shop)
    if not s:
        raise HTTPException(404, "no such shop")
    return {"shop": s, "rate": rates.current(), "server_time": store.now(), "demo_pin": DEMO_PIN,
            "staff": ["Counter 1", "Counter 2", "Counter 3"]}


@app.get("/api/health")
def health(wake: str = ""):
    """Cheap to answer. up_since shows whether the instance slept: it changes every time Render wakes it. A keep-awake
    visit says who sent it (?wake=self or ?wake=github) and is counted in stay_awake.visits."""
    now = int(time.time())
    if wake in ("self", "github"):
        WAKE[wake] += 1
        WAKE["last"] = now
    return {"ok": True, "up_since": UP_SINCE, "up_for_s": now - UP_SINCE,
            "stay_awake": {**getattr(app.state, "stay_awake", {"on": False, "until": None}), "every_s": STAY_AWAKE_EVERY_S,
                           "visits": {"self": WAKE["self"], "github": WAKE["github"]}, "missed": WAKE["missed"],
                           "last_visit": WAKE["last"]}}


@app.get("/api/rate")
def rate():
    return rates.current()


@app.post("/api/devices")
def enrol(body: dict = Body(...)):
    if "jwk" not in body:
        raise HTTPException(400, "bad key: no key sent")
    try:
        return store.enrol(body.get("shop", seed.SHOP), body.get("label", "Counter phone"), body.get("staff", "Counter 1"),
                           body["jwk"])
    except ValueError as e:
        raise HTTPException(400, str(e))


@app.post("/api/devices/{kid}/revoke")
def revoke(kid: str, body: dict = Body(...)):
    _pin(body)
    if not store.device(kid):
        raise HTTPException(404, "no such phone")
    return store.revoke(kid)


@app.get("/api/keys")
def keys():
    return {"keys": store.public_keys(), "at": store.now()}


@app.post("/api/sync")
def sync(body: dict = Body(...)):
    sent = body.get("receipts", [])
    if not isinstance(sent, list):   # an object or text here gave 500 (4 Dec and before)
        raise HTTPException(400, "receipts must be a list")
    melts = body.get("melts", [])   # a piece settled after melting: the signed melt record (7 Dec)
    if not isinstance(melts, list):
        raise HTTPException(400, "melts must be a list")
    out, melted = [], []
    for r in sent[:200]:
        try:
            out.append(store.ingest(r["payload"], r["sig"], r.get("photos")))
        except Exception as e:  # one bad receipt never blocks the rest, whatever was sent in its place
            p = r.get("payload") if isinstance(r, dict) else None
            out.append({"ok": False, "id": p.get("id") if isinstance(p, dict) else None, "errors": [f"could not read: {e}"]})
    for r in melts[:50]:   # after the receipts, so a melt can settle a receipt sent in the same sync
        try:
            melted.append(store.ingest_melt(r["payload"], r["sig"]))
        except Exception as e:
            p = r.get("payload") if isinstance(r, dict) else None
            melted.append({"ok": False, "id": p.get("id") if isinstance(p, dict) else None, "errors": [f"could not read: {e}"]})
    return {"results": out, "melts": melted, "keys": store.public_keys(), "rate": rates.current()}


def _melt_for(receipt_id: str) -> dict | None:
    """The signed melt record that settled a receipt, checked against its phone's key, for the checker and the owner."""
    m = store.piece_melt(receipt_id)
    if not m:
        return None
    dev = store.device(m["kid"])
    return {"payload": m["payload"], "sig": m["sig"], "status": m["status"], "flags": m["flags"],
            "signature_valid": R.verify(m["payload"], m["sig"], dev["jwk"]),
            "key": {"kid": dev["kid"], "label": dev["label"], "revoked_at": dev["revoked_at"]}}


@app.get("/api/receipt/{ref}")
def public_receipt(ref: str):
    r = store.receipt(ref)
    if not r:
        raise HTTPException(404, "No receipt with that code yet. If it was made offline, it appears after the shop syncs.")
    dev = store.device(r["kid"])
    valid = R.verify(r["payload"], r["sig"], dev["jwk"])
    return {"payload": R.masked(r["payload"]), "sig": r["sig"], "code": r["code"], "synced_at": r["synced_at"],
            "signature_valid": valid, "key": {"kid": dev["kid"], "label": dev["label"], "enrolled_at": dev["enrolled_at"],
                                               "revoked_at": dev["revoked_at"]},
            "shop": store.shop(r["shop"]), "status": r["status"], "melt": _melt_for(r["id"])}


@app.get("/api/sample")
def sample_receipt():
    """A real signed receipt from the demo shop's own phones, for the verifier's jury test. Only theirs: anyone can
    enrol a phone on the public demo and sign a receipt by hand, and the newest clean one, with whatever it said as
    the piece and dated up to a day ahead, was the printout every visitor drew on (4 Dec and before)."""
    for r in store.receipts_signed_by(seed.demo_kids(), limit=50):
        if r["shop"] == seed.SHOP and r["status"] == "confirmed" and not r["flags"]:
            return {"payload": r["payload"], "sig": r["sig"], "code": r["code"]}
    raise HTTPException(404, "no receipts yet")


@app.get("/api/dashboard")
def dashboard(shop: str = seed.SHOP):
    s = store.shop(shop)
    if not s:
        raise HTTPException(404, "no such shop")
    rows = store.receipts(shop, limit=300)
    for r in rows:
        r.pop("sig", None)
    return {"shop": s, "summary": store.summary(shop), "alerts": store.alerts(shop),
            "reviewed": store.reviewed_alerts(shop), "receipts": rows,
            "huid_register": store.huid_register(shop), "devices": store.devices(shop), "rate": rates.current(),
            "melt": store.melt_match(shop), "demo_changes": seed.demo_changes() if shop == seed.SHOP else []}


@app.get("/api/receipts/{ref}/full")
def full_receipt(ref: str):
    r = store.receipt(ref)
    if not r:
        raise HTTPException(404, "no such receipt")
    dev = store.device(r["kid"])
    r["signature_valid"] = R.verify(r["payload"], r["sig"], dev["jwk"])
    r["key"] = {"kid": dev["kid"], "label": dev["label"], "revoked_at": dev["revoked_at"]}
    r["melt"] = _melt_for(r["id"])
    r["melted_in"] = store.melted_in(r["id"])
    if r["melted_in"]:
        r["melted_in"].pop("sig", None)
        r["melted_in"].pop("payload", None)
    return r


@app.post("/api/alerts/{alert_id}/resolve")
def resolve(alert_id: int, body: dict = Body(...)):
    _pin(body)
    try:
        done = store.resolve_alert(alert_id, body.get("note", ""))
    except ValueError as e:
        raise HTTPException(400, str(e))
    if not done:   # it said ok for an alert that doesn't exist or was reviewed already (4 Dec and before)
        raise HTTPException(404, "That alert was already marked reviewed, or doesn't exist")
    return {"ok": True}


@app.post("/api/policy")
def policy(body: dict = Body(...)):
    _pin(body)
    try:
        return store.set_policy(body.get("shop", seed.SHOP), body)
    except KeyError:
        raise HTTPException(404, "no such shop")
    except ValueError as e:
        raise HTTPException(400, str(e))


@app.get("/api/melts")
def melt_book(shop: str = seed.SHOP):
    if not store.shop(shop):
        raise HTTPException(404, "no such shop")
    return store.melt_match(shop)


@app.post("/api/melts")
def record_melt(body: dict = Body(...)):
    """The owner records a melt of the pot. The dashboard sends the bar's weight in mg and purity in bp."""
    _pin(body)
    shop = body.get("shop", seed.SHOP)
    try:
        m = store.record_batch(shop, body.get("bar_mg"), body.get("bar_bp"), body.get("src", "xrf"), body.get("note", ""),
                               staff=body.get("staff") or None, sure=body.get("sure") is True)
    except KeyError:
        raise HTTPException(404, "no such shop")
    except ValueError as e:
        raise HTTPException(400, str(e))
    return {"melt": m, "match": store.melt_match(shop)}


@app.post("/api/melts/{mid}/undo")
def undo_melt(mid: str, body: dict = Body(...)):
    _pin(body)
    if not store.undo_batch(mid):
        raise HTTPException(404, "No melt recorded on the dashboard has that number")
    return {"ok": True}


@app.get("/api/metrics")
def metrics():
    res = store.ROOT / "results"
    p = res / "model_metrics.json"
    out = json.loads(p.read_text(encoding="utf-8")) if p.exists() else {"status": "model not trained yet"}
    for key, name in (("tamper_check", "tamper_check.json"), ("screen_test", "screen_test.json"), ("confidence", "confidence.json"),
                      ("melt_match", "melt_match.json"), ("xrf_real", "xrf_real.json"),
                      ("xrf_whatsapp", "xrf_whatsapp.json"), ("xrf_whatsapp_harder", "xrf_whatsapp_harder.json")):
        if (res / name).exists():
            out[key] = json.loads((res / name).read_text(encoding="utf-8"))
    return JSONResponse(out)


@app.post("/api/demo/reset")
def demo_reset(body: dict = Body(...)):
    _pin(body)
    return seed.seed(reset=True)
