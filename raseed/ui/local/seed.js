// The demo shop and its week of simulated history, for the copy of Raseed that runs without a server (GitHub Pages).
// Mirrors raseed/seed.py, which explains what is built in and why: the same draws from the same random numbers, so on
// the same clock and keys both make the same receipts (tests/test_local_server.py). Every reading is marked simulated,
// and every receipt and melt goes through the checks in store.js, signed for real by keys made in this browser.
import * as K from "../shared/core.js";
import { DEFAULT_POLICY, iso, round } from "./store.js";

export const SHOP = "S-DEMO-MANDYA";
export const SAMPLE_RATE_SRC = "Sample rate (simulated)";
const ITEMS = [["Chain", 9160, "22K916"], ["Bangle", 9160, "22K916"], ["Ring", 7500, "18K750"], ["Earrings", 9160, "22K916"],
  ["Necklace", 9160, "22K916"], ["Mangalsutra", 9160, "22K916"], ["Coin", 9990, "24K999"], ["Anklet chain", 9160, "22K916"]];
const MELT_SHORT_BP = { "Counter 1": 150, "Counter 2": 15 }, MELT_NOISE_BP = 10, MELT_AT = "20:30:00";
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const at = (day, h, m) => `${day}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00+05:30`;
const day = (ms) => iso(ms).slice(0, 10);

/** Python's random.Random (the Mersenne Twister), seeded with a whole number or a string exactly as Python does it. */
export class PyRandom {
  static async of(seed) {
    if (typeof seed === "number") return new PyRandom([seed]);
    const text = new TextEncoder().encode(seed), sha = new Uint8Array(await crypto.subtle.digest("SHA-512", text)), b = [...text, ...sha], key = [];
    for (let i = b.length; i > 0; i -= 4) key.push(((b[i - 4] ?? 0) * 2 ** 24 + ((b[i - 3] ?? 0) << 16) + ((b[i - 2] ?? 0) << 8) + b[i - 1]) >>> 0);
    return new PyRandom(key);
  }
  constructor(key) {
    const mt = this.mt = new Uint32Array(624); this.i = 624; this.spare = null;
    mt[0] = 19650218; for (let i = 1; i < 624; i++) mt[i] = Math.imul(1812433253, mt[i - 1] ^ (mt[i - 1] >>> 30)) + i;
    let i = 1, j = 0;
    const step = () => { if (++i >= 624) { mt[0] = mt[623]; i = 1; } };
    for (let k = Math.max(624, key.length); k; k--) { mt[i] = (mt[i] ^ Math.imul(mt[i - 1] ^ (mt[i - 1] >>> 30), 1664525)) + key[j] + j; step(); if (++j >= key.length) j = 0; }
    for (let k = 623; k; k--) { mt[i] = (mt[i] ^ Math.imul(mt[i - 1] ^ (mt[i - 1] >>> 30), 1566083941)) - i; step(); }
    mt[0] = 0x80000000;
  }
  next() {
    const mt = this.mt;
    if (this.i >= 624) {
      for (let k = 0; k < 624; k++) { const y = (mt[k] & 0x80000000) | (mt[(k + 1) % 624] & 0x7fffffff); mt[k] = mt[(k + 397) % 624] ^ (y >>> 1) ^ (y & 1 ? 0x9908b0df : 0); }
      this.i = 0;
    }
    let y = mt[this.i++];
    y ^= y >>> 11; y ^= (y << 7) & 0x9d2c5680; y ^= (y << 15) & 0xefc60000; y ^= y >>> 18;
    return y >>> 0;
  }
  random() { const a = this.next() >>> 5, b = this.next() >>> 6; return (a * 67108864 + b) / 9007199254740992; }
  below(n) { const bits = 32 - Math.clz32(n); let r; do r = this.next() >>> (32 - bits); while (r >= n); return r; }
  randint(a, b) { return a + this.below(b - a + 1); }
  choice(xs) { return xs[this.below(xs.length)]; }
  uniform(a, b) { return a + (b - a) * this.random(); }
  gauss(mu, sigma) {
    let z = this.spare; this.spare = null;
    if (z === null) {
      const x = this.random() * 2 * Math.PI, g = Math.sqrt(-2 * Math.log(1 - this.random()));
      z = Math.cos(x) * g; this.spare = Math.sin(x) * g;
    }
    return mu + z * sigma;
  }
}

