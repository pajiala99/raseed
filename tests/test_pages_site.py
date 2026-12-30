"""The copy of the site on GitHub Pages (tools/build_pages.py): every address under /raseed/ and there, the browser's own
server on the pages that need one, no promise of a shared server, and never a made-up rate."""
import importlib.util
import json
import os
import re
import shutil
import tempfile
from datetime import datetime
from pathlib import Path

import pytest

os.environ.setdefault("RASEED_DB", os.path.join(tempfile.mkdtemp(), "test.db"))
ROOT = Path(__file__).resolve().parents[1]
_spec = importlib.util.spec_from_file_location("build_pages", ROOT / "tools" / "build_pages.py")
pages = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(pages)
RATE = {"g24_paise": 1318050, "src": "IBJA 999 AM (ibjarates.com)", "at": "2026-12-30T12:20:00+05:30", "live": True}


@pytest.fixture(scope="module")
def site(tmp_path_factory):
    return pages.build(tmp_path_factory.mktemp("pages") / "raseed", RATE)


def test_every_address_the_pages_name_is_there_and_under_raseed(site, tmp_path):
    assert pages.missing(site) == []
    broken = shutil.copytree(site, tmp_path / "raseed")   # and the check does notice
    (broken / "shared" / "core.js").unlink()
    with (broken / "collect" / "index.html").open("a", encoding="utf-8") as f:
        f.write('<a href="/">Overview</a><script>fetch("/raseed/api/keys")</script>')
    said = "\n".join(pages.missing(broken))
    assert "/raseed/shared/core.js is not in the build" in said and 'href="/" is outside' in said and "collect/index.html: calls /api/" in said


def test_the_pages_that_ask_the_server_load_the_browsers_own_first(site):
    for name in ("index.html", "app/index.html", "verify/index.html", "dashboard/index.html"):
        html = (site / name).read_text(encoding="utf-8")
        assert re.search(r"<script[^>]*>", html).group(0) == '<script src="/raseed/local/boot.js">', name
    boot = (site / "local" / "boot.js").read_text(encoding="utf-8")
    assert 'api = "/raseed/api/", local = "/raseed/local/"' in boot


def test_no_page_promises_one_server_for_everyone(site):
    """A receipt made in one browser can't be opened in another here: the pages that said it could now say so."""
    text = {f: (site / f).read_text(encoding="utf-8") for f in ("index.html", "verify/index.html", "dashboard/index.html", "shared/core.js", "local/server.js", "app/app.js")}
    for said in ("on any phone.", "an earlier visitor", "appears here after the shop's phone syncs", "when the server can reach it", "is not on the server yet", "server had restarted: this"):
        assert not any(said in t for t in text.values()), said
    assert "each phone or laptop has its own demo shop" in text["index.html"] and "opens in the browser that made it" in text["verify/index.html"]
    assert "This copy of the demo has no shared server" in text["local/server.js"]


def test_the_counter_apps_offline_copy_is_renewed_by_a_change_and_not_by_the_rate(site, tmp_path):
    sw = (site / "app" / "sw.js").read_text(encoding="utf-8")
    shell = json.loads(re.search(r"const SHELL = (\[.*?\]);", sw, re.S).group(1))
    assert len(shell) == 20 and all((site / p.removeprefix("/raseed/") / ("index.html" if p.endswith("/") else "")).is_file() for p in shell)
    assert {f"/raseed/local/{f.name}" for f in (site / "local").iterdir()} <= set(shell)
    name = re.search(r'const CACHE = "(raseed-[0-9a-f]{12})";', sw).group(1)
    again = pages.build(tmp_path / "raseed", {**RATE, "g24_paise": 1})
    assert name in (again / "app" / "sw.js").read_text(encoding="utf-8") and json.loads((again / "api" / "rate.json").read_text())["g24_paise"] == 1
    # other sites share the address pajiala99.github.io: only Raseed's own older caches are cleared
    assert 'k.startsWith("raseed-") && k !== CACHE' in sw


def test_the_measured_results_and_the_lists_for_crawlers_come_with_it(site):
    assert json.loads((site / "api" / "metrics.json").read_text())["synthetic_validation"]
    assert "<loc>https://pajiala99.github.io/raseed/verify/</loc>" in (site / "sitemap.xml").read_text()
    llms = (site / "llms.txt").read_text(encoding="utf-8")
    assert "https://pajiala99.github.io/raseed/api/metrics.json)" in llms and "{base}" not in llms


def test_a_rate_that_cant_be_read_is_never_made_up_and_a_new_one_is_published(monkeypatch):
    def down(*a, **k):
        raise OSError("no route to host")
    monkeypatch.setattr(pages.rates, "fetch_ibja", down)
    earlier = {**RATE, "at": "2026-12-30T08:10:00+05:30"}
    monkeypatch.setattr(pages.urllib.request, "urlopen", lambda url, timeout: open(_written(earlier), "rb"))
    assert pages.day_rate() == earlier                          # the one already on the site, with its own time
    monkeypatch.setattr(pages.urllib.request, "urlopen", down)
    assert pages.day_rate() == pages.rates.SAMPLE and pages.day_rate()["live"] is False
    # the hourly run publishes for a new rate or a check three hours old, and leaves the site alone otherwise
    now = datetime.fromisoformat("2026-12-30T14:00:00+05:30")
    assert pages.due(RATE, RATE, now) == "" == pages.due(RATE, None, now)
    assert pages.due(earlier, RATE, now) == "the rate was last checked 5.8 hours ago"
    evening = {**RATE, "src": "IBJA 999 PM (ibjarates.com)"}
    assert pages.due(RATE, evening, now) == pages.due(None, evening, now) == "a new rate, IBJA 999 PM (ibjarates.com)"


def _written(rate: dict) -> str:
    f = tempfile.NamedTemporaryFile("w", suffix=".json", delete=False)
    f.write(json.dumps(rate))
    f.close()
    return f.name
