"""Seed the demo shop as a server starting at the given hours on each date would, and print each counter's melt
verdict. The demo's story is Counter 1 short and Counter 2 within; this lists every start where it isn't (10 Dec, Mac).
Run from the repo root: .venv/bin/python tools/sweep_demo_dates.py
DAYS=10,11 TIMES=00:30,12:00 MONTH=2026-12 pick the starts (defaults: 10 to 31 Dec 2026 at 00:30, 12:00 and 23:30).
Exits 1 if any start isn't as intended."""
import datetime as _dt
import os
import sys
import tempfile
from pathlib import Path

os.environ["RASEED_DB"] = os.path.join(tempfile.mkdtemp(), "sweep.db")
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from raseed import seed, store  # noqa: E402


class Fake(_dt.datetime):
    at = None

    @classmethod
    def now(cls, tz=None):
        return cls.at if tz is None else cls.at.astimezone(tz)


seed.datetime = Fake   # both modules read the clock as datetime.now(IST)
store.datetime = Fake
year, month = map(int, os.environ.get("MONTH", "2026-12").split("-"))
days = [int(x) for x in os.environ.get("DAYS", "").split(",") if x] or range(10, 32)
times = [tuple(map(int, t.split(":"))) for t in os.environ.get("TIMES", "00:30,12:00,23:30").split(",")]
bad = 0
for d in days:
    row = []
    for hh, mm in times:
        Fake.at = _dt.datetime(year, month, d, hh, mm, tzinfo=store.IST)
        seed.seed()
        att = store.melt_match(seed.SHOP)["attribution"]
        v = {s["staff"]: (s["verdict"], s["beta_bp"], s["band_bp"]) for s in att["staff"]}
        ok = v.get("Counter 1", ("",))[0] == "short" and v.get("Counter 2", ("",))[0] == "within"
        bad += not ok
        c2 = v.get("Counter 2", ("none", 0, 0))
        row.append(f"{hh:02d}:{mm:02d} {'ok ' if ok else 'BAD'} C1 {v.get('Counter 1', ('none',))[0]}, "
                   f"C2 {c2[0]} {c2[1]:+d} +/- {c2[2]}")
    print(f"{d:2d}.{month:02d}.{year}  " + "  |  ".join(row))
print("starts not as intended:", bad)
sys.exit(1 if bad else 0)
