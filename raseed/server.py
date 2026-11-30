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
  GET  /api/rate                  the day's rate with source and time
  POST /api/devices               enrol a counter phone's public key        {shop, label, staff, jwk}
  POST /api/devices/{kid}/revoke  stop a lost phone signing new receipts    {pin}
  GET  /api/keys                  every enrolled public key, with enrolment and revocation times
  POST /api/sync                  receipts signed on a phone                {receipts: [{payload, sig, photos}]}
  GET  /api/receipt/{ref}         one receipt by id or SMS code, masked for the public
  GET  /api/dashboard             the owner's figures, alerts, receipts, HUID register, phones
  POST /api/alerts/{id}/resolve   {pin, note}
  POST /api/policy                {pin, melting_loss_bp, owner_approval_above_bp}
  GET  /api/metrics               the display reader's measured accuracy
  POST /api/demo/reset            reseed the demo shop                      {pin}
"""
from __future__ import annotations

import json
import mimetypes
import os
from pathlib import Path

from fastapi import Body, FastAPI, HTTPException
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles

from . import rates, seed, store
from . import receipts as R

UI = Path(__file__).parent / "ui"
DEMO_PIN = os.environ.get("RASEED_PIN", "2468")

app = FastAPI(title="Raseed API", version="0.2.0",
              description="Signed, family-confirmed receipts for old-gold exchange. Prototype: every reading is simulated.")


@app.on_event("startup")
def _startup():
    store.db()
    if not store.shops():
        seed.seed(reset=False)


def _pin(body: dict):
    if str(body.get("pin", "")) != DEMO_PIN:
        raise HTTPException(403, "owner PIN needed")


# ------------------------------------------------------------------ pages
# slim Linux images may lack these, and the browser refuses a module or WebAssembly file sent with the wrong type
for _type, _ext in (("application/wasm", ".wasm"), ("text/javascript", ".mjs"), ("application/manifest+json", ".webmanifest")):
    mimetypes.add_type(_type, _ext)
for name in ("app", "verify", "dashboard", "instrument", "shared", "vendor", "landing"):
    (UI / name).mkdir(parents=True, exist_ok=True)
    app.mount(f"/{name}", StaticFiles(directory=UI / name, html=True), name=name)


@app.get("/", include_in_schema=False)
def landing():
    return FileResponse(UI / "landing" / "index.html")


@app.get("/v", include_in_schema=False)
def short_verify():
    return RedirectResponse("/verify/")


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


@app.get("/api/rate")
def rate():
    return rates.current()


@app.post("/api/devices")
def enrol(body: dict = Body(...)):
    try:
        return store.enrol(body.get("shop", seed.SHOP), body.get("label", "Counter phone"), body.get("staff", "Counter 1"),
                           body["jwk"])
    except (KeyError, ValueError) as e:
        raise HTTPException(400, f"bad key: {e}")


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
    out = []
    for r in body.get("receipts", [])[:200]:
        try:
            out.append(store.ingest(r["payload"], r["sig"], r.get("photos")))
        except Exception as e:  # one bad receipt never blocks the rest
            out.append({"ok": False, "id": (r.get("payload") or {}).get("id"), "errors": [f"could not read: {e}"]})
    return {"results": out, "keys": store.public_keys(), "rate": rates.current()}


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
            "shop": store.shop(r["shop"]), "status": r["status"]}


@app.get("/api/sample")
def sample_receipt():
    """A real signed receipt from the demo shop, for the verifier's tamper test."""
    for r in store.receipts(seed.SHOP, limit=50):
        if r["status"] == "confirmed" and not r["flags"]:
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
    return {"shop": s, "summary": store.summary(shop), "alerts": store.alerts(shop), "receipts": rows,
            "huid_register": store.huid_register(shop), "devices": store.devices(shop), "rate": rates.current()}


@app.get("/api/receipts/{ref}/full")
def full_receipt(ref: str):
    r = store.receipt(ref)
    if not r:
        raise HTTPException(404, "no such receipt")
    dev = store.device(r["kid"])
    r["signature_valid"] = R.verify(r["payload"], r["sig"], dev["jwk"])
    r["key"] = {"kid": dev["kid"], "label": dev["label"], "revoked_at": dev["revoked_at"]}
    return r


@app.post("/api/alerts/{alert_id}/resolve")
def resolve(alert_id: int, body: dict = Body(...)):
    _pin(body)
    store.resolve_alert(alert_id, body.get("note", ""))
    return {"ok": True}


@app.post("/api/policy")
def policy(body: dict = Body(...)):
    _pin(body)
    return store.set_policy(body.get("shop", seed.SHOP), body)


@app.get("/api/metrics")
def metrics():
    p, t = store.ROOT / "results" / "model_metrics.json", store.ROOT / "results" / "tamper_check.json"
    out = json.loads(p.read_text()) if p.exists() else {"status": "model not trained yet"}
    if t.exists():
        out["tamper_check"] = json.loads(t.read_text())
    return JSONResponse(out)


@app.post("/api/demo/reset")
def demo_reset(body: dict = Body(...)):
    _pin(body)
    return seed.seed(reset=True)
