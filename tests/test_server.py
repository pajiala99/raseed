"""The live demo's stay-awake rule, and the health endpoint used to check that it works."""
import asyncio
import os
import tempfile
from datetime import date
from pathlib import Path

os.environ.setdefault("RASEED_DB", os.path.join(tempfile.mkdtemp(), "test.db"))

from raseed.server import app, health, lifespan, stay_awake_plan  # noqa: E402

RENDER = {"RENDER_EXTERNAL_URL": "https://raseed-dfym.onrender.com/"}


def test_stays_awake_on_render_until_after_the_finale():
    url, until = stay_awake_plan(RENDER, today=date(2026, 12, 1))
    assert url == "https://raseed-dfym.onrender.com/api/health?wake=self"   # counted as the server's own visit
    assert until == date(2026, 12, 28)
    assert stay_awake_plan(RENDER, today=date(2026, 12, 28))[0]


def test_sleeps_again_after_the_finale():
    assert stay_awake_plan(RENDER, today=date(2026, 12, 29)) == ("", None)


def test_never_runs_locally_or_when_switched_off():
    assert stay_awake_plan({}, today=date(2026, 12, 1)) == ("", None)
    assert stay_awake_plan({"RASEED_PUBLIC_URL": "http://localhost:8780"}, today=date(2026, 12, 1)) == ("", None)
    assert stay_awake_plan({**RENDER, "RASEED_STAY_AWAKE_UNTIL": "off"}, today=date(2026, 12, 1)) == ("", None)


def test_own_address_and_end_date_can_be_set():
    env = {"RASEED_PUBLIC_URL": "https://example.org", "RASEED_STAY_AWAKE_UNTIL": "2027-01-05"}
    assert stay_awake_plan(env, today=date(2027, 1, 5)) == ("https://example.org/api/health?wake=self", date(2027, 1, 5))


def test_health_reports_uptime_and_that_stay_awake_is_off_here():
    async def start_and_ask():  # run the real startup, as uvicorn would, then answer /api/health
        async with lifespan(app):
            return health()
    r = asyncio.run(start_and_ask())
    assert r["ok"] is True and r["up_for_s"] >= 0 and r["up_since"] > 0
    w = r["stay_awake"]
    assert w["on"] is False and w["until"] is None and w["every_s"] == 300
    assert set(w["visits"]) == {"self", "github"} and w["missed"] >= 0


def test_health_counts_the_visits_that_keep_it_awake_by_who_sent_them():
    """The server's own visit every 5 minutes says ?wake=self, GitHub's backup schedule ?wake=github (11 Dec: asked
    for "a counter of waking it up"). A plain visit, or one naming anyone else, isn't counted."""
    import json

    before = json.loads(_get("/api/health", with_body=True)[2])["stay_awake"]["visits"]
    for q in ("wake=self", "wake=github", "wake=github", "wake=someone", ""):
        assert _get("/api/health" + (f"?{q}" if q else ""))[0] == 200
    w = json.loads(_get("/api/health", with_body=True)[2])["stay_awake"]
    assert w["visits"] == {"self": before["self"] + 1, "github": before["github"] + 2}
    assert w["last_visit"] > 0


def test_a_keep_awake_visit_that_fails_is_counted_as_missed(monkeypatch):
    from raseed import server

    def unreachable(url):
        raise OSError("no route to host")

    monkeypatch.setattr(server, "_visit", unreachable)
    before = server.WAKE["missed"]
    assert server._wake_visit("https://raseed-dfym.onrender.com/api/health?wake=self") is False
    assert server.WAKE["missed"] == before + 1
    monkeypatch.setattr(server, "_visit", lambda url: 200)
    assert server._wake_visit("https://raseed-dfym.onrender.com/api/health?wake=self") is True
    assert server.WAKE["missed"] == before + 1


