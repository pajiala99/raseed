// The shop's ledger, for the copy of Raseed that runs without a server (GitHub Pages): the same checks as
// raseed/store.py, on lists kept in the visitor's own browser instead of SQLite. Mirrors store.py, message for message;
// tests/test_local_server.py compares the two, so change them together.
import * as K from "../shared/core.js";
import * as R from "./receipts.js";

/** A request the ledger refuses, with a message for the person who made it. */
export class Refused extends Error {
  constructor(status, detail) { super(detail); this.status = status; }
}
export const DEFAULT_POLICY = { melting_loss_bp: 200, owner_approval_above_bp: 200, staff_alert_margin_bp: 50, rate_stale_hours: 6, purity_agree_bp: 50, melt_tolerance_bp: 50 };
const POLICY_LIMITS = { melting_loss_bp: [0, 1000, "Melting loss", "bp"], owner_approval_above_bp: [0, 1000, "Owner approval threshold", "bp"],
  staff_alert_margin_bp: [0, 500, "Staff alert margin", "bp"], rate_stale_hours: [1, 48, "Rate freshness", "hours"],
  purity_agree_bp: [0, 200, "Purity agreement", "bp"], melt_tolerance_bp: [10, 300, "Melt tolerance", "bp"] };
const CASH_WARN = {
  cash_in_2l: "The family paid Rs 2 lakh or more in cash in one day: the shop that takes it faces a penalty of the same amount.",
  cash_out_10k: "The shop paid above Rs 10,000 in cash to one person in one day: it cannot count that as an expense.",
  cash_out_2l: "The family took Rs 2 lakh or more in cash in one day: whoever takes it faces a penalty of the same amount.",
};
export const BAR_SRC = { xrf: "XRF reading of the bar", fire: "fire assay", refiner: "refiner's certificate" };
const MELT_WINDOW_DAYS = 30, MELT_SIGMA_FLOOR_BP = 10, MELT_SURE_BP = 500, MELT_SURE = 0.95, MELT_SANITY_BP = 2500;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY = 86_400_000, IST_MS = 19_800_000;

// ------------------------------------------------------------------ small things Python does its own way
/** A moment (ms) as the ledger writes it: India's time, to the second. */
export const iso = (ms) => new Date(ms + IST_MS).toISOString().slice(0, 19) + "+05:30";
/** Python's round(): an exact half goes to the even number, where Math.round takes it up. */
export const round = (x) => { const f = Math.floor(x); return x - f === 0.5 ? (f % 2 ? f + 1 : f) : Math.round(x); };
/** Python's f"{x:.1f}": the same rule on an exact half in the last decimal kept. */
export function fixed(x, d) {
  const q = Math.abs(x) * 2 ** (d + 1);
  if (!(Number.isInteger(q) && q % 2 === 1)) return x.toFixed(d);
  const n = Math.floor(Math.abs(x) * 10 ** d);
  return (x < 0 ? "-" : "") + ((n % 2 ? n + 1 : n) / 10 ** d).toFixed(d);
}
const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const sortedBy = (xs, ...keys) => xs.map((x, i) => [x, i]).sort(([a, i], [b, j]) => {
  for (const k of keys) { const x = k(a), y = k(b); if (x !== y) return x < y ? -1 : 1; }
  return i - j;
}).map(([x]) => x);
/** Latest first, the later written first among equals, as SQLite reads its index backwards. */
const latest = (xs, key) => sortedBy(xs, key).reverse();
/** "2026-W52", the ISO week of a moment in India. */
function isoWeek(ms) {
  const d = new Date(ms + IST_MS), day = (d.getUTCDay() + 6) % 7;
  const thursday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day + 3)), first = Date.UTC(thursday.getUTCFullYear(), 0, 1);
  return `${thursday.getUTCFullYear()}-W${String(1 + Math.floor((thursday - first) / DAY / 7)).padStart(2, "0")}`;
}
const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k]]));

export const emptyState = () => ({ v: 1, shops: [], devices: [], receipts: [], alerts: [], melts: [], melted: [], next_alert: 1, topped: 0 });

/** Everything one request does to the ledger. `state` is the shop's data; `photos` keeps the receipt photos apart, so
 *  they aren't read and written with every request: { get(receiptId), put(receiptId, {kind: dataUrl}), clear() }. */
export class Store {
  constructor(state, photos, clock = Date.now) { this.s = state; this.photos = photos; this.clock = clock; this.dirty = false; }
  now() { return iso(this.clock()); }
  touch() { this.dirty = true; }

  async reset() {
    for (const k of Object.keys(this.s)) delete this.s[k];
    Object.assign(this.s, emptyState()); this.touch(); await this.photos.clear();
  }

  // ---------------------------------------------------------------- shop and policy
  upsertShop(id, name, town, policy = null) {
    this.s.shops = [...this.s.shops.filter((x) => x.id !== id), { id, name, town, policy: policy || { ...DEFAULT_POLICY } }]; this.touch();
  }
  shop(id) { const r = this.s.shops.find((x) => x.id === id); return r ? { id: r.id, name: r.name, town: r.town, policy: { ...DEFAULT_POLICY, ...r.policy } } : null; }
  policy(id) { return this.shop(id)?.policy || DEFAULT_POLICY; }
  setPolicy(shopId, policy) {
    const s = this.shop(shopId); if (!s) throw new Refused(404, "no such shop");
    const clean = {};
    for (const [k, v] of Object.entries(policy)) {
      if (!(k in DEFAULT_POLICY)) continue;
      const [lo, hi, name, unit] = POLICY_LIMITS[k], show = (n) => unit === "bp" ? `${n / 100}%` : `${n} hours`;
      if (typeof v !== "number" || Number.isNaN(v)) throw new Refused(400, `${name} must be a number`);
      if (!(lo <= v && v <= hi)) throw new Refused(400, `${name} must be between ${show(lo)} and ${show(hi)}`);
      clean[k] = Math.trunc(v);
    }
    const merged = { ...s.policy, ...clean };
    if (merged.owner_approval_above_bp < merged.melting_loss_bp) throw new Refused(400, `Owner approval must start at or above the posted melting loss (${merged.melting_loss_bp / 100}%)`);
    this.s.shops.find((x) => x.id === shopId).policy = merged; this.touch();
    return merged;
  }

