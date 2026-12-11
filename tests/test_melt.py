"""Melt match (7 Dec): every melt is matched with the fine gold the counters counted into it, and a shortfall is traced
to the counters whose pieces were in the pot. A family can also settle a piece on its own melted bar, which the counter
phone signs as a second record."""
import json
import os
import random
import shutil
import subprocess
import tempfile
from datetime import datetime, timedelta
from pathlib import Path

os.environ.setdefault("RASEED_DB", os.path.join(tempfile.mkdtemp(), "test.db"))

import pytest  # noqa: E402
from cryptography.hazmat.primitives.asymmetric import ec  # noqa: E402
from fastapi import HTTPException  # noqa: E402

from raseed import receipts as R  # noqa: E402
from raseed import seed, server, store  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
needs_node = pytest.mark.skipif(shutil.which("node") is None, reason="needs Node 20+")
T0 = (datetime.now(store.IST) - timedelta(days=3)).replace(hour=9, minute=0, second=0, microsecond=0)


def at(hours: float) -> str:
    return (T0 + timedelta(hours=hours)).isoformat(timespec="seconds")


# ------------------------------------------------------------------ the split (store.attribute)
def book(seed_: int, offs: tuple, melts: int, meter: int = 0, noise: int = 15) -> list[dict]:
    """A shop's melts, a day's pieces each: counter c's pieces come up offs[c] bp short (negative: over), and every
    piece meter bp more, as a meter reading high would make them."""
    rng, out = random.Random(seed_), []
    while len(out) < melts:
        by, n, got = {}, {}, 0.0
        for c, off in enumerate(offs):
            for _ in range(rng.randint(0, 5)):
                fine, who = rng.randint(3000, 40000), f"Counter {c + 1}"
                by[who], n[who] = by.get(who, 0) + fine, n.get(who, 0) + 1
                got += fine * (1 - (off + meter) / 10_000)
        if by:
            out.append({"counted_mg": sum(by.values()), "got_mg": round(got * (1 + rng.gauss(0, noise) / 10_000)),
                        "by_staff": by, "pieces": n})
    return out


def verdicts(att: dict) -> dict:
    return {s["staff"]: s["verdict"] for s in att["staff"]}


def test_the_split_is_exact_on_a_hand_worked_book():
    """Each counter's pieces melted apart: A's bars came up 1.00%, 1.02%, 0.98% and 1.00% short, B's 0.10%, 0.12%,
    0.08% and 0.10%. The spread left over is below the 0.1% floor, so each band is t(6 df) x 0.1% / 2 = 0.12%."""
    def melt(who, bp):
        return {"counted_mg": 100_000, "got_mg": 100_000 - bp * 10, "by_staff": {who: 100_000}, "pieces": {who: 1}}

    att = store.attribute([melt("A", x) for x in (100, 102, 98, 100)] + [melt("B", x) for x in (10, 12, 8, 10)], 50)
    a, b = att["staff"]
    assert att["enough"] and att["sigma_bp"] == 10 and att["meter"] is None and att["sure"] == store.MELT_SURE == 0.95
    assert (a["beta_bp"], a["se_bp"], a["band_bp"], a["apart_bp"], a["verdict"]) == (100, 5, 12, 90, "short")
    assert (b["beta_bp"], b["se_bp"], b["band_bp"], b["apart_bp"], b["verdict"]) == (10, 5, 12, -90, "within")


def test_a_counter_whose_pieces_come_up_short_is_named_and_honest_ones_are_not():
    att = store.attribute(book(1, (150, 10, 5), 20), 50)
    v = verdicts(att)
    assert v["Counter 1"] == "short" and att["meter"] is None and 100 < att["staff"][0]["beta_bp"] < 200
    assert v["Counter 2"] not in ("short", "over") and v["Counter 3"] not in ("short", "over")


def test_pieces_read_below_their_true_purity_show_as_over():
    v = verdicts(store.attribute(book(2, (-150, 10), 20), 50))
    assert v["Counter 1"] == "over" and v["Counter 2"] not in ("short", "over")


def test_every_counter_short_alike_points_at_the_meter_not_the_staff():
    """Before 7 Dec a meter reading 1% high for everyone named a counter instead in 45% of simulated 4-counter shops."""
    att = store.attribute(book(3, (0, 0, 0, 0), 20, meter=100), 50)
    assert att["meter"] == "short" and set(verdicts(att).values()) == {"shop"} and 70 < att["shop_bp"] < 130