def test_demo_shop_keeps_trading_without_breaking_its_chains():
    from datetime import datetime, timedelta

    from raseed import receipts as R
    from raseed import seed, store

    seed.seed(reset=True)
    alarms = lambda: {a["ref"] for a in store.alerts(seed.SHOP) if a["kind"] in ("numbering_gap", "chain_break")}  # noqa: E731
    before = alarms()
    later = datetime.now(store.IST).replace(hour=20, minute=0, second=0, microsecond=0) + timedelta(days=3)
    assert seed.top_up(now=later) >= 4 * 3          # at least four exchanges on each of the three days that passed
    assert seed.top_up(now=later) == 0              # asking again makes nothing twice
    assert alarms() == before                       # numbering and chains continue cleanly
    for d in store.devices(seed.SHOP):
        rows = store.db().execute("select seq, prev, hash from receipts where kid=? order by seq", (d["kid"],)).fetchall()
        assert all(b["prev"] == a["hash"] for a, b in zip(rows, rows[1:]))
    newest = store.receipts(seed.SHOP, limit=1)[0]
    assert 10 <= R.parse_ts(newest["ts"]).hour <= 19   # in shop hours

    counter2 = next(d for d in store.devices(seed.SHOP) if d["staff"] == "Counter 2")
    store.revoke(counter2["kid"])
    assert seed.top_up(now=later + timedelta(days=2)) > 0
    assert store.receipts(seed.SHOP, limit=1)[0]["staff"] == "Counter 1"   # a revoked phone signs nothing


def test_demo_shop_labels_made_up_rates_and_takes_the_servers_ibja_rate():
    """The demo shop's made-up rates were labelled "IBJA 999 AM" every day, weekends included, when IBJA publishes
    none (5 Dec). The seeded history now says it is a sample; the exchanges added as the day goes on take the server's
    live IBJA rate, with its own name and time, when it was read before the exchange and at most 6 hours earlier."""
    from datetime import datetime, timedelta

    from raseed import receipts as R
    from raseed import seed, store

    seed.seed(reset=True)
    assert {r["payload"]["rate"]["src"] for r in store.receipts(seed.SHOP)} == {seed.SAMPLE_RATE_SRC}
    day = (datetime.now(store.IST) + timedelta(days=1)).date()
    first = seed.shop_day(day)[0]
    read = first - timedelta(minutes=1)
    live = {"g24_paise": 1257470, "src": "IBJA 999 PM, 4 Dec 2026 (ibjarates.com)", "at": read.isoformat(), "live": True}
    end = datetime(day.year, day.month, day.day, 20, 0, tzinfo=store.IST)
    assert seed.top_up(now=end, rate=live) > 0
    used = 0
    for r in store.receipts(seed.SHOP, limit=40):
        t, rate = R.parse_ts(r["ts"]), r["payload"]["rate"]
        if read <= t <= read + timedelta(hours=6):
            assert (rate["src"], rate["g24_paise"], rate["at"]) == (live["src"], 1257470, live["at"])
            used += 1
        else:
            assert rate["src"] == seed.SAMPLE_RATE_SRC
    assert used >= 1
    # a sample rate the server serves before it has read IBJA is never signed as IBJA's
    assert seed.top_up(now=end + timedelta(days=1), rate={**live, "at": end.isoformat(), "live": False}) > 0
    assert store.receipts(seed.SHOP, limit=1)[0]["payload"]["rate"]["src"] == seed.SAMPLE_RATE_SRC


def test_the_dashboard_says_when_an_earlier_visitor_changed_the_demo():
    """The two-minute test invites marking alerts reviewed and revoking Counter 2, after which the next judge found
    "Nothing open" and one phone signing (4-5 Dec). The dashboard now names what changed and offers the reset."""
    import json

    from raseed import seed, store

    seed.seed(reset=True)
    assert seed.demo_changes() == []
    alerts = store.alerts(seed.SHOP)
    for a in alerts[:2]:
        assert store.resolve_alert(a["id"], "checked")
    counter2 = next(d for d in store.devices(seed.SHOP) if d["staff"] == "Counter 2")
    store.revoke(counter2["kid"])
    store.set_policy(seed.SHOP, {"melting_loss_bp": 150})
    assert seed.demo_changes() == ["2 alerts marked reviewed", "Counter 2's phone revoked", "the posted policy edited"]
    status, _, body = _get("/api/dashboard", with_body=True)
    assert status == 200 and json.loads(body)["demo_changes"] == seed.demo_changes()
    seed.seed(reset=True)
    assert seed.demo_changes() == []


