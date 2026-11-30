"""The live demo's stay-awake rule, and the health endpoint used to check that it works."""
import asyncio
import os
import tempfile
from datetime import date

os.environ.setdefault("RASEED_DB", os.path.join(tempfile.mkdtemp(), "test.db"))

from raseed.server import app, health, lifespan, stay_awake_plan  # noqa: E402

RENDER = {"RENDER_EXTERNAL_URL": "https://raseed-dfym.onrender.com/"}


def test_stays_awake_on_render_until_after_the_finale():
    url, until = stay_awake_plan(RENDER, today=date(2026, 12, 1))
    assert url == "https://raseed-dfym.onrender.com/api/health"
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
    assert stay_awake_plan(env, today=date(2027, 1, 5)) == ("https://example.org/api/health", date(2027, 1, 5))


def test_health_reports_uptime_and_that_stay_awake_is_off_here():
    async def start_and_ask():  # run the real startup, as uvicorn would, then answer /api/health
        async with lifespan(app):
            return health()
    r = asyncio.run(start_and_ask())
    assert r["ok"] is True and r["up_for_s"] >= 0 and r["up_since"] > 0
    assert r["stay_awake"] == {"on": False, "until": None}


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
