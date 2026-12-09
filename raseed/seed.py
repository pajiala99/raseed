"""The demo shop and a week of simulated history, signed for real.

Two counter phones get real P-256 keys (kept in out/demo_keys.json so restarts keep them) and sign about forty
receipts over the past week. Every reading is marked simulated. Built in:
  - Counter 2's melting-loss cuts average 3.4% this week against the posted 2% (a staff alert)
  - HUID XY9Z8W on a 22K bangle and on a different piece (a repeated-HUID flag)
  - a missing receipt number from Counter 2 (a numbering gap)
  - one family that disagreed and asked for a re-test (a hold)
  - Melt match (7 Dec): from 20:30 each day the shop melts each counter's pieces in a bar of their own (10 Dec), and
    the pieces Counter 1 buys give back about 1.5%
    less fine gold than was counted (a melt alert); one family of Counter 2's settled after melting, on the bar
Every receipt goes through store.ingest, and every melt through store.record_batch or store.ingest_melt, so the checks
above are the same ones live receipts and melts get.
"""
from __future__ import annotations

import json
import random
from datetime import datetime, timedelta

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec

from . import receipts as R
from . import store

SHOP = "S-DEMO-MANDYA"
KEYS = store.ROOT / "out" / "demo_keys.json"
ITEMS = [("Chain", 9160, "22K916"), ("Bangle", 9160, "22K916"), ("Ring", 7500, "18K750"), ("Earrings", 9160, "22K916"),
         ("Necklace", 9160, "22K916"), ("Mangalsutra", 9160, "22K916"), ("Coin", 9990, "24K999"), ("Anklet chain", 9160, "22K916")]
B32 = R.B32


# The demo shop's week of history is signed when the server starts, before it has read IBJA, so those rates are made
# up, and they say so. They were labelled "IBJA 999 AM" every day, weekends included, when IBJA publishes none (found
# 5 Dec). The exchanges it adds as the day goes on take the server's own IBJA rate instead, as a counter phone does.
SAMPLE_RATE_SRC = "Sample rate (simulated)"


def half_up(num: int, den: int) -> int:
    """Math.round(num / den) exactly as the phone computes it (Python's round() goes to even on .5)."""
    return (2 * num + den) // (2 * den)