def _get(path: str, with_body: bool = False):
    """One GET straight through the ASGI app (no HTTP client needed): returns (status, headers), and the body if asked."""
    route, _, query = path.partition("?")

    async def run():
        sent, done, asked = [], asyncio.Event(), []

        async def receive():   # the request once, then a client that stays until the response ends
            if not asked:
                asked.append(1)
                return {"type": "http.request", "body": b"", "more_body": False}
            await done.wait()
            return {"type": "http.disconnect"}

        async def send(message):
            sent.append(message)
            if message["type"] == "http.response.body" and not message.get("more_body"):
                done.set()

        scope = {"type": "http", "asgi": {"version": "3.0"}, "http_version": "1.1", "method": "GET", "scheme": "http",
                 "path": route, "raw_path": route.encode(), "query_string": query.encode(), "headers": [(b"host", b"test")],
                 "server": ("test", 80), "client": ("127.0.0.1", 1), "root_path": ""}
        await app(scope, receive, send)
        start = next(m for m in sent if m["type"] == "http.response.start")
        status, headers = start["status"], {k.decode().lower(): v.decode() for k, v in start["headers"]}
        body = b"".join(m.get("body", b"") for m in sent if m["type"] == "http.response.body")
        return (status, headers, body) if with_body else (status, headers)
    return asyncio.run(run())


def test_crawlers_and_agents_find_the_pages():
    status, headers, body = _get("/robots.txt", with_body=True)
    assert status == 200 and headers["content-type"].startswith("text/plain")
    assert b"Allow: /api/metrics" in body and b"Disallow: /api/" in body and b"/sitemap.xml" in body
    status, headers, body = _get("/sitemap.xml", with_body=True)
    assert status == 200 and headers["content-type"].startswith("application/xml")
    for page in (b"/app/</loc>", b"/verify/</loc>", b"/dashboard/</loc>", b"/instrument/</loc>"):
        assert page in body
    status, _, body = _get("/llms.txt", with_body=True)
    text = body.decode()
    assert status == 200 and text.startswith("# Raseed\n") and "/verify/)" in text and "{base}" not in text
    status, headers = _get("/favicon.ico")
    assert status == 301 and headers["location"] == "/app/icon-192.png"


def test_every_answer_says_never_guess_its_type_and_keep_paths_to_this_site():
    for path in ("/", "/app/app.js", "/api/health", "/landing/og.jpg", "/no-such-page"):
        _, headers = _get(path)
        assert headers["x-content-type-options"] == "nosniff", path
        assert headers["referrer-policy"] == "strict-origin-when-cross-origin", path


def test_a_shared_link_to_the_demo_shows_a_preview():
    """11 Dec: the demo's link pasted in a chat showed the page's title and nothing else. The landing page now names a
    1200 x 630 picture of its opening at the live demo's address, small enough for chat apps to show."""
    import re

    _, _, body = _get("/", with_body=True)
    html = body.decode()
    tags = dict(re.findall(r'<meta (?:property|name)="((?:og|twitter):[a-z:_]+)" content="([^"]*)">', html))
    assert tags["og:title"] == re.search(r"<title>([^<]*)</title>", html).group(1)
    assert tags["og:description"] == re.search(r'<meta name="description" content="([^"]*)">', html).group(1)
    assert tags["og:url"] == "https://raseed-dfym.onrender.com/" and tags["twitter:card"] == "summary_large_image"
    assert tags["og:image"] == "https://raseed-dfym.onrender.com/landing/og.jpg" and tags["og:image:alt"]
    status, headers, jpg = _get("/landing/og.jpg", with_body=True)
    assert status == 200 and headers["content-type"] == "image/jpeg" and len(jpg) < 300_000
    i = 2   # the size, from the JPEG's frame header (CI has no imaging library)
    while jpg[i + 1] not in (0xC0, 0xC1, 0xC2):
        i += 2 + int.from_bytes(jpg[i + 2:i + 4], "big")
    size = int.from_bytes(jpg[i + 7:i + 9], "big"), int.from_bytes(jpg[i + 5:i + 7], "big")
    assert size == (int(tags["og:image:width"]), int(tags["og:image:height"])) == (1200, 630)