  // ---------------------------------------------------------------- devices and keys
  async enrol(shopId, label, staff, jwk) {
    for (const [name, text] of [["label", label], ["staff name", staff]]) {
      if (!R.isStr(text) || !text.trim() || R.len(text) > R.MAX_TEXT || /[\u0000-\u001f\u007f]/.test(text)) throw new Refused(400, `the phone's ${name} must be one line of text, 1 to ${R.MAX_TEXT} characters`);
    }
    if (!R.isStr(shopId) || !this.shop(shopId)) throw new Refused(400, "no such shop");
    if (!R.isObj(jwk) || !["x", "y"].every((k) => R.isStr(jwk[k]))) throw new Refused(400, "bad key: send the phone's P-256 public key as a JWK");
    if (jwk.kty !== "EC" || jwk.crv !== "P-256") throw new Refused(400, "bad key: only EC P-256 keys are accepted");
    jwk = pick(jwk, ["kty", "crv", "x", "y"]);   // only the public coordinates are kept and published
    try { await crypto.subtle.importKey("jwk", { ...jwk, ext: true }, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]); }   // refuses a point that isn't on the curve
    catch { throw new Refused(400, "bad key: not a point on the P-256 curve"); }
    const kid = await K.keyId(jwk);
    if (!this.device(kid)) {
      this.s.devices.push({ kid, shop: shopId, label, staff, jwk, enrolled_at: this.now(), revoked_at: null, last_seq: 0, last_hash: null, last_sync: null }); this.touch();
    }
    return this.device(kid);
  }
  device(kid) { return this.s.devices.find((d) => d.kid === kid) || null; }
  devices(shopId = null) { return sortedBy(this.s.devices.filter((d) => !shopId || d.shop === shopId), (d) => d.enrolled_at); }
  revoke(kid) {
    const d = this.device(kid); d.revoked_at ??= this.now(); this.touch();
    const who = d.label.includes(d.staff) ? d.label : `${d.label} (${d.staff})`;
    this.addAlert("key_revoked", d.shop, kid, `Phone key ${kid} revoked`, `${who} can no longer sign new receipts. Receipts it signed before ${K.when(d.revoked_at)} still verify.`);
    return d;
  }
  publicKeys() { return this.devices().map((d) => pick(d, ["kid", "shop", "label", "jwk", "enrolled_at", "revoked_at"])); }

  // ---------------------------------------------------------------- alerts
  addAlert(kind, shop, ref, title, detail) {
    if (this.s.alerts.some((a) => a.kind === kind && a.ref === ref && a.status === "open")) return;
    this.s.alerts.push({ id: this.s.next_alert++, kind, shop, ref, title, detail, created_at: this.now(), status: "open", resolved_at: null, note: null }); this.touch();
  }
  alerts(shopId, status = "open") { return this.s.alerts.filter((a) => a.status === status && a.shop === shopId).reverse(); }
  resolveAlert(id, note = "") {
    if (!R.isStr(note) || R.len(note) > R.MAX_TEXT) throw new Refused(400, `The note can be at most ${R.MAX_TEXT} characters`);
    const a = this.s.alerts.find((x) => x.id === id && x.status === "open"); if (!a) return false;
    Object.assign(a, { status: "resolved", resolved_at: this.now(), note: note.split(/\s+/).filter(Boolean).join(" ") }); this.touch();
    return true;
  }
  reviewedAlerts(shopId, limit = 20) { return latest(this.s.alerts.filter((a) => a.status === "resolved" && a.shop === shopId), (a) => a.resolved_at || a.created_at).slice(0, limit); }

  // ---------------------------------------------------------------- sync: the checks
  /** Check one signed receipt from a phone and store it. Returns { ok, id, code, flags, errors }. */
  async ingest(payload, sig, photos = null, syncedAt = null) {
    const flags = [], no = (...errors) => ({ ok: false, id: R.isObj(payload) ? payload.id ?? null : null, errors });
    const bad = R.problems(payload); if (bad.length) return no(...bad);
    const { kid, ts, seq } = payload, dev = this.device(kid);
    if (!dev) return no("unknown key: this phone is not enrolled");
    if (dev.revoked_at && Date.parse(ts) >= Date.parse(dev.revoked_at)) return no(`key ${kid} was revoked at ${dev.revoked_at}; receipts signed after that are refused`);
    if (!R.isStr(sig) || !await K.verifySig(dev.jwk, payload, sig)) return no("signature does not match: the receipt was changed or signed by another key");
    if (Date.parse(ts) > (syncedAt ? Date.parse(syncedAt) : this.clock()) + DAY) return no("the receipt's time is more than a day ahead of the server's clock: check the phone's date and time");
    const hash = await K.digest(payload), known = this.s.receipts.find((r) => r.id === payload.id), code = await K.receiptCode(payload, sig);
    if (known && known.sig === sig) return { ok: true, id: payload.id, code: known.code, flags: ["already synced"] };
    if (known) {
      this.addAlert("chain_break", dev.shop, payload.id, `Two receipts numbered ${payload.id}`,
        `${dev.label} sent a second receipt with a number already kept (code ${known.code}); the second (code ${code}) was refused. Check which code the family was given.`);
      return no(`another receipt numbered ${payload.id} is already on the server (code ${known.code}): this one was not kept`);
    }
    const last = dev.last_seq || 0, from = dev.staff || dev.label, item = payload.item || {}, piece = item.desc || "a piece";
    if (seq > last + 1) {
      const one = seq - 1 === last + 1, gap = one ? `receipt ${last + 1}` : `receipts ${last + 1}-${seq - 1}`;
      flags.push(`numbering gap: ${gap} from ${kid} ${one ? "has" : "have"} not arrived`);
      this.addAlert("numbering_gap", dev.shop, `${kid}:${last + 1}-${seq - 1}`, `${from}'s phone: ${gap} never arrived`,
        "Receipts are numbered per phone. A gap means receipts were made but not synced, or deleted. Ask the counter to sync; if they never arrive, review that day's exchanges.");
    }
    const before = this.s.receipts.find((r) => r.kid === kid && r.seq === seq - 1);
    if (before && payload.prev !== before.hash) {
      flags.push("chain break: this receipt does not follow the previous one from this phone");
      this.addAlert("chain_break", dev.shop, payload.id, `Chain break at ${payload.id}`,
        "The receipt's link to the previous one doesn't match. Someone may have made two different receipts with the same number.");
    }
    const huid = (item.huid || "").toUpperCase(), net_mg = payload.w.net_mg, melting = payload.cuts.filter((c) => c.k === "melting_loss");
    if (huid) for (const other of this.s.receipts.filter((r) => r.huid === huid)) {
      if (other.item === item.desc && Math.abs(other.net_mg - net_mg) <= Math.max(200, net_mg * 0.03)) continue;   // the same piece
      flags.push(`repeated HUID ${huid}: also on ${other.id} (${other.item}, ${K.grams(other.net_mg)} g)`);
      const where = other.shop === dev.shop ? `from ${other.staff || "a counter"}, ${+other.ts.slice(8, 10)} ${MONTHS[+other.ts.slice(5, 7) - 1]}` : "at another Raseed shop";
      this.addAlert("repeated_huid", dev.shop, huid, `HUID ${huid} seen on two different pieces`,
        `Two different pieces carry it: ${piece} (${K.grams(net_mg)} g) from ${from}, and ${other.item} (${K.grams(other.net_mg)} g) ${where}. Resale or repair can explain it; check the piece before accepting. Official HUID checks: BIS CARE.`);
    }
    const status = payload.status ?? "confirmed";
    if (status === "disputed") {
      flags.push("family disagreed: hold the piece for a re-test before melting");
      this.addAlert("dispute", dev.shop, payload.id, `Family asked for a re-test: ${piece} from ${from}`,
        "The family disagreed with a reading. Keep the piece unmelted and take it to a BIS-recognised Assaying & Hallmarking Centre with the receipt.");
    }
    if (payload.p.check === "expert") {   // spot readings that disagree
      const p = payload.p, two = p.src === "touchstone" ? "touchstone estimates" : "meter readings";
      flags.push("purity readings disagree: expert check before melting");
      this.addAlert("expert_check", dev.shop, payload.id, `Expert check before melting: ${piece} from ${from}`,
        `Two ${two} at different spots disagree (${K.pct(p.meter_bp || 0)}% and ${K.pct(p.spot2_bp || 0)}%${item.hallmark ? ", hallmark " + item.hallmark : ", no hallmark"}). Plating or mixed metal can do this. Keep the piece unmelted until an expert has checked it.`);
    }
    const warn = String(payload.pay?.warn || "").split(",").filter(Boolean), cash = warn.filter((c) => c in CASH_WARN).map((c) => CASH_WARN[c]);
    if (cash.length && status === "confirmed") {
      flags.push("cash over a tax limit: " + cash.join(" "));
      this.addAlert("cash_limit", dev.shop, payload.id, `Cash over a tax limit: ${piece} from ${from}`, cash.join(" ") + " The counter saw this warning before signing. A record, not tax advice.");
    }
    if (warn.includes("pan")) flags.push("above Rs 2 lakh with no PAN or Form No. 97 noted");
    const lm = payload.lm;   // the scale's Legal Metrology verification, as the shop declared it
    if (lm && lm.until < ts.slice(0, 10)) {
      flags.push(`the scale's Legal Metrology verification had lapsed (valid to ${lm.until}, as declared)`);
      this.addAlert("scale_lapsed", dev.shop, `${kid}:${lm.until}`, `Scale verification lapsed on ${dev.label}`,
        `${payload.id} was weighed on a scale whose Legal Metrology verification ran to ${lm.until} (certificate ${lm.cert}, as the shop declared it). Get the scale re-verified by the state Legal Metrology department, then note the new certificate on the phone.`);
    }
    const policy = this.policy(dev.shop);
    for (const c of melting) if (c.bp > policy.owner_approval_above_bp && !c.approved) flags.push("cut above the posted policy without owner approval");
    const row = { id: payload.id, kid, shop: dev.shop, seq, prev: payload.prev ?? null, hash, payload, sig, code, ts, synced_at: syncedAt || this.now(), status, staff: payload.staff ?? "",
      huid, item: item.desc ?? "", net_mg, cut_bp: sum(melting.map((c) => c.bp)), payout_paise: payload.payout_paise, flags, settle: payload.settle ?? null };
    this.s.receipts.push(row); this.touch();
    if (seq > last) Object.assign(dev, { last_seq: seq, last_hash: hash, last_sync: this.now() });
    const prints = payload.ph || {}, sent = R.isObj(photos) ? Object.entries(photos).filter(([k, v]) => R.photoOk(k, v)) : [], keep = {};
    for (const [kind, url] of sent) {
      if (kind in prints && await R.photoSha(url) !== prints[kind]) {
        flags.push(`${kind} photo does not match its signed fingerprint: not kept`);
        this.addAlert("photo_mismatch", dev.shop, payload.id, `Photo changed on ${payload.id}`,
          `The ${kind} photo sent with this receipt is not the one the phone signed. It was not kept. Ask the counter which phone sent it and check the exchange.`);
      } else keep[kind] = url;
    }
    if (Object.keys(keep).length) await this.photos.put(payload.id, keep);
    for (const kind of Object.keys(prints).sort()) if (!sent.some(([k]) => k === kind)) flags.push(`${kind} photo not received`);
    this.staffCheck(dev.shop, row.staff);
    return { ok: true, id: payload.id, code, flags, errors: [] };
  }

  /** A staff member's average melting-loss cut this week above the posted policy. A piece settled on its melted bar takes no cut, so it is left out. */
  staffCheck(shopId, staff, days = 7) {
    if (!staff) return;
    const policy = this.policy(shopId), since = iso(this.clock() - days * DAY), rows = this.s.receipts.filter((r) => r.shop === shopId && r.staff === staff && r.ts >= since && !r.settle);
    if (rows.length < 3) return;
    const avg = sum(rows.map((r) => r.cut_bp)) / rows.length;
    if (avg > policy.melting_loss_bp + policy.staff_alert_margin_bp) {
      this.addAlert("staff_over_policy", shopId, `${staff}:${isoWeek(this.clock())}`, `${staff}: melting loss averaged ${fixed(avg / 100, 1)}% this week`,
        `Posted policy is ${fixed(policy.melting_loss_bp / 100, 1)}%. ${rows.length} exchanges in the last ${days} days. Review them with the staff member.`);
    }
  }

  // ---------------------------------------------------------------- reading
  lastTs(kids) { return this.s.receipts.filter((r) => kids.includes(r.kid)).reduce((m, r) => m === null || r.ts > m ? r.ts : m, null); }
  receipts(shopId, limit = 200) { return latest(this.s.receipts.filter((r) => r.shop === shopId), (r) => r.ts).slice(0, limit); }
  receiptsSignedBy(kids, limit = 50) { return latest(this.s.receipts.filter((r) => kids.includes(r.kid)), (r) => r.ts).slice(0, limit); }
  /** By receipt id, or by its 8-character code typed any way a family might: "fyb6 9fcr", "FYB69FCR", "FYB6-9FCR". */
  async receipt(ref) {
    ref = ref.trim().toUpperCase();
    const compact = ref.replace(/[^\p{L}\p{N}]/gu, ""), code = compact.length === 8 ? `${compact.slice(0, 4)}-${compact.slice(4)}` : ref;
    const r = this.s.receipts.find((x) => x.id.toUpperCase() === ref || x.code === code);
    return r ? { ...r, photos: await this.photos.get(r.id) || {} } : null;
  }
  huidRegister(shopId) {
    return latest(this.s.receipts.filter((r) => r.shop === shopId && r.huid !== ""), (r) => r.ts).map((r) => ({ huid: r.huid, item: r.item, hallmark: r.payload.item?.hallmark ?? "", net_mg: r.net_mg,
      direction: (r.payload.kind ?? "exchange") === "exchange" ? "in" : "out", receipt: r.id, ts: r.ts, status: r.status === "disputed" ? "hold: re-test" : "exchanged in", staff: r.staff || "" }));
  }
  summary(shopId) {
    const today = this.now().slice(0, 10), since = iso(this.clock() - 7 * DAY), rows = this.s.receipts.filter((r) => r.shop === shopId && r.ts >= since), policy = this.policy(shopId);
    const paid = new Map(this.s.melts.filter((m) => m.shop === shopId && m.kind === "piece").map((m) => [m.of_id, m.value_paise]));
    const payout = (r) => r.settle && paid.has(r.id) ? paid.get(r.id) : r.payout_paise;   // what a settled piece was finally paid
    const cuts = rows.filter((r) => !r.settle), todays = rows.filter((r) => r.ts.slice(0, 10) === today), byDay = {}, byStaff = {};
    for (const r of rows) { const d = byDay[r.ts.slice(0, 10)] ??= { n: 0, payout_paise: 0 }; d.n++; d.payout_paise += payout(r); }
    for (const r of rows) { const s = byStaff[r.staff || "unknown"] ??= { n: 0, sum: 0, cuts: 0 }; s.n++; if (!r.settle) { s.sum += r.cut_bp; s.cuts++; } }
    return {
      today: { n: todays.length, payout_paise: sum(todays.map(payout)) },
      week: { n: rows.length, avg_cut_bp: cuts.length ? round(sum(cuts.map((r) => r.cut_bp)) / cuts.length) : 0, policy_bp: policy.melting_loss_bp,
        otp_share: rows.length ? Number(fixed(rows.filter((r) => r.payload.conf?.by === "otp").length / rows.length, 3)) : 0,
        disputes: rows.filter((r) => r.status === "disputed").length, flagged: rows.filter((r) => r.flags.length).length },
      by_day: Object.keys(byDay).sort().map((day) => ({ day, ...byDay[day] })),
      by_staff: Object.keys(byStaff).sort().map((staff) => ({ staff, n: byStaff[staff].n, avg_cut_bp: byStaff[staff].cuts ? round(byStaff[staff].sum / byStaff[staff].cuts) : 0 })),
      open_alerts: this.alerts(shopId).length,
    };
  }

  // ---------------------------------------------------------------- Melt match: what the melts gave back
  /** The pieces a shop bought and has not melted yet, oldest first: fine gold counted, and why each is held. */
  unmelted(shopId, until = null) {
    const gone = new Set(this.s.melted.map((m) => m.receipt_id));
    return sortedBy(this.s.receipts.filter((r) => r.shop === shopId && !gone.has(r.id) && (!until || r.ts <= until) && (r.payload.kind ?? "exchange") === "exchange"), (r) => r.ts, (r) => r.id)
      .map((r) => ({ id: r.id, ts: r.ts, staff: r.staff || "unknown", net_mg: r.net_mg, fine_mg: fineMg(r.payload), cut_bp: r.cut_bp, held: held(r.payload, r.status), item: r.payload.item?.desc || "a piece" }));
  }
  /** The owner records a melt of the pot: every unmelted piece bought up to `ts` that is not held (only `staff`'s, when given), and the bar it gave. */
  recordBatch(shopId, bar_mg, bar_bp, { src = "xrf", note = "", ts = null, staff = null, sim = false, check = true, sure = false } = {}) {
    const no = (why) => { throw new Refused(400, why); };
    if (!this.shop(shopId)) throw new Refused(404, "no such shop");
    if (!(R.isInt(bar_mg) && bar_mg >= 1 && bar_mg <= 1e8)) no("The bar's weight must be between 0.001 g and 100 kg");
    if (!(R.isInt(bar_bp) && bar_bp >= 1 && bar_bp <= 10_000)) no("The bar's purity must be between 0.01% and 100%");
    if (!Object.keys(BAR_SRC).includes(src)) no("Say how the bar's purity was found: " + Object.values(BAR_SRC).join(", "));
    if (!R.isStr(note) || R.len(note) > R.MAX_TEXT) no(`The note can be at most ${R.MAX_TEXT} characters`);
    if (staff !== null && (!R.isStr(staff) || R.len(staff) > R.MAX_TEXT)) no("Name the counter whose pieces were melted, or none for all");
    ts ||= this.now();
    if (!(R.isStr(ts) && R.TS_RE.test(ts))) no("The melt's time must be like 2026-12-07T20:30:00+05:30");
    const pot = this.unmelted(shopId, ts).filter((p) => !p.held && (staff === null || p.staff === staff));
    if (!pot.length) no("No unmelted pieces to melt" + (staff ? ` from ${staff}` : ""));
    const net = sum(pot.map((p) => p.net_mg)), counted = sum(pot.map((p) => p.fine_mg)), got = R.halfUp(bar_mg * bar_bp, 10_000), off = Math.abs(counted - got) * 10_000;
    if (bar_mg > net) no(`The bar can't weigh more than ${pot.length === 1 ? "the piece" : `the ${pot.length} pieces`} that went in (${K.grams(net)} g): check the weight`);
    if (off > MELT_SANITY_BP * counted) no(`The bar's fine gold (${K.grams(got)} g) is more than ${MELT_SANITY_BP / 100}% off the ${K.grams(counted)} g counted at the counter: check the weight and purity typed`);
    if (off > MELT_SURE_BP * counted && !sure) no(`The bar's fine gold (${K.grams(got)} g) is ${fixed(off / counted / 100, 1)}% ${got < counted ? "short of" : "over"} the ${K.grams(counted)} g counted at the counter. Check the weight and purity typed; if they are right, record it anyway.`);
    const head = `MB-${ts.slice(0, 10).replaceAll("-", "")}-`;   // numbered after the day's highest, so an undone melt's number isn't used twice
    const id = head + (this.s.melts.filter((m) => m.kind === "batch" && m.id.startsWith(head)).reduce((n, m) => Math.max(n, +m.id.slice(head.length)), 0) + 1);
    this.s.melts.push({ id, shop: shopId, kind: "batch", ts, bar_mg, bar_bp, src, counted_mg: counted, got_mg: got, n: pot.length, note: note.split(/\s+/).filter(Boolean).join(" "), sim: !!sim, of_id: null,
      value_paise: null, kid: null, seq: null, payload: null, sig: null, hash: null, status: "confirmed", flags: [], created_at: this.now() });
    for (const p of pot) this.s.melted.push({ receipt_id: p.id, melt_id: id, staff: p.staff, counted_mg: p.fine_mg });
    this.touch();
    if (check) this.meltCheck(shopId);
    return this.melt(id);
  }
  /** Take back a melt the owner recorded: its pieces go back to the pot. A piece's own signed melt is never undone here. */
  undoBatch(id) {
    if (!this.s.melts.some((m) => m.id === id && m.kind === "batch")) return false;
    this.s.melted = this.s.melted.filter((m) => m.melt_id !== id); this.s.melts = this.s.melts.filter((m) => m.id !== id); this.touch();
    return true;
  }
  /** Check one signed melt record (a piece settled after melting, melted alone) and store it. Returns { ok, id, flags, errors }. */
  async ingestMelt(payload, sig, syncedAt = null) {
    const mid = R.isObj(payload) ? payload.id ?? null : null, no = (...errors) => ({ ok: false, id: mid, errors }), flags = [];
    const bad = R.meltProblems(payload); if (bad.length) return no(...bad);
    const dev = this.device(payload.kid), { of, bar, ts } = payload;
    if (!dev) return no("unknown key: this phone is not enrolled");
    if (dev.revoked_at && Date.parse(ts) >= Date.parse(dev.revoked_at)) return no(`key ${dev.kid} was revoked at ${dev.revoked_at}; melt records signed after that are refused`);
    if (!R.isStr(sig) || !await K.verifySig(dev.jwk, payload, sig)) return no("signature does not match: the melt record was changed or signed by another key");
    if (Date.parse(ts) > (syncedAt ? Date.parse(syncedAt) : this.clock()) + DAY) return no("the melt's time is more than a day ahead of the server's clock: check the phone's date and time");
    const known = this.s.melts.find((m) => m.id === mid);
    if (known) return known.sig === sig ? { ok: true, id: mid, flags: ["already synced"], errors: [] } : no(`another melt record numbered ${mid} is already on the server: this one was not kept`);
    const r = this.s.receipts.find((x) => x.id === of.id); if (!r) return no(`receipt ${of.id} has not reached the server: sync it first`);
    const errors = [], done = this.s.melted.find((m) => m.receipt_id === of.id);
    if (r.shop !== dev.shop) errors.push("the receipt is another shop's");
    if (r.payload.settle !== "melt") errors.push("that receipt was not settled after melting: its amount was final at the counter");
    if (of.hash !== r.hash || of.code !== r.code) errors.push("the melt record does not name that receipt's own SHA-256 and code");
    if (payload.fine.counted_mg !== fineMg(r.payload)) errors.push("fine.counted_mg is not the fine gold the receipt counted");
    if (payload.rate.g24_paise !== r.payload.rate?.g24_paise) errors.push("the melt must use the receipt's own rate, the one the family agreed to");
    if (Date.parse(ts) < Date.parse(r.ts)) errors.push("the melt cannot be earlier than the receipt");
    if (done) errors.push(`${of.id} was already melted (${done.melt_id})`);
    if (errors.length) return no(...errors);
    const prev = this.s.melts.find((m) => m.kid === dev.kid && m.seq === payload.seq - 1);
    if (prev && payload.prev !== prev.hash) {
      flags.push("chain break: this melt record does not follow the previous one from this phone");
      this.addAlert("chain_break", dev.shop, mid, `Chain break at ${mid}`, "The melt record's link to the previous one from this phone doesn't match.");
    }
    if (bar.mg > r.net_mg) flags.push("the bar weighs more than the piece did at the counter");
    if (payload.status === "disputed") {
      flags.push("family disagreed with the bar's reading: re-test the bar");
      this.addAlert("dispute", dev.shop, mid, `Re-test asked on the bar of ${of.id}`,
        "The family disagreed with the melted bar's reading. Keep the bar and have it tested at a BIS-recognised Assaying & Hallmarking Centre with the receipt.");
    }
    this.s.melts.push({ id: mid, shop: dev.shop, kind: "piece", ts, bar_mg: bar.mg, bar_bp: bar.bp, src: bar.src, counted_mg: payload.fine.counted_mg, got_mg: payload.fine.got_mg, n: 1, note: "", sim: bar.sim,
      of_id: of.id, value_paise: payload.value_paise, kid: dev.kid, seq: payload.seq, payload, sig, hash: await K.digest(payload), status: payload.status, flags, created_at: syncedAt || this.now() });
    this.s.melted.push({ receipt_id: of.id, melt_id: mid, staff: r.staff || "unknown", counted_mg: payload.fine.counted_mg }); this.touch();
    this.meltCheck(dev.shop);
    return { ok: true, id: mid, flags, errors: [] };
  }
  meltRow(m) {
    const by = {};
    for (const x of this.s.melted) if (x.melt_id === m.id) { const s = by[x.staff] ??= { staff: x.staff, n: 0, counted_mg: 0 }; s.n++; s.counted_mg += x.counted_mg; }
    return { ...m, short_bp: m.counted_mg ? round((m.counted_mg - m.got_mg) * 10_000 / m.counted_mg) : 0, by_staff: Object.keys(by).sort().map((k) => by[k]) };
  }
  melt(id) { const m = this.s.melts.find((x) => x.id === id); return m ? this.meltRow(m) : null; }
  melts(shopId, { since = null, limit = 500 } = {}) {
    return sortedBy(this.s.melts.filter((m) => m.shop === shopId && (!since || m.ts >= since)), (m) => m.ts, (m) => m.id).reverse().slice(0, limit).map((m) => this.meltRow(m));
  }
  meltedIn(receiptId) { const m = this.s.melted.find((x) => x.receipt_id === receiptId); return m ? this.melt(m.melt_id) : null; }
  pieceMelt(receiptId) { const m = this.s.melts.find((x) => x.of_id === receiptId && x.kind === "piece"); return m ? this.meltRow(m) : null; }

  /** Everything the owner's Melt match page shows. */
  meltMatch(shopId) {
    const tol = this.policy(shopId).melt_tolerance_bp, since = iso(this.clock() - MELT_WINDOW_DAYS * DAY), book = this.melts(shopId, { limit: 200 }), recent = book.filter((m) => m.ts >= since);
    const attribution = attribute(this.melts(shopId, { since }).map((m) => ({ counted_mg: m.counted_mg, got_mg: m.got_mg, by_staff: Object.fromEntries(m.by_staff.map((s) => [s.staff, s.counted_mg])),
      pieces: Object.fromEntries(m.by_staff.map((s) => [s.staff, s.n])) })), tol);
    const batches = recent.filter((m) => m.kind === "batch"), ids = new Set(batches.map((m) => m.id)), cut = new Map(this.s.receipts.map((r) => [r.id, r.cut_bp]));
    const charged = this.s.melted.filter((m) => ids.has(m.melt_id) && cut.has(m.receipt_id)), tot = sum(charged.map((m) => m.counted_mg));
    const pot = this.unmelted(shopId), free = pot.filter((p) => !p.held), staff = [...new Set(free.map((p) => p.staff))].sort(), of = (xs, k) => sum(xs.map((x) => x[k]));
    const c = of(recent, "counted_mg"), g = of(recent, "got_mg"), bc = of(batches, "counted_mg"), bg = of(batches, "got_mg");
    return {
      tolerance_bp: tol, window_days: MELT_WINDOW_DAYS, book: book.slice(0, 60).map(({ sig, payload, ...m }) => m), attribution,
      totals: { melts: recent.length, counted_mg: c, got_mg: g, short_bp: c ? round((c - g) * 10_000 / c) : null, batch_short_bp: bc ? round((bc - bg) * 10_000 / bc) : null,
        charged_bp: tot ? round(sum(charged.map((m) => cut.get(m.receipt_id) * m.counted_mg)) / tot) : null },
      pot: { n: free.length, fine_mg: of(free, "fine_mg"), net_mg: of(free, "net_mg"), staff,
        by_staff: Object.fromEntries(staff.map((s) => { const own = free.filter((p) => p.staff === s); return [s, { n: own.length, fine_mg: of(own, "fine_mg"), net_mg: of(own, "net_mg") }]; })),
        held: pot.filter((p) => p.held).map((p) => ({ id: p.id, staff: p.staff, why: p.held, fine_mg: p.fine_mg, item: p.item, net_mg: p.net_mg })) },
      sources: BAR_SRC,
    };
  }
  /** Alerts from the melts: a counter whose pieces come up short (or over) beyond the others', and what every counter not named shares. */
  meltCheck(shopId) {
    const { attribution: att, tolerance_bp: tol } = this.meltMatch(shopId); if (!att.enough) return;
    const pct = (bp) => `${fixed(Math.abs(bp) / 100, 1)}%`, named = att.staff.filter((s) => s.verdict === "short" || s.verdict === "over"), sure = `${round(att.sure * 100)}% sure`;
    for (const s of named) {
      const gap = `, ${pct(s.apart_bp)} ${s.verdict === "short" ? "more" : "less"} than the other counters' pieces`;
      if (s.verdict === "short") this.addAlert("melt_short", shopId, s.staff, `${s.staff}: pieces come up ${pct(s.beta_bp)} short in the melt`,
        `Across ${s.melts} melts in ${MELT_WINDOW_DAYS} days, the ${s.pieces} pieces ${s.staff} bought gave back ${pct(s.beta_bp)} less fine gold than was counted at the counter${gap} (give or take ${pct(s.band_bp)}, ${sure}; the shop allows ${pct(tol)}). Purity read high, a piece swapped or gold kept back before the melt all look like this. Re-test a few of this counter's pieces before the next melt, or melt them apart.`);
      else this.addAlert("melt_over", shopId, s.staff, `${s.staff}: pieces give back ${pct(s.beta_bp)} more than counted`,
        `Across ${s.melts} melts in ${MELT_WINDOW_DAYS} days, the pieces ${s.staff} bought gave back ${pct(s.beta_bp)} more fine gold than was counted${gap} (give or take ${pct(s.band_bp)}, ${sure}). Families may have been paid on purity read below the truth. Check this counter's readings against a known sample.`);
    }
    if (att.meter) {
      const way = att.meter, where = att.counters === 1 ? "the counter" : named.length ? "the other counters" : "every counter";
      this.addAlert("melt_meter", shopId, `${shopId}:${way}`, `Melts come up ${pct(att.shop_bp)} ${way === "short" ? "short of" : "over"} what was counted, at ${where}`,
        `Across ${att.melts} melts in ${MELT_WINDOW_DAYS} days the pieces bought at ${where} gave back ${way === "short" ? "less" : "more"} fine gold than was counted, beyond the ${pct(tol)} tolerance. When counters are off alike, check the purity meter against a known sample, and how the bars are melted and tested, before looking at staff.${way === "over" ? " Readings below the true purity underpay families." : ""}`);
    }
  }
}