/** The demo shop's own two phones: { "Counter 1": { pair, jwk, kid }, ... }, made once in this browser and kept. */
export async function demoPhones(pairs) {
  const out = {};
  for (const [staff, pair] of Object.entries(pairs)) { const jwk = await K.publicJwk(pair); out[staff] = { pair, jwk, kid: await K.keyId(jwk) }; }
  return out;
}
export async function newDemoPairs() { return { "Counter 1": await K.newKeyPair(), "Counter 2": await K.newKeyPair() }; }

const huid = (rng) => Array.from({ length: 6 }, () => rng.choice("ABCDEFGHJKLMNPQRSTUVWXYZ0123456789")).join("");
const receiptOf = (r) => K.buildPayload({ huid_src: "manual", w_src: "ai", w_conf: 97, p_src: "ai", p_conf: 95, rate_stale: false, policy_bp: 200, approved: null,
  conf_at: r.ts, lang: "hi", heard: true, status: "confirmed", ...r });
/** Sign with the demo phone and put it through the ledger's checks. */
async function make(db, phone, payload, syncedAt) { return db.ingest(payload, await K.sign(phone.pair.privateKey, payload), null, syncedAt); }

/** The bar a pot of pieces gives in the simulation: weight (mg) and purity (bp). Melting burns off dirt, solder and oxides, never the gold. */
function simulatedBar(pot, rng) {
  let fine = pot.reduce((a, p) => a + p.fine_mg * (1 - (MELT_SHORT_BP[p.staff] || 0) / 10_000), 0);
  fine *= 1 + rng.gauss(0, MELT_NOISE_BP) / 10_000;
  const net = pot.reduce((a, p) => a + p.net_mg, 0), burnt = Math.min(net * rng.uniform(0.003, 0.008), (net - fine) * 0.9), bar_mg = round(net - Math.max(burnt, 0));
  return [bar_mg, Math.min(9999, round(fine * 10_000 / bar_mg))];
}
/** The demo shop's daily melts: each past day's pieces, each counter's in a bar of their own, from 20:30. */
async function meltDays(db, now, maxDays = 7) {
  const have = new Set(db.melts(SHOP).filter((m) => m.sim && m.kind === "batch").map((m) => m.ts.slice(0, 10))); let made = 0;
  for (let back = maxDays; back > 0; back--) {
    const d = day(now - back * DAY), start = `${d}T${MELT_AT}+05:30`; if (have.has(d)) continue;
    const staff = [...new Set(db.unmelted(SHOP, start).filter((p) => !p.held).map((p) => p.staff))].sort();
    for (const [i, who] of staff.entries()) {
      const ts = iso(Date.parse(start) + i * 10 * MIN), pot = db.unmelted(SHOP, ts).filter((p) => !p.held && p.staff === who);
      const [bar_mg, bar_bp] = simulatedBar(pot, await PyRandom.of(`${SHOP}:melt:${d}:${who}`));
      db.recordBatch(SHOP, bar_mg, bar_bp, { note: "Simulated melt", ts, staff: who, sim: true, check: false }); made++;
    }
  }
  if (made) db.meltCheck(SHOP);
  return made;
}