def test_pages_and_scripts_are_rechecked_so_a_deploy_never_mixes_versions():
    for path in ("/shared/core.js", "/dashboard/", "/verify/", "/app/app.js", "/app/model/reader_int8.onnx"):
        status, headers = _get(path)
        assert status == 200 and headers["cache-control"] == "no-cache", path
    status, headers = _get("/vendor/qrcode.js")
    assert status == 200 and headers["cache-control"] == "public, max-age=86400"
    status, headers = _get("/api/health")
    assert status == 200 and "cache-control" not in headers


def test_a_posted_policy_must_be_a_sensible_percentage():
    import pytest

    from raseed import seed, store

    store.upsert_shop(seed.SHOP, "Demo Jewellers", "Mandya")
    for bad in (-400, 5000, "2.5", None, float("nan"), True):
        with pytest.raises(ValueError):
            store.set_policy(seed.SHOP, {"melting_loss_bp": bad})
    assert store.set_policy(seed.SHOP, {"melting_loss_bp": 250, "owner_approval_above_bp": 250})["melting_loss_bp"] == 250
    assert store.set_policy(seed.SHOP, {"melting_loss_bp": 200, "unknown": -1})["melting_loss_bp"] == 200
    assert store.set_policy(seed.SHOP, {"owner_approval_above_bp": 200})["owner_approval_above_bp"] == 200


def test_owner_approval_starts_at_or_above_the_posted_rate():
    """Posted 2.5% with approval above 2%: every exchange at the posted rate was signed with no approval asked (the
    counter app asks only when the cut is changed) and then flagged "cut above the posted policy without owner
    approval" (4 Dec and before)."""
    import pytest

    from raseed import seed, store

    store.upsert_shop(seed.SHOP, "Demo Jewellers", "Mandya")
    store.set_policy(seed.SHOP, {"melting_loss_bp": 200, "owner_approval_above_bp": 200})
    with pytest.raises(ValueError, match="at or above the posted melting loss"):
        store.set_policy(seed.SHOP, {"melting_loss_bp": 250, "owner_approval_above_bp": 200})
    with pytest.raises(ValueError, match="at or above the posted melting loss"):
        store.set_policy(seed.SHOP, {"melting_loss_bp": 250})   # the approval threshold left at 2%
    assert store.shop(seed.SHOP)["policy"]["melting_loss_bp"] == 200   # a refused policy changes nothing
    assert store.set_policy(seed.SHOP, {"melting_loss_bp": 250, "owner_approval_above_bp": 300})["owner_approval_above_bp"] == 300
    store.set_policy(seed.SHOP, {"melting_loss_bp": 200, "owner_approval_above_bp": 200})


def test_a_receipt_code_is_found_however_the_family_types_it():
    from raseed import seed, store

    seed.seed(reset=True)
    r = store.receipts(seed.SHOP, limit=1)[0]
    code = r["code"]
    for typed in (code, code.lower(), code.replace("-", ""), f" {code[:4]} {code[5:]} ", r["id"].lower()):
        assert store.receipt(typed)["id"] == r["id"], typed
    assert store.receipt("ZZZZ-ZZZZ") is None


