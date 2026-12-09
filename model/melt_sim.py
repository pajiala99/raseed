"""How well Melt match names a counter whose pieces come up short, measured on simulated shops. Simulated melts, not a
real shop's: this stands in until a shop's own melt book exists.

    python model/melt_sim.py                       # 300 shops a setting, writes results/melt_match.json
    python model/melt_sim.py --trials 50 --no-save

Each simulated shop:
1. has 2 or 4 counters and melts each day's old pieces together after closing (the demo shop melts each counter's
   apart since 10 Dec, which is easier to split: one pot a day is the harder case measured here);
2. each counter takes in 0 to 5 old pieces a day, 3 to 48 g each, with the demo shop's mix of 22K, 18K and 24K;
3. counts each piece's fine gold at the counter: net weight times the purity the family was paid on;
4. melts. An honest counter's pieces lose 0 to 0.2% of their fine gold (spills, the test's own bias). Counter 1 is
   "off" in most settings: its pieces come up short by 0.5% to 3% on average (purity read high on some pieces, a
   piece swapped now and then: the shop paid for gold it never got), or over by 1.5% (purity read low: the families
   were underpaid). The amount is uneven, drawn per piece from an exponential with that mean, so most pieces are a
   little off and a few a lot. In the meter case every counter's pieces come up 1% short alike, as a meter reading
   high for everyone would make them;
5. tests the bar with an error of 0.15% or 0.30% (one standard deviation);
6. runs the server's own split (raseed/store.py attribute) with the default tolerance of 0.5% and its 95% band,
   after 7, 14 or 30 melts, and reads it as the alerts do: a counter named short or over, or the meter blamed.

Reported for each setting: how often counter 1 is named the right way (found), how often an honest counter is named
(false alarm, per counter and per shop), and how often the meter is blamed instead. Then how many melts pass before
counter 1 is first named, and how often an honest counter is ever named when the split is re-run after every melt
for 90 days over the dashboard's 30-day window.
"""
from __future__ import annotations

import argparse
import json
import random
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from raseed.seed import ITEMS  # noqa: E402
from raseed.store import DEFAULT_POLICY, MELT_SURE, MELT_WINDOW_DAYS, attribute  # noqa: E402  (the dashboard's own split)

TOL_BP = DEFAULT_POLICY["melt_tolerance_bp"]
PURITY = [bp for _, bp, _ in ITEMS]


def piece_fine(rng: random.Random) -> int:
    """Fine gold counted at the counter for one old piece, in mg."""
    net = rng.choice([rng.randint(3000, 9000), rng.randint(9000, 25000), rng.randint(25000, 48000)])
    return (net * rng.choice(PURITY) + 5000) // 10000


def shop(rng: random.Random, counters: int, melts: int, off_bp: float = 0, noise_bp: float = 15,
         meter_bp: float = 0) -> list[dict]:
    """One simulated shop's melt book, a melt a day, oldest first. off_bp > 0: counter 1's pieces come up that much
    short on average; < 0: that much over."""
    honest = [rng.uniform(0, 20) for _ in range(counters)]
    book = []
    while len(book) < melts:
        by_staff, pieces, got = {}, {}, 0.0
        for c in range(counters):
            name = f"Counter {c + 1}"
            for _ in range(rng.randint(0, 5)):
                fine = piece_fine(rng)
                loss = honest[c] + meter_bp
                if c == 0 and off_bp:
                    loss += rng.expovariate(1 / abs(off_bp)) * (1 if off_bp > 0 else -1)
                by_staff[name] = by_staff.get(name, 0) + fine
                pieces[name] = pieces.get(name, 0) + 1
                got += fine * (1 - max(min(loss, 5000), -5000) / 10_000)
        if by_staff:   # a day no old gold came in has no melt
            got *= 1 + rng.gauss(0, noise_bp) / 10_000
            book.append({"counted_mg": sum(by_staff.values()), "got_mg": round(got), "by_staff": by_staff,
                         "pieces": pieces})
    return book


SURE = None   # the server's own unless --sure says otherwise


def alerts(book: list[dict]) -> tuple[str | None, dict]:
    """(meter answer, {counter: verdict}) as melt_check acts on them: "short" or "over" names a counter."""
    a = attribute(book, TOL_BP, **({"sure": SURE} if SURE else {}))
    return a["meter"], {s["staff"]: s["verdict"] for s in a["staff"]}


NAMED = ("short", "over")


def setting(rng, trials: int, counters: int, melts: int, off_bp: float, noise_bp: float) -> dict:
    want = "short" if off_bp > 0 else "over"
    found = wrong = shops_wrong = meter = 0
    for _ in range(trials):
        m, v = alerts(shop(rng, counters, melts, off_bp, noise_bp))
        meter += bool(m)
        found += bool(off_bp) and v.get("Counter 1") == want
        bad = sum(1 for s, x in v.items() if (s != "Counter 1" or not off_bp) and x in NAMED)
        wrong += bad
        shops_wrong += bad > 0
    honest = trials * (counters - (1 if off_bp else 0))
    return {"counters": counters, "melts": melts, "bar_noise_bp": noise_bp, "counter1_off_bp": off_bp,
            "found": round(found / trials, 3) if off_bp else None,
            "false_alarm_per_counter": round(wrong / honest, 4),
            "false_alarm_per_shop": round(shops_wrong / trials, 4),
            "meter_blamed": round(meter / trials, 4)}