/** A fresh demo shop with a week of history. */
export async function seed(db, phones) {
  await db.reset(); db.upsertShop(SHOP, "Demo Jewellers", "Mandya");
  const rng = await PyRandom.of(42), now = Math.floor(db.clock() / 1000) * 1000, state = {}, plan = [];
  for (const [staff, p] of Object.entries(phones)) { await db.enrol(SHOP, `Counter phone ${staff.at(-1)}`, staff, p.jwk); state[staff] = { seq: 0, prev: K.ZERO }; }
  for (let back = 6; back >= 0; back--) {
    for (let n = back ? rng.randint(4, 7) : 5; n; n--) {
      const h = rng.randint(10, 19), m = rng.randint(0, 59), t = Date.parse(at(day(now - back * DAY), h, m));
      if (t <= now) plan.push(t);   // later today's exchanges come from topUp, in shop hours, as the day goes on
    }
  }
  plan.sort((a, b) => a - b);
  const clone = plan.length - 9, dispute = plan.length - 4, today = Date.parse(day(now)); let settled = null;
  for (const [i, t] of plan.entries()) {
    const staff = rng.random() < 0.45 ? "Counter 2" : "Counter 1", phone = phones[staff], st = state[staff], two = staff === "Counter 2", ts = iso(t);
    st.seq++; if (two && st.seq === 9) st.seq++;   // one receipt never synced: the numbering gap
    let [desc, hall_bp, hallmark] = rng.choice(ITEMS), h = huid(rng), gross = rng.choice([rng.randint(3000, 9000), rng.randint(9000, 25000), rng.randint(25000, 48000)]);
    let stones = rng.choice([0, 0, 0, rng.randint(100, 600)]); const meter = Math.min(hall_bp + rng.randint(-35, 25), 9995);
    let cut = 200, approved = null, settle = null;
    if (two) cut = rng.choice([300, 350, 380, 400, 300]);
    if (i === clone) [desc, hall_bp, hallmark, h, gross, stones] = ["Ring", 7500, "18K750", "XY9Z8W", 4120, 0];
    if (i === clone - 6) [desc, hall_bp, hallmark, h, gross, stones] = ["Bangle", 9160, "22K916", "XY9Z8W", 18650, 0];
    if (cut > 200 && rng.random() < 0.2) approved = "owner PIN";
    if (!settled && two && (today - Date.parse(day(t))) / DAY >= 2 && ![clone, clone - 6, dispute].includes(i) && !hallmark.startsWith("24K")) [settle, cut, approved] = ["melt", 0, null];
    const rate = 1250000 + rng.randint(-9000, 9000) + (6 - Math.floor((now - t) / DAY)) * 1500, conf_by = rng.random() < 0.2 ? "in_person" : "otp", phoneNo = `+91******${rng.randint(10, 99)}`;
    const payload = receiptOf({ kid: phone.kid, shop: SHOP, seq: st.seq, prev: st.prev, ts, staff, desc, huid: h, hallmark, hallmark_bp: hall_bp, gross_mg: gross, stones_mg: stones, meter_bp: meter,
      rate_paise: rate, rate_src: SAMPLE_RATE_SRC, rate_at: at(day(t), 11, 30), cut_bp: cut, approved, conf_by, status: i === dispute ? "disputed" : "confirmed", phone: phoneNo, settle });
    const res = await make(db, phone, payload, iso(t + rng.randint(1, 90) * MIN)); if (!res.ok) throw new Error("the demo shop's own receipt was refused: " + res.errors);
    st.prev = await K.digest(payload); if (settle) settled = { payload, code: res.code, staff, phone };
  }
  let melted = 0;
  if (settled) {   // melted alone an hour later, in front of the family: the bar tests a little under the meter
    const { payload: r, code, staff, phone } = settled, when = Date.parse(r.ts) + HOUR, bar_mg = round(r.w.net_mg * 0.996), counted = Math.round(r.w.net_mg * r.p.used_bp / 10_000);
    const melt = K.buildMelt({ kid: phone.kid, shop: SHOP, seq: 1, prev: K.ZERO, ts: iso(when), staff, receipt: r, receipt_hash: await K.digest(r), receipt_code: code, bar_mg,
      bar_bp: Math.min(9999, round(counted * 0.9985 * 10_000 / bar_mg)), bar_src: "ai", lang: r.conf.lang, heard: true, status: "confirmed" });
    const res = await db.ingestMelt(melt, await K.sign(phone.pair.privateKey, melt), iso(when + 5 * MIN)); if (!res.ok) throw new Error("the demo shop's own melt was refused: " + res.errors);
    melted++;
  }
  melted += await meltDays(db, now);
  return { shop: SHOP, receipts: plan.length, melts: melted, devices: Object.fromEntries(Object.entries(phones).map(([s, p]) => [s, p.kid])) };
}

