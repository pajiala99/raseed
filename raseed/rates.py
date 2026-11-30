"""The day's gold rate, with its source and time.

The server reads IBJA's published 999 rate (ibjarates.com: the PM rate once it is out, otherwise AM) and
caches it for 30 minutes. If IBJA can't be reached, it serves a sample rate that says so. The counter app
caches whatever it last got and warns when that rate is older than the shop's stale limit (6 hours).
Money is paise per gram of 24K (999) gold.
"""
from __future__ import annotations

import re
import time
import urllib.request

from . import store

SAMPLE = {"g24_paise": 1252920, "src": "Sample rate: IBJA 999 AM, 30 Nov 2026 (not live)",
          "at": "2026-11-30T12:00:00+05:30", "live": False}
_cache: dict = {"t": 0.0, "rate": None}


def fetch_ibja(timeout: float = 8.0) -> dict:
    req = urllib.request.Request("https://ibjarates.com/", headers={"User-Agent": "Mozilla/5.0 (Raseed prototype)"})
    html = urllib.request.urlopen(req, timeout=timeout).read().decode("utf-8", "replace")
    am = re.search(r'id="lblGold999_AM">\s*([0-9,]+)', html)
    pm = re.search(r'id="lblGold999_PM">\s*([0-9,]+)', html)
    use, session = (pm, "PM") if pm else (am, "AM")
    if not use:
        raise ValueError("IBJA rate not found on the page")
    per_10g = int(use.group(1).replace(",", ""))          # rupees per 10 g
    if not 20_000 < per_10g < 1_000_000:
        raise ValueError(f"implausible IBJA rate {per_10g}")
    return {"g24_paise": per_10g * 10, "src": f"IBJA 999 {session} (ibjarates.com)", "at": store.now(), "live": True}


def current(max_age_s: int = 1800) -> dict:
    if _cache["rate"] and time.time() - _cache["t"] < max_age_s:
        return _cache["rate"]
    try:
        rate = fetch_ibja()
    except Exception:
        rate = dict(SAMPLE)
    _cache.update(t=time.time(), rate=rate)
    return rate