def test_a_counter_short_beyond_the_rest_is_named_even_with_the_meter_off():
    att = store.attribute(book(4, (250, 0, 0), 30, meter=100), 50)
    assert verdicts(att) == {"Counter 1": "short", "Counter 2": "shop", "Counter 3": "shop"} and att["meter"] == "short"


def test_one_counter_alone_can_only_point_at_the_meter():
    att = store.attribute(book(5, (150,), 10), 50)
    assert att["meter"] == "short" and verdicts(att) == {"Counter 1": "shop"} and att["staff"][0]["apart_bp"] is None


def test_too_few_melts_to_split_says_so():
    att = store.attribute(book(6, (150, 0), 3), 50)
    assert not att["enough"] and att["need"] == 4 and set(verdicts(att).values()) == {"wait"}
    assert store.attribute([], 50)["counters"] == 0


def test_the_band_is_wider_while_the_melts_are_few():
    assert store.t_band(2) == 4.303 and store.t_band(30) == 2.042 and store.t_band(2, 0.99) == 9.925
    for df, t95, t99 in ((40, 2.021, 2.704), (120, 1.980, 2.617)):   # Student's t tables
        assert abs(store.t_band(df) - t95) < 0.01 and abs(store.t_band(df, 0.99) - t99) < 0.01
    assert store.t_band(3) > store.t_band(10) > store.t_band(100) > 1.96


# ------------------------------------------------------------------ the pot and the owner's melts
class Phone:
    """A counter phone: signs receipts and, for pieces settled after melting, melt records."""

    def __init__(self, staff: str):
        self.key, self.staff = ec.generate_private_key(ec.SECP256R1()), staff
        self.kid = store.enrol(seed.SHOP, f"{staff} phone", staff, R.jwk_of(self.key))["kid"]
        self.seq, self.prev = 0, R.ZERO

    def buy(self, ts, gross_mg=20400, settle=None, sync=True, **kw):
        self.seq += 1
        args = dict(kid=self.kid, shop=seed.SHOP, seq=self.seq, prev=self.prev, ts=ts, staff=self.staff, desc="Chain",
                    huid="", hallmark="22K916", hallmark_bp=9160, gross_mg=gross_mg, stones_mg=0, meter_bp=9142,
                    rate_paise=1252920, rate_src="IBJA 999 AM", rate_at=ts, cut_bp=0 if settle else 200, settle=settle)
        p = seed.build_payload(**{**args, **kw})
        sig = R.sign(p, self.key)
        self.prev = R.digest(p)
        if sync:
            res = store.ingest(p, sig, synced_at=ts)
            assert res["ok"], res
        return p, sig

    def melt(self, receipt, sig, ts, bar_mg, bar_bp, seq=1, prev=R.ZERO, key=None, **kw):
        m = seed.build_melt(kid=self.kid, shop=seed.SHOP, seq=seq, prev=prev, ts=ts, staff=self.staff, receipt=receipt,
                            receipt_hash=R.digest(receipt), receipt_code=R.receipt_code(receipt, sig), bar_mg=bar_mg,
                            bar_bp=bar_bp, **kw)
        return m, R.sign(m, key or self.key)


@pytest.fixture
def fresh():
    store.reset()
    store.upsert_shop(seed.SHOP, "Demo Jewellers", "Mandya")


def test_a_melt_takes_every_piece_in_the_pot_and_traces_each_to_its_counter(fresh):
    one, two = Phone("Counter 1"), Phone("Counter 2")
    pieces = [one.buy(at(0))[0], one.buy(at(1), gross_mg=8000)[0], two.buy(at(2), gross_mg=31000)[0]]
    counted, net = sum(store.fine_mg(p) for p in pieces), sum(p["w"]["net_mg"] for p in pieces)
    bar_mg = round(net * 0.995)   # dirt and solder burn off; the fine gold all comes back
    m = store.record_batch(seed.SHOP, bar_mg, round(counted * 10_000 / bar_mg), ts=at(10))
    assert m["id"] == f"MB-{at(10)[:10].replace('-', '')}-1" and m["kind"] == "batch" and m["n"] == 3
    assert m["counted_mg"] == counted and abs(m["short_bp"]) <= 1
    assert {s["staff"]: s["n"] for s in m["by_staff"]} == {"Counter 1": 2, "Counter 2": 1}
    assert store.unmelted(seed.SHOP) == [] and store.melted_in(pieces[0]["id"])["id"] == m["id"]
    with pytest.raises(ValueError, match="No unmelted pieces"):
        store.record_batch(seed.SHOP, 1000, 9000, ts=at(11))
    one.buy(at(12))
    assert store.record_batch(seed.SHOP, 20000, 9180, ts=at(13), check=False)["id"].endswith("-2")
    # the day's first melt taken back: the next is numbered after the day's highest (a count gave -2 again, a clash)
    assert store.undo_batch(m["id"])
    assert store.record_batch(seed.SHOP, bar_mg, round(counted * 10_000 / bar_mg), ts=at(14), check=False)["id"].endswith("-3")