def test_the_jury_test_prints_a_receipt_from_the_demo_shops_own_phones():
    """Anyone can enrol a phone on the public demo and sign a receipt by hand. The jury test printed the newest clean
    receipt from any phone, so a visitor's, with whatever it said as the piece and dated up to a day ahead, was the
    printout every judge drew on (4 Dec and before)."""
    from datetime import datetime, timedelta

    from cryptography.hazmat.primitives.asymmetric import ec

    from raseed import receipts as R
    from raseed import seed, store
    from raseed.server import sample_receipt

    seed.seed(reset=True)
    key = ec.generate_private_key(ec.SECP256R1())
    kid = store.enrol(seed.SHOP, "Visitor phone", "Counter 1", R.jwk_of(key))["kid"]
    ts = (datetime.now(store.IST) + timedelta(hours=20)).replace(microsecond=0).isoformat()
    p = seed.build_payload(kid=kid, shop=seed.SHOP, seq=1, prev=R.ZERO, ts=ts, staff="Counter 1", desc="Visitor's text",
                           huid="", hallmark="22K916", hallmark_bp=9160, gross_mg=10000, stones_mg=0, meter_bp=9150,
                           rate_paise=1240060, rate_src="IBJA 999 AM", rate_at=ts, cut_bp=200)
    assert store.ingest(p, R.sign(p, key)) | {"code": None} == {"ok": True, "id": p["id"], "code": None, "flags": [],
                                                                  "errors": []}
    assert store.receipts(seed.SHOP, limit=1)[0]["kid"] == kid   # the newest clean receipt in the shop is the visitor's
    s = sample_receipt()
    assert s["payload"]["kid"] in seed.demo_kids() and s["payload"]["item"]["desc"] != "Visitor's text"
    assert R.verify(s["payload"], s["sig"], store.device(s["payload"]["kid"])["jwk"])


def test_a_different_receipt_with_a_number_already_kept_is_refused_not_called_synced():
    """A counter app that signed two receipts with one number (a double tap, sw v42 and before) sent both. The server
    kept the first and answered the second "ok, already synced" with the second's own code, so the phone marked it
    synced and showed the family a code the server never kept (4 Dec and before). The same receipt sent again (a
    retry, a re-enrolled phone) is still ok. Another one with that number, even the same figures signed again, is
    refused with the code that was kept, and the owner gets an alert."""
    from cryptography.hazmat.primitives.asymmetric import ec

    from raseed import receipts as R
    from raseed import seed, store

    seed.seed(reset=True)
    key = ec.generate_private_key(ec.SECP256R1())
    kid = store.enrol(seed.SHOP, "Double-tap phone", "Counter 1", R.jwk_of(key))["kid"]
    ts = "2026-12-04T11:00:00+05:30"

    def payload(gross_mg):
        return seed.build_payload(kid=kid, shop=seed.SHOP, seq=1, prev=R.ZERO, ts=ts, staff="Counter 1", desc="Chain",
                                  huid="", hallmark="22K916", hallmark_bp=9160, gross_mg=gross_mg, stones_mg=0,
                                  meter_bp=9150, rate_paise=1240060, rate_src="IBJA 999 AM", rate_at=ts, cut_bp=200)

    first = payload(10000)
    sig = R.sign(first, key)
    kept = store.ingest(first, sig)
    assert kept["ok"] and kept["flags"] == []
    assert store.ingest(first, sig) == {"ok": True, "id": kept["id"], "code": kept["code"], "flags": ["already synced"]}
    for p in (first, payload(10010)):   # the same figures signed a second time, and a different weight
        second = store.ingest(p, R.sign(p, key))
        assert second["ok"] is False and second["id"] == kept["id"]
        assert second["errors"] == [f"another receipt numbered {kept['id']} is already on the server (code "
                                    f"{kept['code']}): this one was not kept"]
    assert store.receipt(kept["id"])["code"] == kept["code"]   # the first stays
    titles = [a["title"] for a in store.alerts(seed.SHOP) if a["kind"] == "chain_break" and a["ref"] == kept["id"]]
    assert titles == [f"Two receipts numbered {kept['id']}"]