/** The fine gold the counter counted in a piece: its net weight times the purity it was paid on, in mg. */
export const fineMg = (p) => R.halfUp((p.w?.net_mg || 0) * (p.p?.used_bp || 0), 10_000);
/** Why a piece stays out of the shop's melting pot, or "" when it may go in. */
const held = (p, status) => status === "disputed" ? "re-test asked" : p.p?.check === "expert" ? "expert check" : p.settle === "melt" ? "melts alone" : "";

// ------------------------------------------------------------------ the split across counters (store.attribute explains it)
function inverse(a) {   // Gauss-Jordan with partial pivoting; null when two counters are never apart in any melt
  const n = a.length, m = a.map((row, i) => [...row, ...row.map((_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < n; c++) {
    let piv = c; for (let i = c; i < n; i++) if (Math.abs(m[i][c]) > Math.abs(m[piv][c])) piv = i;
    if (Math.abs(m[piv][c]) < 1e-9) return null;
    [m[c], m[piv]] = [m[piv], m[c]];
    const d = m[c][c]; m[c] = m[c].map((x) => x / d);
    for (let i = 0; i < n; i++) if (i !== c && m[i][c]) { const f = m[i][c]; m[i] = m[i].map((x, j) => x - f * m[c][j]); }
  }
  return m.map((row) => row.slice(n));
}
const T95 = [12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.160, 2.145, 2.131, 2.120, 2.110, 2.101, 2.093, 2.086, 2.080, 2.074, 2.069, 2.064, 2.060, 2.056, 2.052, 2.048, 2.045, 2.042];
const tBand = (df) => df <= 30 ? T95[df - 1] : 1.96 + (1.96 ** 3 + 1.96) / (4 * df);

export function attribute(batches, tol) {
  const rows = batches.filter((b) => b.counted_mg > 0), staff = [...new Set(rows.flatMap((b) => Object.keys(b.by_staff)))].sort(), n = rows.length, k = staff.length, ix = [...staff.keys()];
  const out = { melts: n, counters: k, need: k + 2, enough: false, sigma_bp: null, sure: MELT_SURE, meter: null, shop_bp: null, shop_band_bp: null, staff: [] };
  if (!k) return out;
  const S = rows.map((b) => staff.map((s) => (b.by_staff[s] || 0) / b.counted_mg)), r = rows.map((b) => (b.counted_mg - b.got_mg) * 10_000 / b.counted_mg);
  const inv = n >= k + 2 ? inverse(ix.map((p) => ix.map((q) => sum(S.map((row) => row[p] * row[q]))))) : null;
  const pieces = staff.map((s) => sum(rows.map((b) => b.pieces[s] || 0))), counted = staff.map((s) => sum(rows.map((b) => b.by_staff[s] || 0))), inMelts = staff.map((s) => rows.filter((b) => b.by_staff[s]).length);
  if (!inv) {
    out.staff = ix.map((p) => ({ staff: staff[p], beta_bp: null, se_bp: null, band_bp: null, apart_bp: null, verdict: "wait", melts: inMelts[p], pieces: pieces[p], counted_mg: counted[p] }));
    return out;
  }
  const y = ix.map((p) => sum(S.map((row, i) => row[p] * r[i]))), beta = ix.map((p) => sum(ix.map((q) => inv[p][q] * y[q])));
  const rss = sum(S.map((row, i) => (r[i] - sum(ix.map((p) => row[p] * beta[p]))) ** 2)), sigma = Math.max(Math.sqrt(rss / (n - k)), MELT_SIGMA_FLOOR_BP), t = tBand(n - k);
  const est = (coef) => {   // a weighted sum of the betas, and its band's half-width
    const v = sum(ix.flatMap((p) => ix.map((q) => coef[p] * inv[p][q] * coef[q])));
    return [sum(ix.map((p) => coef[p] * beta[p])), t * sigma * Math.sqrt(Math.max(v, 0))];
  };
  const pooled = (group) => { const tot = sum(group.map((q) => counted[q])); return ix.map((q) => group.includes(q) ? counted[q] / tot : 0); };
  const unit = (p) => ix.map((q) => (q === p ? 1 : 0)), own = ix.map((p) => est(unit(p))), way = own.map(([b, h]) => b - h > tol ? "short" : b + h < -tol ? "over" : null);
  const gap = (p, group) => { const others = group.filter((q) => q !== p); if (!others.length) return [null, null]; const w = pooled(others); return est(unit(p).map((x, q) => x - w[q])); };
  const meterOf = (group) => {   // every counter in group off beyond the tolerance the same way, the pooled band clearing it
    if (!group.length) return [null, null, null];
    const [mu, h] = est(pooled(group));
    for (const [side, sign] of [["short", 1], ["over", -1]]) if (group.every((p) => sign * own[p][0] > tol) && sign * mu - h > tol) return [side, mu, h];
    return [null, mu, h];
  };
  let [meter, mu, h] = meterOf(ix); const named = {};
  if (meter === null) ix.forEach((p) => { if (way[p]) named[p] = way[p]; });   // some counter's pieces come out right, so the meter reads right
  else {   // every counter off alike: a counter is named only for what it does not share with the rest
    for (;;) {
      const free = ix.filter((p) => !(p in named)); let best = null;
      for (const p of free) {
        const [d, hd] = gap(p, free), sign = { short: 1, over: -1 }[way[p]];
        if (d !== null && sign && sign * d - hd > tol && (best === null || sign * d - hd > best[0])) best = [sign * d - hd, p];
      }
      if (best === null) break;
      named[best[1]] = way[best[1]];
    }
    [meter, mu, h] = meterOf(ix.filter((p) => !(p in named)));
  }
  Object.assign(out, { enough: true, sigma_bp: Number(fixed(sigma, 1)), meter, shop_bp: mu === null ? null : round(mu), shop_band_bp: h === null ? null : round(h) });
  out.staff = ix.map((p) => {
    const [b, hb] = own[p], d = gap(p, ix)[0];
    return { staff: staff[p], beta_bp: round(b), se_bp: round(hb / t), band_bp: round(hb), apart_bp: d === null ? null : round(d),
      verdict: named[p] || (meter ? "shop" : Math.abs(b) + hb <= tol ? "within" : "unclear"), melts: inMelts[p], pieces: pieces[p], counted_mg: counted[p] };
  });
  return out;
}