/** When the demo shop's counters make exchanges on a day ("2026-12-30"), in shop hours: fixed for each date. */
async function shopDay(d) {
  const rng = await PyRandom.of(`${SHOP}:${d}`);
  return Array.from({ length: rng.randint(4, 7) }, () => { const h = rng.randint(10, 19); return Date.parse(at(d, h, rng.randint(0, 59))); }).sort((a, b) => a - b);
}
/** Keep the demo shop trading: the exchanges its phones made since the last one, at most a week back, so "today" and the 7-day
 *  figures never go stale. Nothing is deleted, and a revoked demo phone signs nothing. `rate` is the current rate. */
export async function topUp(db, phones, rate = null, maxDays = 7) {
  const now = Math.floor(db.clock() / 1000) * 1000, live = rate?.live ? rate : null, readAt = live ? Date.parse(live.at) : 0;
  const devs = Object.fromEntries(Object.entries(phones).filter(([, p]) => { const d = db.device(p.kid); return d && d.shop === SHOP && !d.revoked_at; })), names = Object.keys(devs).sort();
  if (!names.length) return 0;
  const last = db.lastTs(names.map((s) => devs[s].kid)), start = Math.max(last ? Date.parse(last) : 0, now - maxDays * DAY), policy = db.policy(SHOP).melting_loss_bp; let made = 0;
  for (let d = day(start); d <= day(now); d = day(Date.parse(at(d, 12, 0)) + DAY)) for (const t of await shopDay(d)) {
    if (!(start < t && t <= now)) continue;
    const ts = iso(t), rng = await PyRandom.of(`${SHOP}:${ts}`), staff = rng.random() < 0.45 && devs["Counter 2"] ? "Counter 2" : names[0], phone = devs[staff], dev = db.device(phone.kid);
    const [desc, hall_bp, hallmark] = rng.choice(ITEMS), cut = staff === "Counter 2" ? policy + rng.choice([100, 150, 180, 200, 100]) : policy, madeUp = 1250000 + rng.randint(-9000, 9000);
    const useLive = live && readAt <= t && t <= readAt + 6 * HOUR, h = huid(rng), gross = rng.choice([rng.randint(3000, 9000), rng.randint(9000, 25000), rng.randint(25000, 48000)]);
    const stones = rng.choice([0, 0, 0, rng.randint(100, 600)]), meter = Math.min(hall_bp + rng.randint(-35, 25), 9995), approved = cut > policy && rng.random() < 0.2 ? "owner PIN" : null;
    const conf_by = rng.random() < 0.2 ? "in_person" : "otp", phoneNo = `+91******${rng.randint(10, 99)}`;
    const payload = receiptOf({ kid: phone.kid, shop: SHOP, seq: (dev.last_seq || 0) + 1, prev: dev.last_hash || K.ZERO, ts, staff, desc, huid: h, hallmark, hallmark_bp: hall_bp, gross_mg: gross, stones_mg: stones,
      meter_bp: meter, rate_paise: useLive ? live.g24_paise : madeUp, rate_src: useLive ? live.src : SAMPLE_RATE_SRC, rate_at: useLive ? live.at : at(d, 11, 30), cut_bp: cut, policy_bp: policy, approved, conf_by, phone: phoneNo });
    if ((await make(db, phone, payload, iso(Math.min(now, t + rng.randint(1, 30) * MIN)))).ok) made++;
  }
  await meltDays(db, now, maxDays);   // yesterday's pieces, melted after closing
  return made;
}

/** What has been changed in the demo shop: the dashboard's Settings page names it beside the reset. */
export function demoChanges(db, phones) {
  const out = [], s = (n) => (n === 1 ? "" : "s"), reviewed = db.reviewedAlerts(SHOP, 100).length, policy = db.policy(SHOP);
  if (reviewed) out.push(`${reviewed} alert${s(reviewed)} marked reviewed`);
  for (const p of Object.values(phones)) { const d = db.device(p.kid); if (d && d.shop === SHOP && d.revoked_at) out.push(`${d.staff}'s phone revoked`); }
  if (Object.entries(DEFAULT_POLICY).some(([k, v]) => policy[k] !== v)) out.push("the posted policy edited");
  const typed = db.melts(SHOP).filter((m) => m.kind === "batch" && !m.sim).length;
  if (typed) out.push(`${typed} melt${s(typed)} recorded on the dashboard`);
  return out;
}
