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