def test_pieces_held_back_stay_out_of_the_pot(fresh):
    one = Phone("Counter 1")
    ok = one.buy(at(0))[0]
    disputed = one.buy(at(1), status="disputed", conf_by="in_person", phone="")[0]
    expert = one.buy(at(2), spot2_bp=8700)[0]   # two spots 4.6% apart: an expert checks it before it is melted
    alone = one.buy(at(3), settle="melt")[0]
    why = {p["id"]: p["held"] for p in store.unmelted(seed.SHOP)}
    assert why == {ok["id"]: "", disputed["id"]: "re-test asked", expert["id"]: "expert check", alone["id"]: "melts alone"}
    # the owner's page names a held piece by what it is and its weight; a cut-off receipt id told them nothing (11 Dec)
    held = {h["id"]: (h["item"], h["net_mg"], h["why"]) for h in store.melt_match(seed.SHOP)["pot"]["held"]}
    assert held[disputed["id"]] == ("Chain", disputed["w"]["net_mg"], "re-test asked") and ok["id"] not in held
    m = store.record_batch(seed.SHOP, 20000, 9300, ts=at(10), check=False)
    assert m["n"] == 1 and store.melted_in(ok["id"]) and not store.melted_in(alone["id"])


def test_a_typing_slip_is_refused_or_must_be_confirmed_and_can_be_undone(fresh):
    p = Phone("Counter 1").buy(at(0))[0]   # 20.400 g net at 91.60%: 18.686 g fine counted
    with pytest.raises(ValueError, match="can't weigh more than the piece that went in"):   # "the 1 pieces" before 11 Dec
        store.record_batch(seed.SHOP, 20401, 9160, ts=at(5))
    with pytest.raises(ValueError, match="check the weight and purity typed"):
        store.record_batch(seed.SHOP, 20000, 6000, ts=at(5))   # 12.000 g fine: 36% short, never recorded
    with pytest.raises(ValueError, match="record it anyway"):
        store.record_batch(seed.SHOP, 20000, 8400, ts=at(5))   # 16.800 g: 10% short, only when the owner confirms
    m = store.record_batch(seed.SHOP, 20000, 8400, ts=at(5), sure=True, check=False)
    assert m["short_bp"] == round((18686 - 16800) * 10_000 / 18686)
    assert store.undo_batch(m["id"]) and [x["id"] for x in store.unmelted(seed.SHOP)] == [p["id"]]
    assert not store.undo_batch(m["id"]) and not store.undo_batch("MT-XXXXXXXX-000001")


def test_one_counters_pieces_can_be_melted_apart(fresh):
    one, two = Phone("Counter 1"), Phone("Counter 2")
    one.buy(at(0))
    b = two.buy(at(1))[0]
    m = store.record_batch(seed.SHOP, 20000, 9300, ts=at(5), staff="Counter 2", check=False)
    assert m["n"] == 1 and m["by_staff"] == [{"staff": "Counter 2", "n": 1, "counted_mg": store.fine_mg(b)}]
    with pytest.raises(ValueError, match="from Counter 2"):
        store.record_batch(seed.SHOP, 20000, 9300, ts=at(6), staff="Counter 2")


def test_the_owner_must_say_what_the_bar_was(fresh):
    Phone("Counter 1").buy(at(0))
    with pytest.raises(KeyError):
        store.record_batch("S-NOWHERE", 20000, 9300)
    for kw, msg in ((dict(bar_mg=0), "weight"), (dict(bar_bp=10_001), "purity"), (dict(src="guess"), "Say how"),
                    (dict(note="x" * (R.MAX_TEXT + 1)), "note"), (dict(ts="yesterday"), "time")):
        with pytest.raises(ValueError, match=msg):
            store.record_batch(seed.SHOP, **{"bar_mg": 20000, "bar_bp": 9300, "ts": at(5), **kw})