def _post(path: str, body: bytes, declared: int | None = None, forwarded_for: str | None = None):
    """One POST straight through the ASGI app: returns the status."""
    async def run():
        sent, asked = [], []

        async def receive():
            if not asked:
                asked.append(1)
                return {"type": "http.request", "body": body, "more_body": False}
            await asyncio.sleep(3600)

        async def send(message):
            sent.append(message)

        headers = [(b"host", b"test"), (b"content-type", b"application/json"),
                   (b"content-length", str(len(body) if declared is None else declared).encode())]
        if forwarded_for:
            headers.append((b"x-forwarded-for", forwarded_for.encode()))
        scope = {"type": "http", "asgi": {"version": "3.0"}, "http_version": "1.1", "method": "POST", "scheme": "http",
                 "path": path, "raw_path": path.encode(), "query_string": b"", "headers": headers,
                 "server": ("test", 80), "client": ("127.0.0.1", 1), "root_path": ""}
        await app(scope, receive, send)
        return next(m for m in sent if m["type"] == "http.response.start")["status"]
    return asyncio.run(run())


def test_a_huge_request_is_refused_before_it_is_read():
    assert _post("/api/sync", b'{"receipts": []}', declared=30_000_000) == 413
    assert _post("/api/devices", b"{}") == 400   # read and refused for what it says (no key), not for its size


def test_a_phone_enrols_only_with_one_line_of_text_a_real_shop_and_a_public_key():
    """Anyone can enrol on the public demo. A label sent as an object, a staff name as a list or a key as text gave
    500; a 1 MB label, a label of several lines and an unknown shop were stored, and every counter app and checker
    downloads every phone's label and key at each sync (4 Dec and before)."""
    import json

    from cryptography.hazmat.primitives.asymmetric import ec

    from raseed import receipts as R
    from raseed import seed, store

    store.upsert_shop(seed.SHOP, "Demo Jewellers", "Mandya")

    def body(**kw):
        jwk = R.jwk_of(ec.generate_private_key(ec.SECP256R1()))
        return json.dumps({"shop": seed.SHOP, "label": "Counter phone (Counter 1)", "staff": "Counter 1", "jwk": jwk,
                           **kw}).encode()

    for bad in (dict(label={"a": 1}), dict(staff=["Counter 1"]), dict(jwk="abc"), dict(jwk={"kty": "EC", "x": 1}),
                dict(label="x" * 1_000_000), dict(label=""), dict(staff="   "), dict(label="Counter\nphone"),
                dict(shop="no-such-shop"), dict(shop=["S"])):
        assert _post("/api/devices", body(**bad), forwarded_for="203.0.113.20") == 400, list(bad)
    assert _post("/api/devices", body(label="काउंटर फ़ोन (Counter 1)"), forwarded_for="203.0.113.20") == 200

    key = ec.generate_private_key(ec.SECP256R1())
    sent = {**R.jwk_of(key), "d": "not for publishing", "junk": "x" * 5000}
    kid = store.enrol(seed.SHOP, "Counter phone (Counter 2)", "Counter 2", sent)["kid"]
    assert store.device(kid)["jwk"] == R.jwk_of(key)   # only the public coordinates are kept and published
    assert next(k for k in store.public_keys() if k["kid"] == kid)["jwk"] == R.jwk_of(key)


def test_a_sync_of_something_that_is_not_receipts_is_refused_not_a_server_error():
    """Receipts sent as an object or as text, or a receipt that is a number, a list or text without a signature, gave
    500 (4 Dec and before). Each bad receipt is now answered on its own, and the rest still sync."""
    import json

    for receipts, status in (({"a": 1}, 400), ("abc", 400), ([1], 200), ([[1, 2]], 200), ([{"payload": "x"}], 200),
                             ([{"payload": {"id": "RS-X"}}], 200), ([], 200)):
        assert _post("/api/sync", json.dumps({"receipts": receipts}).encode(), forwarded_for="203.0.113.21") == status, receipts


