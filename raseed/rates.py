"""The day's gold rate, with its source and time.

The server reads IBJA's published 999 rate (ibjarates.com: the PM rate once it is out, otherwise AM) and keeps it
for 30 minutes, then refreshes it in the background, so no request waits on ibjarates.com after the first. IBJA
publishes no rate on weekends and Central Government holidays, and the page then shows none for the day; the server
takes the newest one in the page's tables of earlier days instead, named with its date ("IBJA 999 PM, 4 Dec 2026").
If a refresh fails, the last IBJA rate stays, with its own time, and the server tries again 2 minutes later; only
before the first successful fetch does it serve a sample rate that says so. The counter app caches whatever it last
got and warns when that rate is older than the shop's stale limit (6 hours).
Money is paise per gram of 24K (999) gold.
"""
from __future__ import annotations

import re
import threading
import time
import urllib.request

from . import store

SAMPLE = {"g24_paise": 1252920, "src": "Sample rate: IBJA 999 AM, 30 Nov 2026 (not live)",
          "at": "2026-11-30T12:00:00+05:30", "live": False}
_cache: dict = {"t": 0.0, "rate": None, "failed_t": 0.0}
_fetching = threading.Lock()   # one fetch at a time: callers never pile up behind ibjarates.com
_clock = time.time
_spawn = lambda fn: threading.Thread(target=fn, daemon=True).start()   # noqa: E731 (tests run it inline)


MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()


def parse_ibja(html: str) -> dict:
    """IBJA's 999 rate from its home page: the day's (PM once it is out, otherwise AM) when the page shows one. On
    weekends and holidays it shows none, only a note that no rates are published that day (seen 5 Dec 2026); then
    the newest row of its tables of earlier days, each a session, a date and a rate per 10 g."""
    am = re.search(r'id="lblGold999_AM">\s*([0-9,]+)', html)
    pm = re.search(r'id="lblGold999_PM">\s*([0-9,]+)', html)
    if pm or am:
        use, name = (pm, "IBJA 999 PM") if pm else (am, "IBJA 999 AM")
        per_10g = int(use.group(1).replace(",", ""))
    else:
        newest = None
        for row in re.findall(r"<tr\b.*?</tr>", html, re.S):
            day = re.search(r'data-label="(AM|PM)"[^>]*>\s*(?:<[^>]+>\s*)*(\d{1,2})/(\d{1,2})/(\d{4})\b', row)
            gold = re.search(r'data-label="Gold 999"[^>]*>\s*([0-9,]+)', row)
            if not (day and gold) or not 1 <= int(day.group(3)) <= 12:
                continue
            session, d, m, y = day.group(1), int(day.group(2)), int(day.group(3)), int(day.group(4))
            key = (y, m, d, session == "PM")   # a day's PM rate comes after its AM rate
            if newest is None or key > newest[0]:
                newest = (key, int(gold.group(1).replace(",", "")), f"IBJA 999 {session}, {d} {MONTHS[m - 1]} {y}")
        if newest is None:
            raise ValueError("IBJA rate not found on the page")
        _, per_10g, name = newest
    if not 20_000 < per_10g < 1_000_000:      # rupees per 10 g
        raise ValueError(f"implausible IBJA rate {per_10g}")
    return {"g24_paise": per_10g * 10, "src": f"{name} (ibjarates.com)"}


def fetch_ibja(timeout: float = 8.0) -> dict:
    req = urllib.request.Request("https://ibjarates.com/", headers={"User-Agent": "Mozilla/5.0 (Raseed prototype)"})
    html = urllib.request.urlopen(req, timeout=timeout).read().decode("utf-8", "replace")
    return {**parse_ibja(html), "at": store.now(), "live": True}


def _refresh(wait: bool = False) -> None:
    if not _fetching.acquire(blocking=wait):
        return
    try:
        if wait and _cache["rate"] is not None:   # another caller filled it while this one waited
            return
        _cache.update(t=_clock(), rate=fetch_ibja())
    except Exception:
        _cache["failed_t"] = _clock()
        if _cache["rate"] is None:
            _cache.update(t=_clock(), rate=dict(SAMPLE))
    finally:
        _fetching.release()


def warm() -> None:
    """Start fetching the rate now, in the background, so the first visitor doesn't wait for it."""
    _spawn(current)


def current(max_age_s: int = 1800, retry_s: int = 120) -> dict:
    """The day's rate. Only the very first call waits for ibjarates.com; after that an old rate (or the sample) is
    refreshed by one background fetch while callers keep getting the last one."""
    if _cache["rate"] is None:
        _refresh(wait=True)
        return _cache["rate"] or dict(SAMPLE)
    now = _clock()
    old = not _cache["rate"].get("live") or now - _cache["t"] >= max_age_s
    if old and now - _cache["failed_t"] >= retry_s and not _fetching.locked():
        _spawn(_refresh)
    return _cache["rate"]