def pct(sorted_vals: list, q: float):
    """The q-th value of a list sorted with None (never) last; None when it falls among the nevers."""
    return sorted_vals[int(q * (len(sorted_vals) - 1))]


def run(trials: int, seed: int) -> dict:
    rng = random.Random(seed)
    t0 = time.time()
    rows = [setting(rng, trials, k, n, off, noise)
            for k in (2, 4) for noise in (15, 30) for n in (7, 14, 30) for off in (0, 50, 100, 150, 300, -150)]

    # melts until counter 1 is first named, the split re-run after every melt as the server does
    to_name = {}
    for k in (2, 4):
        for off in (100, 150, 300, -150):
            want = "short" if off > 0 else "over"
            first = []
            for _ in range(trials):
                book = shop(rng, k, 30, off, 15)
                hit = None
                for d in range(k + 2, 31):
                    if alerts(book[:d])[1].get("Counter 1") == want:
                        hit = d
                        break
                first.append(hit)
            first.sort(key=lambda d: 10**9 if d is None else d)
            to_name[f"{k} counters, {off:+d} bp"] = {"median_melts": pct(first, 0.5), "p90_melts": pct(first, 0.9),
                                                     "not_in_30": round(sum(d is None for d in first) / trials, 3)}

    # an honest shop over 90 days: the split re-run after every melt over the last 30 days' melts. How often is an
    # honest counter ever named, or the meter ever blamed?
    quarter = {}
    for k in (2, 4):
        ever = ever_meter = 0
        for _ in range(trials):
            book = shop(rng, k, 90, 0, 15)
            named = blamed = False
            for d in range(k + 2, 91):
                m, v = alerts(book[max(0, d - MELT_WINDOW_DAYS):d])
                blamed |= bool(m)
                named |= any(x in NAMED for x in v.values())
            ever += named
            ever_meter += blamed
        quarter[f"{k} counters"] = {"honest_counter_ever_named": round(ever / trials, 3),
                                    "meter_ever_blamed": round(ever_meter / trials, 3)}

    # every counter 1% short alike, as a meter reading high would make them: is the meter blamed, or one counter?
    meter_case = {}
    for k in (2, 4):
        named = blamed = 0
        for _ in range(trials):
            m, v = alerts(shop(rng, k, 14, 0, 15, meter_bp=100))
            named += m == "short"
            blamed += any(x in NAMED for x in v.values())
        meter_case[f"{k} counters"] = {"meter_blamed": round(named / trials, 3),
                                       "a_counter_named_instead": round(blamed / trials, 3)}
    return {"rows": rows, "melts_to_name": to_name, "honest_quarter": quarter, "meter_case": meter_case,
            "seconds": round(time.time() - t0, 1)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--trials", type=int, default=300)
    ap.add_argument("--seed", type=int, default=7)
    ap.add_argument("--sure", type=float, choices=(0.95, 0.99), help="the band's confidence (default: the server's)")
    ap.add_argument("--no-save", action="store_true")
    args = ap.parse_args()
    global SURE
    SURE = args.sure
    res = run(args.trials, args.seed)
    pick = lambda **kw: next(r for r in res["rows"] if all(r[a] == b for a, b in kw.items()))
    head = {"short_150_2_counters_14_melts": pick(counters=2, bar_noise_bp=15, melts=14, counter1_off_bp=150),
            "short_150_4_counters_30_melts": pick(counters=4, bar_noise_bp=15, melts=30, counter1_off_bp=150),
            "over_150_2_counters_14_melts": pick(counters=2, bar_noise_bp=15, melts=14, counter1_off_bp=-150),
            "honest_2_counters_30_melts": pick(counters=2, bar_noise_bp=15, melts=30, counter1_off_bp=0)}
    out = {"what": "Melt match on simulated shops: is a counter whose pieces come up short (or over) named, and are "
                   "honest counters left alone? Simulated melts, not a real shop's.",
           "simulated": True, "trials_per_setting": args.trials, "seed": args.seed, "tolerance_bp": TOL_BP,
           "sure": SURE or MELT_SURE,
           "setup": {"melt": "one a day, every old piece that came in that day",
                     "pieces_per_counter_per_day": "0 to 5", "piece_net_g": "3 to 48",
                     "honest_loss_bp": "0 to 20, fixed per counter",
                     "counter1_off_bp": "mean per-piece shortfall of counter 1 (exponential); negative: over",
                     "bar_noise_bp": [15, 30], "meter_case_bp": 100, "window_melts": MELT_WINDOW_DAYS},
           "headline": head, **res}
    h = head
    print(f"{args.trials} shops a setting, {len(res['rows'])} settings, {res['seconds']} s")
    for key, r in h.items():
        print(f"{key}: found {r['found']}, honest counter named {r['false_alarm_per_counter']}, "
              f"meter blamed {r['meter_blamed']}")
    print("melts to name:", json.dumps(res["melts_to_name"]))
    print("honest quarter:", json.dumps(res["honest_quarter"]))
    print("meter case:", json.dumps(res["meter_case"]))
    if not args.no_save:
        path = ROOT / "results" / "melt_match.json"
        path.write_text(json.dumps(out, indent=1) + "\n")
        print("wrote", path.relative_to(ROOT))


if __name__ == "__main__":
    main()