def test_marking_an_alert_reviewed_says_what_went_wrong():
    import json

    from raseed.server import DEMO_PIN

    assert _post("/api/alerts/999999999/resolve", json.dumps({"pin": DEMO_PIN, "note": "x"}).encode(),
                 forwarded_for="203.0.113.22") == 404   # no open alert with that number: it said ok
    assert _post("/api/alerts/1/resolve", json.dumps({"pin": DEMO_PIN, "note": "x" * 201}).encode(),
                 forwarded_for="203.0.113.22") == 400
    assert _post("/api/alerts/1/resolve", json.dumps({"pin": "0000", "note": "x"}).encode(),
                 forwarded_for="203.0.113.22") == 403


def test_one_address_cannot_flood_the_demo_with_writes():
    limiter = next(m for m in app.user_middleware if m.cls.__name__ == "WriteLimit")
    assert limiter.kwargs == {} and limiter.cls.__init__.__defaults__ == (60,)
    statuses = [_post("/api/devices", b"{}", forwarded_for="203.0.113.9, 10.0.0.1") for _ in range(61)]
    assert statuses[:60] == [400] * 60   # read and refused for what they say (no key)
    assert statuses[60] == 429            # the 61st write in a minute is turned away
    assert _post("/api/devices", b"{}", forwarded_for="203.0.113.10") == 400   # another address is unaffected


def test_a_full_demo_takes_no_more_receipts_but_still_resets(monkeypatch):
    """A script past WriteLimit could fill the free instance's disk with signed receipts and photos (HANDOFF's open
    idea since 4 Dec). Past the cap, syncs, new phones and melts get 507; the owner's other writes and the reset don't."""
    from raseed import store
    cap = next(m for m in app.user_middleware if m.cls.__name__ == "StorageCap")
    assert cap.kwargs == {} and cap.cls.GROWS == {"/api/sync", "/api/devices", "/api/melts"}
    monkeypatch.setattr(store, "db_bytes", lambda: 10 ** 12)
    for i, path in enumerate(["/api/sync", "/api/devices", "/api/melts"]):
        assert _post(path, b'{"receipts": []}', forwarded_for=f"198.51.100.{i + 1}") == 507
    assert _post("/api/policy", b"{}", forwarded_for="198.51.100.20") != 507
    assert _post("/api/demo/reset", b'{"pin": "0000"}', forwarded_for="198.51.100.21") != 507
    server = (Path(__file__).resolve().parent.parent / "raseed/server.py").read_text(encoding="utf-8")
    assert '"the demo is full. Reset it on the dashboard\'s Settings page."' in server   # after "Couldn't set up this phone: "
    monkeypatch.setattr(store, "db_bytes", lambda: 0)
    assert _post("/api/devices", b"{}", forwarded_for="198.51.100.22") == 400   # under the cap: read as before