# ------------------------------------------------------------------ a piece settled on its own melted bar
def test_a_piece_settled_after_melting_takes_no_cut_at_the_counter(fresh):
    p, _ = Phone("Counter 1").buy(at(0), settle="melt")
    assert p["settle"] == "melt" and (p["cuts"][0]["bp"], p["cuts"][0]["amt"]) == (0, 0)
    assert p["payout_paise"] == p["value_paise"] and R.problems(p) == []
    cut = {**p, "cuts": [{**p["cuts"][0], "bp": 200, "amt": 520_000}], "payout_paise": p["value_paise"] - 520_000}
    assert any("takes no melting-loss cut" in e for e in R.problems(cut))
    assert any('settle must be "melt"' in e for e in R.problems({**p, "settle": "later"}))
    with pytest.raises(AssertionError):
        seed.build_payload(**{**dict(kid="KTESTKEY", shop=seed.SHOP, seq=1, prev=R.ZERO, ts=at(0), staff="Counter 1",
                                     desc="Chain", huid="", hallmark="22K916", hallmark_bp=9160, gross_mg=20400,
                                     stones_mg=0, meter_bp=9142, rate_paise=1252920, rate_src="IBJA 999 AM",
                                     rate_at=at(0)), "cut_bp": 200, "settle": "melt"})


def test_the_phones_melt_record_settles_the_piece(fresh):
    one = Phone("Counter 1")
    p, sig = one.buy(at(0), settle="melt")   # 18.686 g fine counted
    m, ms = one.melt(p, sig, at(1), bar_mg=20310, bar_bp=9171, grains_mg=40)
    assert m["fine"] == {"counted_mg": 18686, "got_mg": R.half_up(20310 * 9171, 10_000)}
    assert m["value_paise"] == m["payout_paise"] == R.melt_value(20310, 9171, 1252920) and R.melt_problems(m) == []
    assert store.ingest_melt(m, ms) == {"ok": True, "id": m["id"], "flags": [], "errors": []}
    assert store.ingest_melt(m, ms)["flags"] == ["already synced"]
    assert store.piece_melt(p["id"])["id"] == m["id"] and store.unmelted(seed.SHOP) == []
    pub = server.public_receipt(R.receipt_code(p, sig))
    assert pub["melt"]["signature_valid"] and pub["melt"]["payload"]["value_paise"] == m["value_paise"]
    full = server.dashboard(seed.SHOP)["melt"]
    assert [x["id"] for x in full["book"]] == [m["id"]] and "sig" not in full["book"][0]


def test_a_melt_record_that_does_not_fit_its_receipt_is_refused(fresh):
    one = Phone("Counter 1")
    p, sig = one.buy(at(0), settle="melt")
    plain, psig = one.buy(at(1))
    later, lsig = one.buy(at(2), settle="melt", sync=False)

    def refused(pair, why):
        res = store.ingest_melt(*pair)
        assert not res["ok"] and any(why in e for e in res["errors"]), res

    refused(one.melt(later, lsig, at(3), 20000, 9200), "has not reached the server")
    refused(one.melt(plain, psig, at(3), 20000, 9200), "was not settled after melting")
    refused(one.melt(p, sig, at(-1), 20000, 9200), "cannot be earlier than the receipt")
    m, _ = one.melt(p, sig, at(3), 20000, 9200)
    resign = lambda x: (x, R.sign(x, one.key))  # noqa: E731
    refused(resign({**m, "of": {**m["of"], "hash": R.digest(plain)}}), "SHA-256")
    refused(resign({**m, "fine": {**m["fine"], "counted_mg": m["fine"]["counted_mg"] + 1}}), "not the fine gold")
    other = {**m, "rate": {"g24_paise": 1300000}}
    other["value_paise"] = other["payout_paise"] = R.melt_value(20000, 9200, 1300000)
    refused(resign(other), "receipt's own rate")
    refused((m, R.sign(m, ec.generate_private_key(ec.SECP256R1()))), "signature does not match")
    refused(resign({**m, "value_paise": m["value_paise"] + 100, "payout_paise": m["value_paise"] + 100}), "value_paise")
    refused(resign({**m, "conf": {**m["conf"], "lang": "fr"}}), "in which language")   # as a receipt's: one of the seven
    refused(resign({**m, "conf": {**m["conf"], "by": "otp"}}), "agreed in person")
    assert store.ingest_melt(*one.melt(p, sig, at(3), 20000, 9200))["ok"]
    refused(one.melt(p, sig, at(4), 20100, 9200), "already on the server")   # same number, another record
    refused(one.melt(p, sig, at(4), 20000, 9200, seq=2, prev=R.digest(m)), "was already melted")


