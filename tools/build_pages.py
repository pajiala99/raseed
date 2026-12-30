"""Build the copy of Raseed that GitHub Pages serves: the same pages, with no server behind them.

GitHub Pages only hands out files, so raseed/server.py can't run there. The pages' /api/ calls are answered in the
visitor's own browser instead, by raseed/ui/local, which tests/test_local_server.py holds to the Python server's
answers. This script copies raseed/ui, moves its addresses under /raseed/, puts that script on the pages, corrects the
sentences that assume a shared server, and writes what the server would have made: the day's gold rate, the measured
results, the sitemap and llms.txt. It stops if a page names a file that isn't in the build.

    python tools/build_pages.py _site          # .github/workflows/pages.yml runs this
    python tools/build_pages.py --due          # and, every hour, this: is there a rate worth publishing again for?

To try it here, build into a folder called raseed and serve the folder above it:

    python tools/build_pages.py out/pages/raseed && python -m http.server -d out/pages 8700
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import sys
import urllib.request
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from raseed import rates, server  # noqa: E402

SITE = "https://pajiala99.github.io/raseed"
BASE = "/raseed"
UI = ROOT / "raseed" / "ui"
OURS = "app|verify|dashboard|instrument|collect|shared|vendor|landing|local|api"
ADDRESS = re.compile(rf"""(?<=["'`(}}= ])/(?=(?:{OURS})/)""")
ANSWERED = {"index.html", "app/index.html", "verify/index.html", "dashboard/index.html"}   # the pages that call /api/
LOCAL = ["/local/boot.js", "/local/server.js", "/local/store.js", "/local/seed.js", "/local/receipts.js"]
# What a page says that is only true with one server for everyone. Each must be found exactly once, so a page reworded
# later stops the build instead of quietly keeping the wrong sentence.
WORDS = {
    "landing/index.html": [
        ("is simulated, and labelled so.</p>", "is simulated, and labelled so. The demo runs in your own browser, so each phone or laptop has its own demo shop.</p>"),
        ("WhatsApp message, any time, on any phone. Change", "WhatsApp message, any time. Change"),
    ],
    "verify/index.html": [
        ("<h2>Not synced yet</h2><p>Receipt ${esc(s.id)} appears here after the shop's phone syncs.</p>",
         "<h2>Not in this browser</h2><p>Receipt ${esc(s.id)} opens in the browser that made it. This demo has no shared server, so each phone or laptop has its own demo shop.</p>"),
    ],
    "app/app.js": [
        ("The demo server had restarted: this phone", "The demo shop was reset: this phone"), ("The server had restarted: this phone", "The demo shop was reset: this phone"),
    ],
    "shared/core.js": [
        ("is not on the server yet. If it was made offline, check again after the shop syncs.",
         "isn't in this browser. This demo has no shared server: check a receipt on the phone or laptop that made it, once it has synced."),
    ],
    "dashboard/index.html": [
        (', by you or an earlier visitor.</p>', ", in this browser.</p>"),
        ("and the server checks every receipt it syncs.</li>", "and every receipt it syncs is checked. This copy of the demo has no server: those checks run in your browser.</li>"),
        ("fetched live from IBJA when the server can reach it.</li>", "read from IBJA's site every few hours.</li>"),
        ("Its jury test lets you add a pen stroke to a printed digit.</p>",
         "Its jury test lets you add a pen stroke to a printed digit. Each browser keeps its own demo shop, so open the checker and this view on the phone that made the receipt.</p>"),
    ],
}


def site_rate() -> dict:
    return json.load(urllib.request.urlopen(f"{SITE}/api/rate.json", timeout=10))


def due(site: dict | None, ibja: dict | None, now: datetime) -> str:
    """Why the site should be published again for its rate, or "" when the rate on it can stand. The counter app calls a
    rate stale six hours after it was last checked, and GitHub starts scheduled runs late and drops many (one asked for
    every five minutes ran 3 to 6 times a day in late December 2026). So it is asked every hour, and publishes for a new
    rate or a check three hours old."""
    if not ibja:
        return ""   # IBJA's page can't be read: nothing newer to say
    if not site or (site["g24_paise"], site["src"]) != (ibja["g24_paise"], ibja["src"]):
        return f"a new rate, {ibja['src']}"
    hours = (now - datetime.fromisoformat(site["at"])).total_seconds() / 3600
    return f"the rate was last checked {hours:.1f} hours ago" if hours >= 3 else ""


def day_rate() -> dict:
    """IBJA's rate now. When their page can't be read, the rate already on the site, with its own time; before there is
    one, the sample that says it is a sample."""
    for where, read in (("ibjarates.com", rates.fetch_ibja), ("the live site", site_rate)):
        try:
            rate = read()
            print(f"rate from {where}: {rate['src']}, {rate['at']}")
            return rate
        except Exception as e:
            print(f"no rate from {where}: {e}")
    return dict(rates.SAMPLE)


def missing(out: Path) -> list[str]:
    """The addresses the built pages name that aren't in the build, and any left outside /raseed/."""
    bad = []
    for f in sorted(out.rglob("*")):
        if f.suffix not in (".html", ".js", ".webmanifest") or "vendor" in f.parts:
            continue
        text, name = f.read_text(encoding="utf-8"), f.relative_to(out)
        if f.suffix == ".html" and name.as_posix() not in ANSWERED and f"{BASE}/api/" in text:
            bad.append(f"{name}: calls /api/, and has nothing to answer it")
        bad += [f"{name}: {m.group(0)} is outside {BASE}/" for m in re.finditer(rf"""["'`(}}=]/(?:{OURS})/|href="/\"""", text)]
        for path in re.findall(rf"""["'`(}}]{BASE}/([\w./-]*)""", text):
            if path in ("api/", "local/", "vendor/") or path.startswith("api/") and not path.endswith(".json"):
                continue   # the start of an address a script puts together, or a call answered in the browser
            if not (out / path / "index.html" if path == "" or path.endswith("/") else out / path).is_file():
                bad.append(f"{name}: {BASE}/{path} is not in the build")
    return bad


def build(out: Path, rate: dict) -> Path:
    if out.exists():
        shutil.rmtree(out)
    # reader.onnx is the full-size model the 1.6 MB one was made from: no page loads it
    shutil.copytree(UI, out, ignore=shutil.ignore_patterns("reader.onnx", "package.json", ".DS_Store"))
    (out / "landing" / "index.html").replace(out / "index.html")
    for name, pairs in WORDS.items():
        f = out / ("index.html" if name == "landing/index.html" else name)
        text = f.read_text(encoding="utf-8")
        for old, new in pairs:
            if text.count(old) != 1:
                raise SystemExit(f"{name} no longer says exactly once: {old}")
            text = text.replace(old, new)
        f.write_text(text, encoding="utf-8")
    for f in sorted(out.rglob("*")):
        if f.suffix not in (".html", ".js", ".webmanifest") or "vendor" in f.relative_to(out).parts:
            continue
        text = ADDRESS.sub(BASE + "/", f.read_text(encoding="utf-8")).replace('href="/"', f'href="{BASE}/"')
        if f.relative_to(out).as_posix() in ANSWERED:   # first on the page: the checker asks for a receipt while its head is still loading
            preload = "" if f == out / "index.html" else "".join(f'<link rel="modulepreload" href="{BASE}{p}">' for p in LOCAL[1:])
            assert text.count("<head>") == 1, f
            text = text.replace("<head>", f'<head>\n<script src="{BASE}{LOCAL[0]}"></script>{preload}')
        f.write_text(text, encoding="utf-8")

    api = out / "api"
    api.mkdir()
    (api / "metrics.json").write_bytes(server.metrics().body)
    (out / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
                                     + "".join(f"<url><loc>{SITE}{p}</loc></url>" for p in server.PAGES) + "</urlset>\n", encoding="utf-8")
    (out / "llms.txt").write_text(server.LLMS_TXT.format(base=SITE).replace(f"{SITE}/api/metrics)", f"{SITE}/api/metrics.json)"), encoding="utf-8")

    # the counter app's offline copy: named after what the site holds, so it is renewed when the site changes and not
    # when only the rate does, and with the files that answer /api/
    sw = out / "app" / "sw.js"
    stamp = hashlib.sha256(b"".join(f.relative_to(out).as_posix().encode() + f.read_bytes() for f in sorted(out.rglob("*")) if f.is_file())).hexdigest()[:12]
    text, named = re.subn(r'const CACHE = "raseed-v\d+";', f'const CACHE = "raseed-{stamp}";', sw.read_text(encoding="utf-8"))
    text, added = re.subn(r"const SHELL = \[", "const SHELL = [" + "".join(f'"{BASE}{p}", ' for p in LOCAL), text)
    assert (named, added) == (1, 1), "sw.js no longer names its cache and files as expected"
    sw.write_text(text, encoding="utf-8")
    (api / "rate.json").write_text(json.dumps(rate), encoding="utf-8")

    if bad := missing(out):
        raise SystemExit("The built pages name what isn't there:\n  " + "\n  ".join(bad))
    return out


def tried(read) -> dict | None:
    try:
        return read()
    except Exception as e:
        print(f"not read: {e}")
        return None


if __name__ == "__main__":
    if sys.argv[1:] == ["--due"]:
        why = due(tried(site_rate), tried(rates.fetch_ibja), datetime.fromisoformat(rates.store.now()))
        print(why or "the rate on the site can stand")
        if os.environ.get("GITHUB_OUTPUT"):
            with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as f:
                f.write(f"why={why}\n")
        raise SystemExit
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    made = build(Path(sys.argv[1]), day_rate())
    files = [f for f in made.rglob("*") if f.is_file()]
    print(f"{made}: {len(files)} files, {sum(f.stat().st_size for f in files) / 1e6:.1f} MB")