def test_many_phones_at_once_never_break_the_database():
    """The server's worker threads share one SQLite connection. With reads unlocked beside writes, 20 phones syncing
    while 10 readers loaded the dashboard got 129 errors in 170 requests (sqlite3.InterfaceError, garbled rows)."""
    import threading

    from cryptography.hazmat.primitives.asymmetric import ec

    from raseed import receipts as R
    from raseed import seed, store

    store.upsert_shop(seed.SHOP, "Demo Jewellers", "Mandya")
    errors = []

    def phone(n):
        try:
            key = ec.generate_private_key(ec.SECP256R1())
            kid = store.enrol(seed.SHOP, f"Thread phone {n}", "Counter 1", R.jwk_of(key))["kid"]
            prev = R.ZERO
            for seq in range(1, 6):
                p = seed.build_payload(kid=kid, shop=seed.SHOP, seq=seq, prev=prev, ts=f"2026-12-01T1{seq}:0{n % 10}:00+05:30",
                                       staff="Counter 1", desc="Chain", huid="", hallmark="22K916", hallmark_bp=9160,
                                       gross_mg=10000 + n * 10 + seq, stones_mg=0, meter_bp=9150, rate_paise=1240060,
                                       rate_src="IBJA 999 AM", rate_at="2026-12-01T11:30:00+05:30", cut_bp=200)
                out = store.ingest(p, R.sign(p, key))
                assert out["ok"], out
                prev = R.digest(p)
                store.devices(seed.SHOP), store.public_keys(), store.receipts(seed.SHOP, limit=50), store.summary(seed.SHOP)
                assert store.receipt(out["code"])["id"] == p["id"]
        except Exception as e:   # noqa: BLE001 - every failure in a thread is collected and reported below
            errors.append(repr(e))

    threads = [threading.Thread(target=phone, args=(n,)) for n in range(12)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert errors == []


def test_the_rate_never_waits_on_ibja_and_a_failed_refresh_keeps_the_last_real_rate(monkeypatch):
    from raseed import rates

    clock, calls, ibja_up = [1_000_000.0], [], [False]
    live = {"g24_paise": 1240060, "src": "IBJA 999 AM (ibjarates.com)", "at": "2026-12-01T12:00:00+05:30", "live": True}

    def fetch():
        calls.append(clock[0])
        if not ibja_up[0]:
            raise OSError("ibjarates.com unreachable")
        return dict(live)

    monkeypatch.setattr(rates, "_cache", {"t": 0.0, "rate": None, "failed_t": 0.0})
    monkeypatch.setattr(rates, "fetch_ibja", fetch)
    monkeypatch.setattr(rates, "_clock", lambda: clock[0])
    monkeypatch.setattr(rates, "_spawn", lambda fn: fn())   # the background refresh, run inline here

    assert rates.current() == rates.SAMPLE and len(calls) == 1          # never reached IBJA: the labelled sample
    assert rates.current() == rates.SAMPLE and len(calls) == 1          # and no hammering it within 2 minutes
    clock[0] += 121
    ibja_up[0] = True
    assert rates.current() == live and len(calls) == 2                  # IBJA back: the real rate replaces the sample
    clock[0] += 600
    assert rates.current() == live and len(calls) == 2                  # fresh for 30 minutes: no fetch at all
    clock[0] += 1800
    ibja_up[0] = False
    assert rates.current() == live and len(calls) == 3                  # a failed refresh keeps the last real rate
    assert rates.current() == live and len(calls) == 3                  # and waits 2 minutes before trying again
    clock[0] += 121
    assert rates.current() == live and len(calls) == 4



def test_alerts_name_the_piece_and_the_counter_not_a_receipt_number():
    """A first-time visitor read "Re-test requested on RS-K8EZ7FBZ-000014" and "Missing receipt 9 from Counter phone
    2" on Today and couldn't tell what either was about (10 Dec). An alert's title now names the piece and the counter;
    the receipt it is about is one click away."""
    from raseed import seed, store

    seed.seed(reset=True)
    titles = {a["kind"]: a["title"] for a in store.alerts(seed.SHOP)}
    assert titles["dispute"].startswith("Family asked for a re-test: ") and " from Counter " in titles["dispute"]
    assert titles["numbering_gap"] == "Counter 2's phone: receipt 9 never arrived"
    assert not any("RS-" in t for k, t in titles.items() if k in ("dispute", "numbering_gap", "expert_check", "cash_limit"))
    # a repeated HUID names both pieces and who bought them; it listed two receipt ids and the shop's id (11 Dec)
    huid = next(a["detail"] for a in store.alerts(seed.SHOP) if a["kind"] == "repeated_huid")
    assert huid.startswith("Two different pieces carry it: ") and " from Counter " in huid
    assert "RS-" not in huid and seed.SHOP not in huid
    assert all(h["staff"].startswith("Counter ") for h in store.huid_register(seed.SHOP))