def test_a_disputed_bar_and_a_broken_chain_raise_alerts(fresh):
    one = Phone("Counter 1")
    a, asig = one.buy(at(0), settle="melt")
    b, bsig = one.buy(at(1), settle="melt")
    m1, s1 = one.melt(a, asig, at(2), 20500, 9100, status="disputed")   # heavier than the 20.400 g piece, too
    res = store.ingest_melt(m1, s1)
    assert res["ok"] and any("family disagreed" in f for f in res["flags"]) and any("weighs more" in f for f in res["flags"])
    m2, s2 = one.melt(b, bsig, at(3), 20300, 9160, seq=2, prev=R.ZERO)   # should point at m1
    assert any("chain break" in f for f in store.ingest_melt(m2, s2)["flags"])
    kinds = {(x["kind"], x["ref"]) for x in store.alerts(seed.SHOP)}
    assert ("dispute", m1["id"]) in kinds and ("chain_break", m2["id"]) in kinds


@needs_node
def test_the_phones_melt_record_is_the_servers_byte_for_byte_and_syncs_with_its_receipt(fresh):
    rargs = dict(seq=1, prev=R.ZERO, shop=seed.SHOP, ts=at(0), staff="Counter 1", desc="Chain", huid="AB12C1",
                 hallmark="22K916", hallmark_bp=9160, gross_mg=20405, stones_mg=0, meter_bp=9142, rate_paise=1257470,
                 rate_src="IBJA 999 AM", rate_at=at(0), cut_bp=0)
    extra = dict(huid_src="manual", w_src="ai", w_conf=97, p_src="ai", p_conf=95, policy_bp=200, conf_by="otp",
                 conf_at=at(0), phone="+91******12", lang="hi", heard=True, status="confirmed")
    margs = dict(seq=1, prev=R.ZERO, ts=at(1), bar_mg=20311, bar_bp=9167, grains_mg=35, bar_src="ai", lang="kn",
                 heard=True, status="confirmed")
    run = subprocess.run(["node", "tests/js_sign.mjs", "melt", json.dumps({"receipt": {**rargs, **extra}, "melt": margs})],
                         cwd=ROOT, capture_output=True, text=True, encoding="utf-8", check=True, timeout=30)
    o = json.loads(run.stdout)
    rp, m = o["receipt"], o["melt"]
    assert R.canonical(rp) == R.canonical(seed.build_payload(kid=o["kid"], settle="melt", **rargs))
    py = seed.build_melt(kid=o["kid"], shop=seed.SHOP, staff="Counter 1", receipt=rp, receipt_hash=R.digest(rp),
                         receipt_code=R.receipt_code(rp, o["rsig"]), **margs)
    assert R.canonical(m) == R.canonical(py) and R.melt_problems(m) == []
    assert R.verify(rp, o["rsig"], o["jwk"]) and R.verify(m, o["msig"], o["jwk"])
    assert o["open"] == {"label": "Estimate, until the melt", "paise": rp["payout_paise"], "net": False, "pays": False,
                         "open": True}
    assert o["settled"]["label"] == "Family receives" and o["settled"]["paise"] == m["value_paise"]
    assert store.enrol(seed.SHOP, "JS phone", "Counter 1", o["jwk"])["kid"] == o["kid"]
    out = server.sync({"receipts": [{"payload": rp, "sig": o["rsig"]}], "melts": [{"payload": m, "sig": o["msig"]}]})
    assert out["results"][0]["ok"] and out["melts"] == [{"ok": True, "id": m["id"], "flags": [], "errors": []}]


# ------------------------------------------------------------------ the owner's dashboard and the demo shop
def test_the_owner_records_and_undoes_a_melt_with_the_pin(fresh):
    Phone("Counter 1").buy(at(0))
    body = {"shop": seed.SHOP, "bar_mg": 20000, "bar_bp": 9300, "src": "fire", "note": " evening   melt "}
    for over, code in (({"pin": "0000"}, 403), ({"pin": server.DEMO_PIN, "bar_bp": 0}, 400),
                       ({"pin": server.DEMO_PIN, "shop": "S-NOWHERE"}, 404)):
        with pytest.raises(HTTPException) as e:
            server.record_melt({**body, **over})
        assert e.value.status_code == code
    out = server.record_melt({**body, "pin": server.DEMO_PIN})
    mid = out["melt"]["id"]
    assert out["melt"]["note"] == "evening melt" and out["match"]["book"][0]["id"] == mid
    assert server.melt_book(seed.SHOP)["totals"]["melts"] == 1
    with pytest.raises(HTTPException) as e:
        server.undo_melt(mid, {"pin": "0000"})
    assert e.value.status_code == 403
    assert server.undo_melt(mid, {"pin": server.DEMO_PIN}) == {"ok": True}
    with pytest.raises(HTTPException) as e:
        server.undo_melt(mid, {"pin": server.DEMO_PIN})
    assert e.value.status_code == 404
    with pytest.raises(HTTPException) as e:
        server.sync({"receipts": [], "melts": {"a": 1}})
    assert e.value.status_code == 400