def second_reading(hallmark_bp: int, meter_bp: int, spot2_bp: int, agree_bp: int = 50, src: str = "ai") -> dict | None:
    """With a second purity reading, the purity used and why (core.js secondReading, which says why). src is how the
    figures were taken: a touchstone estimate (no meter in the shop) is named as one, since 7 Dec."""
    if not spot2_bp or spot2_bp <= 0:
        return None
    within = f"within {agree_bp / 100:.2f}%"
    one = "touchstone estimate" if src == "touchstone" else "meter reading"
    if hallmark_bp > 0:
        if abs(spot2_bp - hallmark_bp) <= agree_bp:
            return {"used_bp": hallmark_bp, "basis": f"hallmark, second {one} {within}", "check": ""}
        return {"used_bp": min(meter_bp, spot2_bp), "basis": f"lower of two {one}s", "check": "expert"}
    if abs(meter_bp - spot2_bp) <= agree_bp:
        return {"used_bp": (meter_bp + spot2_bp) // 2, "basis": f"average of two {one}s {within}", "check": ""}
    return {"used_bp": min(meter_bp, spot2_bp), "basis": f"lower of two {one}s", "check": "expert"}


def purity_basis(agree: bool, src: str) -> str:
    """Why the purity used is what it is, a touchstone estimate named as one (core.js purityBasis, since 7 Dec)."""
    if src == "touchstone":
        return "hallmark, touchstone estimate within 0.50%" if agree else "touchstone estimate"
    return "hallmark, meter within 0.50%" if agree else "meter reading"


def build_payload(*, kid, shop, seq, prev, ts, staff, desc, huid, hallmark, hallmark_bp, gross_mg, stones_mg,
                  meter_bp, rate_paise, rate_src, rate_at, cut_bp, policy_bp=200, approved=None, conf_by="otp",
                  status="confirmed", lang="hi", phone="+91******12", w_src="ai", p_src="ai",
                  spot2_bp=None, spot2_src="ai", spot2_conf=95, settle=None):
    """The same receipt the counter app builds (raseed/ui/shared/receipt.js); integers only."""
    net = gross_mg - stones_mg
    agree = abs(meter_bp - hallmark_bp) <= 50
    used = hallmark_bp if agree else meter_bp
    spot = second_reading(hallmark_bp, meter_bp, spot2_bp, src=p_src)
    if spot:
        used = spot["used_bp"]
    # whole rupees, as the phone signs them since 6 Dec (core.js buildPayload says why)
    value = half_up(net * used * rate_paise, 1_000_000_000) * 100
    cut_amt = half_up(value // 100 * cut_bp, 10_000) * 100
    payload = {
        "v": 1, "kind": "exchange", "id": f"RS-{kid}-{seq:06d}", "seq": seq, "prev": prev, "kid": kid, "shop": shop,
        "ts": ts, "staff": staff,
        "item": {"desc": desc, "huid": huid, "huid_src": "manual", "hallmark": hallmark},
        "w": {"gross_mg": gross_mg, "stones_mg": stones_mg, "net_mg": net, "src": w_src, "conf": 97, "sim": True},
        "p": {"meter_bp": meter_bp, "used_bp": used, "basis": purity_basis(agree, p_src),
              "src": p_src, "conf": 95, "sim": True},
        "rate": {"g24_paise": rate_paise, "src": rate_src, "at": rate_at, "stale": False},
        "cuts": [{"k": "melting_loss", "bp": cut_bp, "amt": cut_amt, "policy_bp": policy_bp, "approved": approved}],
        "value_paise": value, "payout_paise": value - cut_amt,
        "conf": {"by": conf_by, "at": ts, "phone": phone, "lang": lang, "heard": True},
        "status": status, "sim": True,
    }
    if spot:
        payload["p"].update(basis=spot["basis"], spot2_bp=spot2_bp, spot2_src=spot2_src, spot2_conf=spot2_conf)
        if spot["check"]:
            payload["p"]["check"] = spot["check"]
    if settle:   # settled after melting (7 Dec): no cut at the counter, the melted bar decides the amount
        assert cut_bp == 0, "a receipt settled after melting takes no melting-loss cut"
        payload["settle"] = settle
    return payload


def build_melt(*, kid, shop, seq, prev, ts, staff, receipt: dict, receipt_hash: str, receipt_code: str, bar_mg: int,
               bar_bp: int, grains_mg: int = 0, bar_src="ai", lang="hi", status="confirmed", heard=True):
    """The melt record a counter phone signs when a piece settled after melting is melted alone, in front of the
    family (core.js buildMelt): what the bar weighed and tested, and the final amount at the receipt's own rate."""
    counted = R.half_up(receipt["w"]["net_mg"] * receipt["p"]["used_bp"], 10_000)
    value = R.melt_value(bar_mg, bar_bp, receipt["rate"]["g24_paise"])
    return {
        "v": 1, "kind": "melt", "id": f"MT-{kid}-{seq:06d}", "seq": seq, "prev": prev, "kid": kid, "shop": shop,
        "ts": ts, "staff": staff, "of": {"id": receipt["id"], "hash": receipt_hash, "code": receipt_code},
        "bar": {"mg": bar_mg, "bp": bar_bp, "src": bar_src, "grains_mg": grains_mg, "sim": True},
        "fine": {"counted_mg": counted, "got_mg": R.half_up(bar_mg * bar_bp, 10_000)},
        "rate": {"g24_paise": receipt["rate"]["g24_paise"]},
        "value_paise": value, "payout_paise": value,
        "conf": {"by": "in_person", "at": ts, "lang": lang, "heard": heard},
        "status": status, "sim": True,
    }


# How far short each demo counter's pieces come up in the melt, in bp of the fine gold counted: Counter 2 only the
# small loss any melt has, Counter 1 about 1.5% more (its readings run high). Simulated, and labelled so.
MELT_SHORT_BP = {"Counter 1": 150, "Counter 2": 15}
MELT_NOISE_BP = 10    # spread between bars from the same mix (the bar's own test: a bench XRF on a clean bar, about
#                       0.1%). At 0.15% a week of bars left Counter 2 "Unclear" on about one start in eight (10 Dec)
MELT_HOUR = (20, 30)  # the shop melts each day's pieces after closing, each counter's in a bar of its own


def simulated_bar(pot: list[dict], rng) -> tuple[int, int]:
    """The bar a pot of pieces gives in the simulation: weight (mg) and purity (bp). Melting burns off dirt, solder and
    the oxides of base metals, never the gold, so the weight lost comes out of what isn't gold, and a pot of 24K coins
    loses almost none. Taken as a share of the whole weight, a bar of one 24K coin tested over 100% gold, was cut to
    99.99%, and its counter's pieces looked 0.4% short (10 Dec, once each counter's pieces were melted apart)."""
    fine = sum(p["fine_mg"] * (1 - MELT_SHORT_BP.get(p["staff"], 0) / 10_000) for p in pot)
    fine *= 1 + rng.gauss(0, MELT_NOISE_BP) / 10_000
    net = sum(p["net_mg"] for p in pot)
    burnt = min(net * rng.uniform(0.003, 0.008), (net - fine) * 0.9)   # dirt, solder, oxides
    bar_mg = round(net - max(burnt, 0))
    return bar_mg, min(9999, round(fine * 10_000 / bar_mg))


def melt_days(now: datetime, max_days: int = 7, check: bool = True) -> int:
    """The demo shop's daily melts: each past day's pieces (not today's: those wait for tonight) that are not held,
    melted from 20:30 that day, each counter's in a bar of its own, ten minutes apart, unless a simulated melt of that
    day is already in the book. Returns how many bars it made.

    Each counter's pieces go in their own bar, as a shop that keeps each counter's old gold in its own packet melts
    them. One pot a day mixed the two counters in much the same shares every day, so a week of melts could not tell
    them apart: Counter 2 read "Unclear" on about half the dates and hours tried, where the demo says it is within the
    tolerance (found 10 Dec). The split is the same calculation either way; model/melt_sim.py measures mixed pots."""
    have = {m["ts"][:10] for m in store.melts(SHOP, limit=500) if m["sim"] and m["kind"] == "batch"}
    made = 0
    for back in range(max_days, 0, -1):
        day = (now - timedelta(days=back)).replace(hour=MELT_HOUR[0], minute=MELT_HOUR[1], second=0, microsecond=0)
        if day.date().isoformat() in have:
            continue
        staff = sorted({p["staff"] for p in store.unmelted(SHOP, until=day.isoformat()) if not p["held"]})
        for i, who in enumerate(staff):
            at = (day + timedelta(minutes=10 * i)).isoformat()
            pot = [p for p in store.unmelted(SHOP, until=at) if not p["held"] and p["staff"] == who]   # what
            # record_batch melts, so the bar is made from the same pieces it is checked against
            bar_mg, bar_bp = simulated_bar(pot, random.Random(f"{SHOP}:melt:{day.date().isoformat()}:{who}"))
            store.record_batch(SHOP, bar_mg, bar_bp, src="xrf", note="Simulated melt", ts=at, staff=who, sim=True,
                               check=False)
            made += 1
    if made and check:
        store.melt_check(SHOP)
    return made


def demo_keys() -> dict:
    if KEYS.exists():
        raw = json.loads(KEYS.read_text())
        return {k: serialization.load_pem_private_key(v.encode(), None) for k, v in raw.items()}
    keys = {name: ec.generate_private_key(ec.SECP256R1()) for name in ("Counter 1", "Counter 2")}
    KEYS.parent.mkdir(parents=True, exist_ok=True)
    KEYS.write_text(json.dumps({k: v.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8,
                                                   serialization.NoEncryption()).decode() for k, v in keys.items()}))
    return keys


def demo_kids() -> list[str]:
    """The key ids of the demo shop's own two phones, enrolled or not."""
    return [R.key_id(R.jwk_of(key)) for key in demo_keys().values()]


def demo_changes() -> list[str]:
    """What earlier visitors changed in the demo shop that the next one would miss: alerts marked reviewed, a demo
    phone revoked, the posted policy edited. The dashboard's two-minute test invites the first two, so the next judge
    found "Nothing open" and one phone signing (4-5 Dec). The dashboard names these and offers the reset; nothing is
    reset by itself, so visitors' own receipts stay until someone chooses to."""
    out = []
    n = len(store.reviewed_alerts(SHOP, limit=100))
    if n:
        out.append(f"{n} alert{'s' if n != 1 else ''} marked reviewed")
    for kid in demo_kids():
        d = store.device(kid)
        if d and d["shop"] == SHOP and d["revoked_at"]:
            out.append(f"{d['staff']}'s phone revoked")
    pol = (store.shop(SHOP) or {}).get("policy") or {}
    if any(pol.get(k) != v for k, v in store.DEFAULT_POLICY.items()):
        out.append("the posted policy edited")
    typed = sum(1 for m in store.melts(SHOP, limit=500) if m["kind"] == "batch" and not m["sim"])
    if typed:   # Melt match (7 Dec): a melt a visitor recorded takes the pot the next visitor would have melted
        out.append(f"{typed} melt{'s' if typed != 1 else ''} recorded on the dashboard")
    return out


def huid(rng) -> str:
    return "".join(rng.choice("ABCDEFGHJKLMNPQRSTUVWXYZ0123456789") for _ in range(6))


def seed(reset: bool = True):
    if reset:
        store.reset()
    store.upsert_shop(SHOP, "Demo Jewellers", "Mandya")
    rng = random.Random(42)
    keys = demo_keys()
    devs = {}
    for staff, key in keys.items():
        d = store.enrol(SHOP, f"Counter phone {staff[-1]}", staff, R.jwk_of(key))
        devs[staff] = (d["kid"], key)
    now = datetime.now(store.IST).replace(microsecond=0)
    state = {s: {"seq": 0, "prev": R.ZERO} for s in keys}
    plan = []
    for day in range(6, -1, -1):
        for _ in range(rng.randint(4, 7) if day else 5):
            t = (now - timedelta(days=day)).replace(hour=rng.randint(10, 19), minute=rng.randint(0, 59), second=0)
            if t <= now:            # later today's exchanges come from top_up, in shop hours, as the day goes on
                plan.append(t)
    plan.sort()
    special_clone = len(plan) - 9
    special_dispute = len(plan) - 4
    # Counter 2's first exchange of the week settles after melting (chosen without drawing anything), unless it is a
    # 24K coin. The week's first days never hold the special receipts, which move as today's exchanges come in, so it
    # is the same piece at any hour. "Two days ago", counted in hours from now and kept clear of the specials, was
    # missing in the mornings, and in the afternoons it was a 24K coin whose bar tested over 100% gold and stopped the
    # seed (10 Dec)
    settled = None
    for i, t in enumerate(plan):
        staff = "Counter 2" if rng.random() < 0.45 else "Counter 1"
        kid, key = devs[staff]
        st = state[staff]
        st["seq"] += 1
        if staff == "Counter 2" and st["seq"] == 9:
            st["seq"] += 1               # one receipt never synced: the numbering gap
        desc, hall_bp, hallmark = rng.choice(ITEMS)
        h = huid(rng)
        gross = rng.choice([rng.randint(3000, 9000), rng.randint(9000, 25000), rng.randint(25000, 48000)])
        stones = rng.choice([0, 0, 0, rng.randint(100, 600)])
        meter = min(hall_bp + rng.randint(-35, 25), 9995)   # a meter never shows more than 100% gold
        cut = 200
        approved = None
        if staff == "Counter 2" and t > now - timedelta(days=7):
            cut = rng.choice([300, 350, 380, 400, 300])
        if i == special_clone:
            desc, hall_bp, hallmark, h, gross, stones = "Ring", 7500, "18K750", "XY9Z8W", 4120, 0
        if i == special_clone - 6:
            desc, hall_bp, hallmark, h, gross, stones = "Bangle", 9160, "22K916", "XY9Z8W", 18650, 0
        if cut > 200 and rng.random() < 0.2:
            approved = "owner PIN"
        settle = None
        if (settled is None and staff == "Counter 2" and (now.date() - t.date()).days >= 2
                and i not in (special_clone, special_clone - 6, special_dispute) and not hallmark.startswith("24K")):
            settle, cut, approved = "melt", 0, None
        rate_day = t.replace(hour=11, minute=30)
        rate = 1250000 + rng.randint(-9000, 9000) + (6 - (now - t).days) * 1500
        payload = build_payload(
            kid=kid, shop=SHOP, seq=st["seq"], prev=st["prev"], ts=t.isoformat(), staff=staff, desc=desc, huid=h,
            hallmark=hallmark, hallmark_bp=hall_bp, gross_mg=gross, stones_mg=stones, meter_bp=meter,
            rate_paise=rate, rate_src=SAMPLE_RATE_SRC, rate_at=rate_day.isoformat(), cut_bp=cut, approved=approved,
            conf_by="in_person" if rng.random() < 0.2 else "otp",
            status="disputed" if i == special_dispute else "confirmed",
            phone=f"+91******{rng.randint(10, 99)}", settle=settle)
        sig = R.sign(payload, key)
        res = store.ingest(payload, sig, synced_at=(t + timedelta(minutes=rng.randint(1, 90))).isoformat())
        assert res["ok"], res
        st["prev"] = R.digest(payload)
        if settle:
            settled = (payload, sig, res["code"], staff)
    melted = 0
    if settled:   # melted alone an hour later, in front of the family: the bar tests a little under the meter
        payload, sig, code, staff = settled
        kid, key = devs[staff]
        when = R.parse_ts(payload["ts"]) + timedelta(hours=1)
        bar_mg = round(payload["w"]["net_mg"] * 0.996)
        melt = build_melt(kid=kid, shop=SHOP, seq=1, prev=R.ZERO, ts=when.isoformat(), staff=staff, receipt=payload,
                          receipt_hash=R.digest(payload), receipt_code=code, bar_mg=bar_mg,
                          bar_bp=min(9999, round(R.half_up(payload["w"]["net_mg"] * payload["p"]["used_bp"], 10_000)
                                                 * 0.9985 * 10_000 / bar_mg)), lang=payload["conf"]["lang"])
        res = store.ingest_melt(melt, R.sign(melt, key), synced_at=(when + timedelta(minutes=5)).isoformat())
        assert res["ok"], res
        melted += 1
    melted += melt_days(now)
    return {"shop": SHOP, "receipts": len(plan), "melts": melted, "devices": {s: d[0] for s, d in devs.items()}}


def shop_day(day) -> list[datetime]:
    """When the demo shop's counters make exchanges on `day`, in shop hours. Fixed for each date, so asking twice never
    makes the same exchange twice."""
    rng = random.Random(f"{SHOP}:{day.isoformat()}")
    return sorted(datetime(day.year, day.month, day.day, rng.randint(10, 19), rng.randint(0, 59), tzinfo=store.IST)
                  for _ in range(rng.randint(4, 7)))


def top_up(now: datetime | None = None, max_days: int = 7, rate: dict | None = None) -> int:
    """Keep the demo shop trading while the server stays up for weeks. Signs the exchanges its counter phones made
    since the last demo receipt (at most `max_days` back), continuing each phone's numbering and chain, so "today" and
    the 7-day figures never go stale. Nothing is deleted, so receipts made by visitors stay. A revoked demo phone signs
    nothing. Returns how many receipts it added.

    `rate` is the server's current rate (rates.current()). An exchange made after the server read a live IBJA rate,
    and within 6 hours of that read (the shop's stale limit), uses it with its own name and time, as a counter phone
    would; any other exchange gets a made-up rate labelled SAMPLE_RATE_SRC."""
    now = (now or datetime.now(store.IST)).replace(microsecond=0)
    live = rate if rate and rate.get("live") else None
    read_at = R.parse_ts(live["at"]) if live else None
    devs = {}
    for staff, key in demo_keys().items():
        d = store.device(R.key_id(R.jwk_of(key)))
        if d and d["shop"] == SHOP and not d["revoked_at"]:
            devs[staff] = (d["kid"], key)
    if not devs:
        return 0
    kids = [kid for kid, _ in devs.values()]
    last = store.last_ts(kids)
    start = max(R.parse_ts(last) if last else now - timedelta(days=max_days), now - timedelta(days=max_days))
    policy = (store.shop(SHOP) or {}).get("policy", store.DEFAULT_POLICY)["melting_loss_bp"]
    made, day = 0, start.date()
    while day <= now.date():
        for t in shop_day(day):
            if not start < t <= now:
                continue
            rng = random.Random(f"{SHOP}:{t.isoformat()}")
            staff = "Counter 2" if rng.random() < 0.45 and "Counter 2" in devs else min(devs)
            kid, key = devs[staff]
            dev = store.device(kid)
            desc, hall_bp, hallmark = rng.choice(ITEMS)
            cut = policy + rng.choice([100, 150, 180, 200, 100]) if staff == "Counter 2" else policy
            made_up = 1250000 + rng.randint(-9000, 9000)   # drawn either way: the other figures never depend on the rate used
            use_live = live and read_at <= t <= read_at + timedelta(hours=6)
            payload = build_payload(
                kid=kid, shop=SHOP, seq=int(dev["last_seq"] or 0) + 1, prev=dev["last_hash"] or R.ZERO, ts=t.isoformat(),
                staff=staff, desc=desc, huid=huid(rng), hallmark=hallmark, hallmark_bp=hall_bp,
                gross_mg=rng.choice([rng.randint(3000, 9000), rng.randint(9000, 25000), rng.randint(25000, 48000)]),
                stones_mg=rng.choice([0, 0, 0, rng.randint(100, 600)]),
                meter_bp=min(hall_bp + rng.randint(-35, 25), 9995),
                rate_paise=live["g24_paise"] if use_live else made_up,
                rate_src=live["src"] if use_live else SAMPLE_RATE_SRC,
                rate_at=live["at"] if use_live else t.replace(hour=11, minute=30).isoformat(), cut_bp=cut, policy_bp=policy,
                approved="owner PIN" if cut > policy and rng.random() < 0.2 else None,
                conf_by="in_person" if rng.random() < 0.2 else "otp", phone=f"+91******{rng.randint(10, 99)}")
            synced = min(now, t + timedelta(minutes=rng.randint(1, 30)))
            if store.ingest(payload, R.sign(payload, key), synced_at=synced.isoformat())["ok"]:
                made += 1
        day += timedelta(days=1)
    melt_days(now, max_days=max_days)   # yesterday's pieces, melted after closing (7 Dec)
    return made


if __name__ == "__main__":
    print(seed())
