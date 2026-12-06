"""The demo shop and a week of simulated history, signed for real.

Two counter phones get real P-256 keys (kept in out/demo_keys.json so restarts keep them) and sign about forty
receipts over the past week. Every reading is marked simulated. Built in:
  - Counter 2's melting-loss cuts average 3.4% this week against the posted 2% (a staff alert)
  - HUID XY9Z8W on a 22K bangle and on a different piece (a repeated-HUID flag)
  - a missing receipt number from Counter 2 (a numbering gap)
  - one family that disagreed and asked for a re-test (a hold)
Every receipt goes through store.ingest, so the checks above are the same ones live receipts get.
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


def build_payload(*, kid, shop, seq, prev, ts, staff, desc, huid, hallmark, hallmark_bp, gross_mg, stones_mg,
                  meter_bp, rate_paise, rate_src, rate_at, cut_bp, policy_bp=200, approved=None, conf_by="otp",
                  status="confirmed", lang="hi", phone="+91******12", w_src="ai", p_src="ai"):
    """The same receipt the counter app builds (raseed/ui/shared/receipt.js); integers only."""
    net = gross_mg - stones_mg
    agree = abs(meter_bp - hallmark_bp) <= 50
    used = hallmark_bp if agree else meter_bp
    # whole rupees, as the phone signs them since 6 Dec (core.js buildPayload says why)
    value = half_up(net * used * rate_paise, 1_000_000_000) * 100
    cut_amt = half_up(value // 100 * cut_bp, 10_000) * 100
    return {
        "v": 1, "kind": "exchange", "id": f"RS-{kid}-{seq:06d}", "seq": seq, "prev": prev, "kid": kid, "shop": shop,
        "ts": ts, "staff": staff,
        "item": {"desc": desc, "huid": huid, "huid_src": "manual", "hallmark": hallmark},
        "w": {"gross_mg": gross_mg, "stones_mg": stones_mg, "net_mg": net, "src": w_src, "conf": 97, "sim": True},
        "p": {"meter_bp": meter_bp, "used_bp": used, "basis": "hallmark, meter within 0.50%" if agree else "meter reading",
              "src": p_src, "conf": 95, "sim": True},
        "rate": {"g24_paise": rate_paise, "src": rate_src, "at": rate_at, "stale": False},
        "cuts": [{"k": "melting_loss", "bp": cut_bp, "amt": cut_amt, "policy_bp": policy_bp, "approved": approved}],
        "value_paise": value, "payout_paise": value - cut_amt,
        "conf": {"by": conf_by, "at": ts, "phone": phone, "lang": lang, "heard": True},
        "status": status, "sim": True,
    }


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
        rate_day = t.replace(hour=11, minute=30)
        rate = 1250000 + rng.randint(-9000, 9000) + (6 - (now - t).days) * 1500
        payload = build_payload(
            kid=kid, shop=SHOP, seq=st["seq"], prev=st["prev"], ts=t.isoformat(), staff=staff, desc=desc, huid=h,
            hallmark=hallmark, hallmark_bp=hall_bp, gross_mg=gross, stones_mg=stones, meter_bp=meter,
            rate_paise=rate, rate_src=SAMPLE_RATE_SRC, rate_at=rate_day.isoformat(), cut_bp=cut, approved=approved,
            conf_by="in_person" if rng.random() < 0.2 else "otp",
            status="disputed" if i == special_dispute else "confirmed",
            phone=f"+91******{rng.randint(10, 99)}")
        sig = R.sign(payload, key)
        res = store.ingest(payload, sig, synced_at=(t + timedelta(minutes=rng.randint(1, 90))).isoformat())
        assert res["ok"], res
        st["prev"] = R.digest(payload)
    return {"shop": SHOP, "receipts": len(plan), "devices": {s: d[0] for s, d in devs.items()}}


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
    return made


if __name__ == "__main__":
    print(seed())