def set_clock(monkeypatch, clock: str):
    """The seed and the store read the time as if it were `clock` (IST)."""
    fake = datetime.fromisoformat(clock).replace(tzinfo=store.IST)

    class Clock(datetime):
        @classmethod
        def now(cls, tz=None):
            return fake

    monkeypatch.setattr(seed, "datetime", Clock)
    monkeypatch.setattr(store, "datetime", Clock)


def test_the_demo_shop_names_counter_1_and_leaves_counter_2_alone(monkeypatch):
    set_clock(monkeypatch, "2026-12-10T21:17")   # an evening: today's pieces wait in the pot (before the first
    seed.seed()                                    # exchange of the day there were none, and the melt below failed)
    mm = store.melt_match(seed.SHOP)
    assert verdicts(mm["attribution"]) == {"Counter 1": "short", "Counter 2": "within"}
    assert mm["attribution"]["meter"] is None and mm["tolerance_bp"] == 50
    kinds = {(x["kind"], x["ref"]) for x in store.alerts(seed.SHOP)}
    assert ("melt_short", "Counter 1") in kinds and {k for k, _ in kinds if k.startswith("melt_")} == {"melt_short"}
    detail = next(x["detail"] for x in store.alerts(seed.SHOP) if x["kind"] == "melt_short")
    assert f"{round(store.MELT_SURE * 100)}% sure" in detail and "more than the other counters' pieces" in detail
    piece = [x for x in mm["book"] if x["kind"] == "piece"]
    assert len(piece) == 1 and piece[0]["sim"]
    r = store.receipt(piece[0]["of_id"])
    assert r["payload"]["settle"] == "melt" and r["payload"]["cuts"][0]["bp"] == 0
    assert seed.demo_changes() == []
    pot = [p for p in store.unmelted(seed.SHOP) if not p["held"]]
    net, fine = sum(p["net_mg"] for p in pot), sum(p["fine_mg"] for p in pot)
    store.record_batch(seed.SHOP, round(net * 0.995), round(fine * 9990 / net / 0.995))
    assert "1 melt recorded on the dashboard" in seed.demo_changes()


@pytest.mark.parametrize("clock", ["2026-12-10T09:17", "2026-12-10T15:17", "2026-12-10T21:17", "2026-11-16T15:17",
                                   "2026-11-22T22:17", "2026-12-28T06:17"])
def test_the_demo_shop_tells_the_same_story_at_any_hour(monkeypatch, clock):
    """The demo shop is seeded when the server starts, at whatever hour that is. Before 10 Dec its one settled piece
    was missing in the mornings, the seed stopped in the afternoons (a 24K coin's bar tested over 100% gold), and
    Counter 2 read "Unclear" on about half the dates and hours, where the demo says it is within the tolerance."""
    set_clock(monkeypatch, clock)
    seed.seed()
    mm = store.melt_match(seed.SHOP)
    assert verdicts(mm["attribution"]) == {"Counter 1": "short", "Counter 2": "within"}
    assert mm["attribution"]["meter"] is None
    assert len([x for x in mm["book"] if x["kind"] == "piece"]) == 1
    bars = [x for x in mm["book"] if x["kind"] == "batch"]
    assert bars and all(len(x["by_staff"]) == 1 for x in bars)   # each counter's pieces in a bar of their own


def test_the_results_page_gets_the_simulated_measurements():
    m = json.loads(server.metrics().body)["melt_match"]
    assert m["simulated"] is True and m["sure"] == store.MELT_SURE and m["tolerance_bp"] == 50
    h = m["headline"]["short_150_2_counters_14_melts"]
    assert h["found"] > 0.8 and h["false_alarm_per_counter"] < 0.01
    assert m["honest_quarter"]["4 counters"]["honest_counter_ever_named"] < 0.02
    assert m["meter_case"]["4 counters"]["a_counter_named_instead"] < 0.02
