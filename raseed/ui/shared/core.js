// Raseed core, shared by the counter app and the verifier. Plain ES2020 modules, no build step.
// Mirrors raseed/receipts.py (canonical form, key ids, receipt codes) and model/synth.py (reader preprocessing).

export const CHARS = "0123456789.";
export const IH = 32, IW = 160;
export const B32 = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const ZERO = "0".repeat(64);
const enc = new TextEncoder();

// ------------------------------------------------------------------ bytes
export function b64u(buf) {
  const b = new Uint8Array(buf); let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function unb64u(str) {
  const s = atob(str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
export async function sha256(bytes) { return new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)); }
export const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
/** The fingerprints a receipt signs for its photos (since 7 Dec): SHA-256 of each photo's own bytes, by kind (scale,
 *  meter, meter2, hallmark). A photo swapped or edited after signing no longer matches its signed fingerprint.
 *  Mirrored by photo_sha() in raseed/receipts.py. */
export async function photoPrints(photos) {
  const out = {};
  for (const k of Object.keys(photos || {}).sort()) {
    const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(photos[k] || "");
    if (!m) continue;
    const bin = atob(m[2]), b = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
    out[k] = hex(await sha256(b));
  }
  return out;
}

// ------------------------------------------------------------------ canonical form (integers only)
export function canonical(v) {
  if (v === null || typeof v !== "object") {
    if (typeof v === "number" && !Number.isInteger(v)) throw new Error("signed payloads hold integers only");
    return JSON.stringify(v);
  }
  if (Array.isArray(v)) return "[" + v.map(canonical).join(",") + "]";
  return "{" + Object.keys(v).filter((k) => v[k] !== undefined).sort()
    .map((k) => JSON.stringify(k) + ":" + canonical(v[k])).join(",") + "}";
}
export async function digest(payload) { return hex(await sha256(enc.encode(canonical(payload)))); }

// ------------------------------------------------------------------ keys and signatures (ECDSA P-256)
export async function newKeyPair() {
  // the private key is non-extractable: it can sign, but can never be read out of this browser's key store
  return crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]);
}
export async function publicJwk(pair) {
  const j = await crypto.subtle.exportKey("jwk", pair.publicKey);
  return { kty: "EC", crv: "P-256", x: j.x, y: j.y };
}
export async function keyId(jwk) {
  const h = await sha256(new Uint8Array([...unb64u(jwk.x), ...unb64u(jwk.y)]));
  return "K" + [...h.slice(0, 7)].map((b) => B32[b % 32]).join("");
}
export async function sign(privateKey, payload) {
  return b64u(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, privateKey, enc.encode(canonical(payload))));
}
export async function verifySig(jwk, payload, sig) {
  try {
    const key = await crypto.subtle.importKey("jwk", { ...jwk, ext: true }, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    return await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, unb64u(sig), enc.encode(canonical(payload)));
  } catch { return false; }
}
export async function receiptCode(payload, sig) {
  const h = await sha256(enc.encode(canonical(payload) + sig));
  const s = [...h.slice(0, 8)].map((b) => B32[b % 32]).join("");
  return s.slice(0, 4) + "-" + s.slice(4);
}

// ------------------------------------------------------------------ QR payload: deflate(canonical).sig
async function pipe(bytes, stream) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}
// The QR carries the receipt id and its signature only (about 45x45 modules, easy to scan at an angle).
// The verifier fetches the receipt's contents and checks them against this signature, so changing either the
// server's copy or the QR fails the check.
export async function packQR(payload, sig, origin = location.origin) {
  return `${origin}/verify/#i=${payload.id}&s=${sig}`;
}
export async function unpackQR(text, fetchPayload = defaultFetch) {
  const m = /[#?&]i=(RS-[A-Z0-9]+-\d{6})&s=([A-Za-z0-9_-]{80,90})/.exec(text || "");
  if (!m) return null;
  const payload = await fetchPayload(m[1]);
  return payload ? { payload, sig: m[2], id: m[1] } : { id: m[1], sig: m[2], missing: true };
}
async function defaultFetch(id) {
  try { const r = await fetch("/api/receipt/" + encodeURIComponent(id)); return r.ok ? (await r.json()).payload : null; }
  catch { return null; }
}
export { pipe };

// ------------------------------------------------------------------ money and units
export function rupees(paise) {
  const r = Math.round(paise / 100); let s = String(Math.abs(r));
  if (s.length > 3) {
    let head = s.slice(0, -3); const tail = s.slice(-3); const g = [];
    while (head.length > 2) { g.unshift(head.slice(-2)); head = head.slice(0, -2); }
    if (head) g.unshift(head);
    s = g.join(",") + "," + tail;
  }
  return (r < 0 ? "-" : "") + s;
}
/** A weight as the scale showed it: two decimals, or three when it gave three (20405 mg -> "20.405"; 20400 -> "20.40").
 *  Built from the integer, never toFixed: two decimals showed 20.405 g as 20.41 g while the value was worked out on
 *  20.405 g, so the shown weight and the money didn't agree (found 4 Dec). Mirrored by grams() in raseed/receipts.py. */
export function grams(mg) {
  const a = Math.abs(Math.round(mg)), s = `${Math.floor(a / 1000)}.${String(a % 1000).padStart(3, "0")}`;
  return (mg < 0 ? "-" : "") + (a % 10 ? s : s.slice(0, -1));
}
export const pct = (bp) => (bp / 100).toFixed(2);
/** How sure the reader was, as shown: 0.997 -> 99. A reading is never shown as 100% sure: rounded, nearly every reading
 *  of a clean simulated display said so (11 Dec). What is signed keeps the reader's own figure. */
export const sure = (conf) => Math.min(99, Math.round(conf * 100));
export const ratePerG = (paise) => (paise / 100).toFixed(2);   // printed figure: digits and a point only, for the reader
/** How many decimals a display reading shows: "39.51" has 2. */
export const decimals = (t) => (String(t).split(".")[1] || "").length;
/** The decimals an instrument shows, once its last two confirmed camera readings agree; null until then. */
export const knownDecimals = (history) => (history?.length >= 2 && history.at(-1) === history.at(-2) ? history.at(-1) : null);
/** The rate for people to read, grouped the Indian way: 12,400.60. */
export const rateText = (paise) => (paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** What changes hands. Without a new purchase the family receives the payout. With one, the payout is credited
 *  against the new piece and only the balance moves, one way or the other. */
export function settlement(p, melt = null) {
  // Settled after melting (7 Dec): until the piece is melted the amount is the counter's estimate; then it is what the
  // bar gave, from the signed melt record (meltValue), with no melting-loss cut.
  const open = p.settle === "melt" && !melt, got = p.settle === "melt" && melt ? melt.value_paise : p.payout_paise;
  if (!p.buy) return { label: open ? "Estimate, until the melt" : "Family receives", paise: got, net: false, pays: false, open };
  const bal = p.settle === "melt" ? p.buy.total_paise - got : p.balance_paise ?? p.buy.total_paise - p.payout_paise;
  return { label: (open ? "Estimate: " : "") + (bal > 0 ? "family pays" : "family receives").replace(/^./, (c) => open ? c : c.toUpperCase()),
           paise: Math.abs(bal), net: true, pays: bal > 0, open };
}
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "2026-11-30T19:56:00+05:30" -> "30 Nov 2026, 19:56", the time as the record states it (IST), never shifted. */
export const when = (ts, year = true) => !ts ? "" :
  `${+ts.slice(8, 10)} ${MONTHS[+ts.slice(5, 7) - 1]}${year ? " " + ts.slice(0, 4) : ""}, ${ts.slice(11, 16)}`;
/** "2027-03-31" -> "31 Mar 2027". */
export const dateText = (d) => !d ? "" : `${+d.slice(8, 10)} ${MONTHS[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;
// The scale's Legal Metrology verification (7 Dec): noted once on the phone and carried by every receipt and pledge it
// signs. Raseed can't check it against a government register, so every screen says the shop declared it.
export const lmLapsed = (p) => !!p.lm && p.lm.until < p.ts.slice(0, 10);
export const lmText = (p, max = 40) => !p.lm ? "" : `${lmLapsed(p) ? "LAPSED" : "valid to"} ${dateText(p.lm.until)}, cert ${
  p.lm.cert.length > max ? p.lm.cert.slice(0, max - 1) + "…" : p.lm.cert}`;
// After a dispute: the BIS-recognised re-test first, then the government's consumer channels.
export const HELPLINE = "If the re-test doesn't settle it, the family can call the National Consumer Helpline (1915) or file a complaint at edaakhil.nic.in, with this receipt as evidence.";
export const toMg = (s) => Math.round(parseFloat(s) * 1000);
export const toBp = (s) => Math.round(parseFloat(s) * 100);
export function hallmarkBp(h) {   // "22K916" -> 9160 basis points
  const m = /(\d{3})\s*$/.exec(h || ""); if (m) return parseInt(m[1], 10) * 10;
  const k = /(\d{2})\s*K/i.exec(h || ""); return k ? Math.round((parseInt(k[1], 10) / 24) * 10000) : 0;
}

// ------------------------------------------------------------------ where the purity figure came from (since 7 Dec)
// The meter's screen read by the model ("ai"), the meter's figure typed by hand ("manual"), or, in a shop with no
// meter, the jeweller's touchstone estimate, always typed ("touchstone"). Every screen, paper and alert names it:
// before, a typed figure and a touchstone estimate were both shown as a meter reading. Mirrored in raseed/seed.py.
const isStone = (src) => src === "touchstone";
const purityBasis = (agree, src) => isStone(src) ? (agree ? "hallmark, touchstone estimate within 0.50%" : "touchstone estimate")
  : (agree ? "hallmark, meter within 0.50%" : "meter reading");
/** The purity figures as the bill, the certificate, the dashboard and the checker show them. Long: "meter 91.42%",
 *  "meter 91.42% (typed by hand)", "touchstone estimate 91.40% (typed by hand; the shop has no meter)", a second spot
 *  after the first. Short, for the printed receipts: "meter 91.42", "meter 91.42 typed", "touchstone 91.40, typed". */
export function purityFigures(p, short = false) {
  const a = pct(p.meter_bp), b = p.spot2_bp > 0 ? pct(p.spot2_bp) : "";
  const typed = (src) => src === "xrf" ? (short ? " XRF report" : " (read from a photo of the XRF report)")   // 8 Dec
    : src && src !== "ai" ? (short ? " typed" : " (typed by hand)") : "";
  if (isStone(p.src)) return short ? `touchstone ${a}${b ? ", " + b : ""}, typed`
    : `touchstone estimate ${a}%${b ? `, second spot ${b}%` : ""} (typed by hand; the shop has no meter)`;
  return short ? `meter ${a}${typed(p.src)}${b ? ", " + b + typed(p.spot2_src) : ""}`
    : `meter ${a}%${typed(p.src)}${b ? `, second spot ${b}%${typed(p.spot2_src)}` : ""}`;
}

/** The line under "Purity used" on the bill, the pledge certificate and the owner's receipt page: the figures, then
 *  why the purity used is what it is. It read "hallmark, meter within 0.50%; meter 91.49%" (11 Dec). Only the showing
 *  changes: the signed basis is as it was, and a basis this doesn't know is shown as before. */
export function purityLine(pp) {
  const f = purityFigures(pp), b = pp.basis || "", tol = /within ([\d.]+%)/.exec(b)?.[1] || "0.50%";
  if (b.startsWith("hallmark, second")) return `${f}: the second is within ${tol} of the hallmark, so the hallmark's figure is used`;
  if (b.startsWith("hallmark,")) return `${f}, within ${tol} of the hallmark, so the hallmark's figure is used`;
  if (b.startsWith("average of two")) return `${f}: they agree, so their average is used`;
  if (b.startsWith("lower of two")) return `${f}: they disagree, so the lower is used`;
  if (b === "meter reading" || b === "touchstone estimate") return `${f}, used as read`;
  return `${b}; ${f}`;
}

// ------------------------------------------------------------------ spot readings (since 7 Dec)
/** Why the counter should take a second purity reading at another spot on the piece, or "" when one is enough: a
 *  meter reading the hallmark agrees with needs nothing more. Plated or mixed gold shows up as a spot that disagrees. */
export function secondReason(hallmark_bp, meter_bp, agree_bp = 50, src = "ai") {   // src: how the first figure was taken
  if (!(meter_bp > 0)) return "";
  const stone = isStone(src);
  if (!(hallmark_bp > 0)) return `No hallmark to check the ${stone ? "touchstone estimate" : "meter"} against`;
  const off = Math.abs(meter_bp - hallmark_bp);
  return off > agree_bp ? `${stone ? "The touchstone estimate is" : "The meter reads"} ${pct(meter_bp)}%, ${pct(off)}% away from the hallmark's ${pct(hallmark_bp)}%` : "";
}
/** With a second reading (r.spot2_bp), the purity used and why. A hallmarked piece: the hallmark, if the second reading
 *  is within the tolerance of it. No hallmark: the two readings' average (rounded down), if they are within the
 *  tolerance of each other. Otherwise the lower reading, and the piece needs an expert check before it is melted.
 *  Mirrored by second_reading() in raseed/seed.py. */
export function secondReading(r) {
  if (!(r.spot2_bp > 0)) return null;
  const tol = r.agree_bp ?? 50, m1 = r.meter_bp, m2 = r.spot2_bp, within = `within ${pct(tol)}%`;
  const one = isStone(r.p_src) ? "touchstone estimate" : "meter reading";   // the second figure is taken as the first was
  if (r.hallmark_bp > 0) {
    return Math.abs(m2 - r.hallmark_bp) <= tol
      ? { used_bp: r.hallmark_bp, basis: `hallmark, second ${one} ${within}`, check: "" }
      : { used_bp: Math.min(m1, m2), basis: `lower of two ${one}s`, check: "expert" };
  }
  return Math.abs(m1 - m2) <= tol
    ? { used_bp: Math.floor((m1 + m2) / 2), basis: `average of two ${one}s ${within}`, check: "" }
    : { used_bp: Math.min(m1, m2), basis: `lower of two ${one}s`, check: "expert" };
}

// ------------------------------------------------------------------ the receipt (mirrors raseed/seed.py build_payload)
export function buildPayload(r) {
  const net = r.gross_mg - r.stones_mg;
  const agree = r.hallmark_bp > 0 && Math.abs(r.meter_bp - r.hallmark_bp) <= (r.agree_bp ?? 50);
  let used = agree ? r.hallmark_bp : r.meter_bp;
  const spot = secondReading(r);   // null without a second reading: the receipt is exactly as before 7 Dec
  if (spot) used = spot.used_bp;
  // Money is signed in whole rupees (since 6 Dec): a jeweller settles in rupees, and every figure the family sees or
  // hears then adds up exactly. When the record kept paise and each screen rounded each figure on its own, 11 of the
  // 34 demo receipts showed a value minus the cut one rupee away from the payout. Mirrored in seed.build_payload.
  const value = Math.round((net * used * r.rate_paise) / 1_000_000_000) * 100;
  // Settled after melting (7 Dec): no melting-loss cut at the counter; the melted bar decides the amount (buildMelt)
  const settle = r.settle === "melt", cutBp = settle ? 0 : r.cut_bp;
  const cutAmt = Math.round((value / 100) * cutBp / 10_000) * 100;
  const p = {
    v: 1, kind: "exchange", id: `RS-${r.kid}-${String(r.seq).padStart(6, "0")}`, seq: r.seq, prev: r.prev, kid: r.kid,
    shop: r.shop, ts: r.ts, staff: r.staff,
    item: { desc: r.desc, huid: r.huid, huid_src: r.huid_src, hallmark: r.hallmark },
    w: { gross_mg: r.gross_mg, stones_mg: r.stones_mg, net_mg: net, src: r.w_src, conf: r.w_conf, sim: true },
    p: { meter_bp: r.meter_bp, used_bp: used, basis: purityBasis(agree, r.p_src),
         src: r.p_src, conf: r.p_conf, sim: true, ...(r.p_xrf ? { xrf: r.p_xrf } : {}) },   // xrf: what the report showed, 8 Dec
    rate: { g24_paise: r.rate_paise, src: r.rate_src, at: r.rate_at, stale: !!r.rate_stale },
    cuts: [{ k: "melting_loss", bp: cutBp, amt: cutAmt, policy_bp: r.policy_bp, approved: settle ? null : r.approved ?? null }],
    value_paise: value, payout_paise: value - cutAmt,
    conf: { by: r.conf_by, at: r.conf_at, phone: r.phone || "", lang: r.lang, heard: !!r.heard },
    status: r.status, sim: true,
  };
  if (spot) {
    p.p.basis = spot.basis; p.p.spot2_bp = r.spot2_bp; p.p.spot2_src = r.spot2_src; p.p.spot2_conf = r.spot2_conf;
    if (spot.check) p.p.check = spot.check;
  }
  if (settle) p.settle = "melt";
  if (r.ph && Object.keys(r.ph).length) p.ph = r.ph;   // photo fingerprints (photoPrints): set only when photos were taken
  if (r.pay && (r.pay.mode || r.pay.pan)) p.pay = r.pay;   // how the money moved (since 7 Dec): set only when the counter noted it
  if (r.lm && r.lm.cert) p.lm = { cert: r.lm.cert, until: r.lm.until };   // the scale's verification, as declared (7 Dec)
  if (r.buy && r.buy.net_mg > 0) {
    const bv = Math.round((r.buy.net_mg * r.buy.fine_bp * r.rate_paise) / 1_000_000_000) * 100;
    const making = Math.round((bv / 100) * r.buy.making_bp / 10_000) * 100;
    p.buy = { desc: r.buy.desc, net_mg: r.buy.net_mg, fine_bp: r.buy.fine_bp, making_bp: r.buy.making_bp,
              value_paise: bv, making_paise: making, total_paise: bv + making };
    p.balance_paise = p.buy.total_paise - p.payout_paise;   // >0: family pays; <0: family receives
  }
  return p;
}
// ------------------------------------------------------------------ the melt of a piece settled after melting (7 Dec)
// Mirrors raseed/seed.py build_melt; the server checks it with receipts.melt_problems. The piece is melted alone, in
// front of the family; the counter phone signs what the bar weighed and tested, and the amount is the bar's gold at the
// receipt's own rate, in whole rupees, with no cut. Numbered and chained on its own ("MT-"), pointing at its receipt.
export const meltValue = (bar_mg, bar_bp, g24_paise) => Math.round((bar_mg * bar_bp * g24_paise) / 1_000_000_000) * 100;
export function buildMelt(r) {   // r: kid shop seq prev ts staff receipt receipt_hash receipt_code bar_mg bar_bp grains_mg bar_src lang heard status
  const rp = r.receipt, value = meltValue(r.bar_mg, r.bar_bp, rp.rate.g24_paise);
  return {
    v: 1, kind: "melt", id: `MT-${r.kid}-${String(r.seq).padStart(6, "0")}`, seq: r.seq, prev: r.prev, kid: r.kid, shop: r.shop,
    ts: r.ts, staff: r.staff, of: { id: rp.id, hash: r.receipt_hash, code: r.receipt_code },
    bar: { mg: r.bar_mg, bp: r.bar_bp, src: r.bar_src, grains_mg: r.grains_mg || 0, sim: true },
    fine: { counted_mg: Math.round((rp.w.net_mg * rp.p.used_bp) / 10_000), got_mg: Math.round((r.bar_mg * r.bar_bp) / 10_000) },
    rate: { g24_paise: rp.rate.g24_paise }, value_paise: value, payout_paise: value,
    conf: { by: "in_person", at: r.ts, lang: r.lang, heard: !!r.heard }, status: r.status, sim: true,
  };
}
// ------------------------------------------------------------------ gold loans: pledge and release (7 Dec)
// RBI (Lending Against Gold and Silver Collateral) Directions, 2025, para 19: the most a consumption loan may be, by
// the total loan: up to Rs 2.5 lakh, 85% of the gold's value; above that up to Rs 5 lakh, 80%; above Rs 5 lakh, 75%.
export const LTV_TIERS = [[25_000_000, 8500], [50_000_000, 8000], [Infinity, 7500]];   // [loan up to, paise; LTV bp]
export const ltvFor = (loan_paise) => LTV_TIERS.find(([upto]) => loan_paise <= upto)[1];
/** The largest loan the tiers allow on gold worth value_paise, in whole rupees. Any smaller loan is allowed too. */
export function maxLoan(value_paise) {
  let best = 0, lower = 0;
  for (const [upto, bp] of LTV_TIERS) {
    const amt = Math.min(upto, Math.floor((value_paise * bp) / 1_000_000) * 100);
    if (amt > lower) best = Math.max(best, amt);   // a loan in this tier is above the tier before it
    lower = upto;
  }
  return best;
}
/** The pledge certificate (Directions para 27: purity, gross and net weight, deductions, an image, the value at
 *  sanction), from the gold's valuation x, built by buildPayload exactly as for an exchange, and the loan. Pledges
 *  are numbered and chained on their own ("PL-"), apart from exchange receipts. */
export function buildPledge(x, r) {
  const p = { v: 1, kind: "pledge", id: `PL-${x.kid}-${String(r.seq).padStart(6, "0")}`, seq: r.seq, prev: r.prev,
    kid: x.kid, shop: x.shop, ts: x.ts, staff: x.staff, item: x.item, w: x.w, p: x.p, rate: x.rate, value_paise: x.value_paise,
    loan: { paise: r.loan_paise, max_paise: maxLoan(x.value_paise), ltv_bp: ltvFor(r.loan_paise) },
    conf: { by: r.conf_by, at: r.conf_at, phone: r.phone || "" }, sim: true };
  if (x.ph) p.ph = x.ph;
  if (x.lm) p.lm = x.lm;
  if (r.rk) p.rk = r.rk;         // the release code's fingerprint (releaseKey): set since 7 Dec
  if (r.heard) p.heard = r.heard;   // the language the terms were read aloud in
  return p;
}
/** The release check (para 36: the gold verified against the certificate before it goes back): the weight now
 *  against the pledged weight, within the tolerance; signed whether it matched or the borrower disputed it. */
export function buildRelease(r) {
  const diff = r.gross_mg - r.pledged_mg;
  const p = { v: 1, kind: "release", id: `PL-${r.kid}-${String(r.seq).padStart(6, "0")}`, seq: r.seq, prev: r.prev,
    kid: r.kid, shop: r.shop, ts: r.ts, staff: r.staff, pledge: r.pledge_id, pledge_hash: r.pledge_hash,
    w: { gross_mg: r.gross_mg, pledged_mg: r.pledged_mg, diff_mg: diff, tol_mg: r.tol_mg, src: r.w_src, conf: r.w_conf, sim: true },
    match: Math.abs(diff) <= r.tol_mg, conf: { by: r.conf_by, at: r.conf_at, phone: r.phone || "" }, status: r.status, sim: true };
  if (r.ph && Object.keys(r.ph).length) p.ph = r.ph;
  if (r.lm && r.lm.cert) p.lm = { cert: r.lm.cert, until: r.lm.until };
  if (r.key) p.key = r.key;         // how the borrower's half was given: { by: "code", code } or { by: "manager", why }
  if (r.heard) p.heard = r.heard;
  return p;
}

// ------------------------------------------------------------------ the borrower's release code (7 Dec)
// Two keys for a release: the branch phone signs it, and the borrower shows the code printed on their pledge
// certificate (they hand over the paper; nobody has to read or remember anything). The phone keeps only a slow
// fingerprint of the code, signed into the pledge: PBKDF2-SHA256, 100,000 rounds, salted with the pledge's id. A code
// typed or scanned at release is checked against it, and copying the phone's data doesn't give the code away.
// 10 characters from B32: 50 bits. A release without the code needs the branch manager and is signed as an exception.
export const RELEASE_ITER = 100_000;
export const pledgeId = (kid, seq) => `PL-${kid}-${String(seq).padStart(6, "0")}`;
export function newReleaseCode() {
  const s = [...crypto.getRandomValues(new Uint8Array(10))].map((b) => B32[b % 32]).join("");   // 256 = 8 x 32: no bias
  return s.slice(0, 5) + "-" + s.slice(5);
}
/** A typed or scanned code in its printed form (ABCDE-FGH23), or "" when it can't be one. */
export function releaseCodeOf(t) {
  const s = String(t || "").toUpperCase().replace(/[\s-]/g, "");
  return /^[A-HJ-NP-Z2-9]{10}$/.test(s) ? s.slice(0, 5) + "-" + s.slice(5) : "";
}
export async function releaseKey(id, code) {
  const k = await crypto.subtle.importKey("raw", enc.encode(code), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode("raseed-release:" + id), iterations: RELEASE_ITER }, k, 256);
  return hex(new Uint8Array(bits));
}
/** What the QR in the certificate's release block holds, and reading it back from a photo of the paper. */
export const releaseQR = (id, code) => `RASEED-RELEASE:${id}:${code}`;
export async function readReleaseQR(img) {
  await loadJsQR();
  for (const s of [1, 1.5, 2]) {
    const d = s === 1 ? img : scaleImage(img, s), qr = globalThis.jsQR(d.data, d.width, d.height, { inversionAttempts: "dontInvert" });
    if (!qr) continue;
    const m = /^RASEED-RELEASE:(PL-[A-Z0-9]+-\d{6}):([A-Z0-9]{5}-[A-Z0-9]{5})$/.exec(qr.data);
    return m ? { id: m[1], code: m[2] } : { other: true };
  }
  return null;
}

// ------------------------------------------------------------------ how the money moves (7 Dec)
// The tax rules a counter meets when it settles an exchange. Raseed signs what was done and the warnings it showed:
// a record, not tax advice. Cash counts what changes hands (the balance after any set-off), added to the cash this
// phone has already recorded with the same family today, matched by the mobile number the phone keeps.
export const PAY_MODES = ["set_off", "upi", "bank", "cash"];
export const PAY_NAME = { set_off: "Set off in full", upi: "UPI", bank: "Bank transfer", cash: "Cash", "": "Not noted" };
export const PAN_NAME = { pan: "PAN seen", form97: "Form No. 97 signed (no PAN)", "": "" };
export const CASH_LIMIT = 20_000_000;     // Rs 2 lakh or more in cash from one person in a day: a penalty of the same amount on whoever takes it
export const CASH_DEDUCT = 1_000_000;     // above Rs 10,000 in cash to one person in a day: not deductible as the shop's expense
export const PAN_ABOVE = 20_000_000;      // above Rs 2 lakh in one sale or purchase: PAN quoted, or Form No. 97 when there is none
export const PAY_WARN = {
  cash_in_2l: "Rs 2 lakh or more in cash from one person in a day: the shop that takes it faces a penalty of the same amount. Take UPI or a bank transfer.",
  cash_out_10k: "Above Rs 10,000 in cash to one person in a day: the shop cannot count it as an expense. UPI or a bank transfer keeps it deductible.",
  cash_out_2l: "Rs 2 lakh or more in cash to one person in a day: the family that takes it faces a penalty of the same amount.",
  pan: "Above Rs 2 lakh: note that the family's PAN was seen, or that they signed Form No. 97 because they have none. Raseed keeps only the tick, never the number.",
};
/** The warning codes for a settlement. pays: the family pays the shop; paise: what changes hands now; today_paise:
 *  cash already recorded with the same family today in the same direction; deal_paise: the larger of the old gold's
 *  price and the new piece's price (each is one purchase or sale). */
export function payWarnings({ mode = "", pays = false, paise = 0, today_paise = 0, deal_paise = 0, pan = "" }) {
  const w = [], cash = mode === "cash" ? paise + today_paise : 0;
  if (cash && pays && cash >= CASH_LIMIT) w.push("cash_in_2l");
  if (cash && !pays && cash > CASH_DEDUCT) w.push("cash_out_10k");
  if (cash && !pays && cash >= CASH_LIMIT) w.push("cash_out_2l");
  if (deal_paise > PAN_ABOVE && !pan) w.push("pan");
  return w;
}
/** "Cash, PAN seen" for a receipt line; "" when nothing was noted. */
export const payText = (pay) => !pay ? "" : [pay.mode ? PAY_NAME[pay.mode] : "", PAN_NAME[pay.pan || ""]].filter(Boolean).join(", ");

// the four figures the printout carries in seven-segment type, in print order
export function printedFigures(p) {
  return [
    { key: "net", label: "NET g", text: grams(p.w.net_mg) },
    { key: "purity", label: "PURITY %", text: pct(p.p.used_bp) },
    { key: "rate", label: "RATE Rs/g", text: ratePerG(p.rate.g24_paise) },
    // with a new piece bought against it, the signed figure is the old gold's credit, printed above as "Old gold
    // credited", not what the family receives: labelled PAYOUT it read as the wrong amount (11 Dec)
    { key: "payout", label: p.buy ? "OLD GOLD Rs" : "PAYOUT Rs", text: String(Math.round(p.payout_paise / 100)) },
  ];
}

// ------------------------------------------------------------------ seven-segment drawing
export const SEG = { 0: "abcdef", 1: "bc", 2: "abged", 3: "abgcd", 4: "fgbc", 5: "afgcd", 6: "afgedc", 7: "abc", 8: "abcdefg", 9: "abcdfg" };
function segPolys(x0, y0, w, h, t) {
  const hm = h / 2, l = x0 + t / 2, r = x0 + w - t / 2, top = y0 + t / 2, mid = y0 + hm, bot = y0 + h - t / 2, g = t * 0.15;
  const hs = (a, b, cy) => [[a, cy], [a + t / 2, cy - t / 2], [b - t / 2, cy - t / 2], [b, cy], [b - t / 2, cy + t / 2], [a + t / 2, cy + t / 2]];
  const vs = (cx, a, b) => [[cx, a], [cx + t / 2, a + t / 2], [cx + t / 2, b - t / 2], [cx, b], [cx - t / 2, b - t / 2], [cx - t / 2, a + t / 2]];
  return { a: hs(l + g, r - g, top), g: hs(l + g, r - g, mid), d: hs(l + g, r - g, bot), f: vs(l, top + g, mid - g),
           b: vs(r, top + g, mid - g), e: vs(l, mid + g, bot - g), c: vs(r, mid + g, bot - g) };
}
// draw digits and '.' with digit height h; pen = {digitIndex: "segs"} adds hand-drawn strokes (the tamper test)
export function drawSeg(ctx, text, x, y, h, { color = "#111", ghost = null, pen = {}, penColor = "#1d3a9a" } = {}) {
  const w = h * 0.52, t = h * 0.12, space = w * 0.32; let di = 0; const boxes = [];
  const fill = (pts, col) => { ctx.fillStyle = col; ctx.beginPath(); pts.forEach(([px, py], k) => (k ? ctx.lineTo(px, py) : ctx.moveTo(px, py))); ctx.closePath(); ctx.fill(); };
  for (let i = 0; i < text.length; i++) {
    const c = text[i]; if (c === ".") continue;
    const polys = segPolys(x, y, w, h, t);
    if (ghost) Object.values(polys).forEach((p) => fill(p, ghost));
    for (const s of SEG[c] || "") fill(polys[s], color);
    for (const s of pen[di] || "") {
      const p = polys[s], xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
      const horiz = Math.max(...xs) - Math.min(...xs) > Math.max(...ys) - Math.min(...ys);
      ctx.strokeStyle = penColor; ctx.lineWidth = t * 0.9; ctx.lineCap = "round"; ctx.beginPath();
      if (horiz) { const cy = ys.reduce((a, b) => a + b) / ys.length; ctx.moveTo(Math.min(...xs) + t * 0.3, cy + 1); ctx.lineTo(Math.max(...xs) - t * 0.3, cy - 1); }
      else { const cx = xs.reduce((a, b) => a + b) / xs.length; ctx.moveTo(cx - 1, Math.min(...ys) + t * 0.3); ctx.lineTo(cx + 1, Math.max(...ys) - t * 0.3); }
      ctx.stroke();
    }
    boxes.push({ x, y, w, h, index: di, char: c });
    if (text[i + 1] === ".") { ctx.fillStyle = color; const r = t * 0.62; ctx.fillRect(x + w + space * 0.45 - r, y + h - 2 * r, 2 * r, 2 * r); }
    x += w + space; di++;
  }
  return { width: x, boxes };
}

// ------------------------------------------------------------------ the printed verify block, in QR units
// The QR is the unit square; each figure line sits to its right at a fixed place, so a verifier that finds the
// QR's corners in a photo knows exactly where every printed figure is, at any angle.
export const LINES = [0, 1, 2, 3].map((k) => ({ label: [1.10, 0.03 + k * 0.25], digits: [1.62, 0.02 + k * 0.25, 2.55, 0.23 + k * 0.25] }));
export function drawVerifyBlock(ctx, qr, figures, S, ox = 0, oy = 0, pen = {}) {
  const n = qr.getModuleCount(), cell = S / n;
  ctx.fillStyle = "#000";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) ctx.fillRect(ox + c * cell, oy + r * cell, Math.ceil(cell), Math.ceil(cell));
  const boxes = [];
  figures.forEach((f, k) => {
    const L = LINES[k];
    ctx.fillStyle = "#555"; ctx.font = `${Math.round(S * 0.055)}px "IBM Plex Mono", monospace`; ctx.textBaseline = "top";
    ctx.fillText(f.label, ox + L.label[0] * S, oy + L.label[1] * S + S * 0.07);
    boxes.push(drawSeg(ctx, f.text, ox + (L.digits[0] + 0.03) * S, oy + (L.digits[1] + 0.025) * S, S * 0.15, { color: "#111", pen: pen[k] || {} }).boxes);
  });
  return boxes;
}

// ------------------------------------------------------------------ perspective: QR units -> image pixels
export function homography(src, dst) {
  const A = [], b = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i], [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  }
  for (let i = 0; i < 8; i++) {
    let p = i; for (let r = i + 1; r < 8; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
    [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]];
    for (let r = 0; r < 8; r++) if (r !== i) { const f = A[r][i] / A[i][i]; for (let c = i; c < 8; c++) A[r][c] -= f * A[i][c]; b[r] -= f * b[i]; }
  }
  return [...b.map((v, i) => v / A[i][i]), 1];
}
export function project(H, x, y) {
  const w = H[6] * x + H[7] * y + H[8];
  return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w];
}
export function rectify(img, H, [u0, v0, u1, v1], outW = 360, outH = 54) {
  const cv = document.createElement("canvas"); cv.width = outW; cv.height = outH;
  const ctx = cv.getContext("2d"), out = ctx.createImageData(outW, outH), d = img.data, W = img.width, Hh = img.height;
  for (let j = 0; j < outH; j++) for (let i = 0; i < outW; i++) {
    const [x, y] = project(H, u0 + ((i + 0.5) / outW) * (u1 - u0), v0 + ((j + 0.5) / outH) * (v1 - v0));
    const x0 = Math.max(0, Math.min(W - 2, Math.floor(x))), y0 = Math.max(0, Math.min(Hh - 2, Math.floor(y)));
    const fx = Math.min(1, Math.max(0, x - x0)), fy = Math.min(1, Math.max(0, y - y0)), o = (j * outW + i) * 4;
    for (let ch = 0; ch < 3; ch++) {
      const p = (yy, xx) => d[(yy * W + xx) * 4 + ch];
      out.data[o + ch] = (p(y0, x0) * (1 - fx) + p(y0, x0 + 1) * fx) * (1 - fy) + (p(y0 + 1, x0) * (1 - fx) + p(y0 + 1, x0 + 1) * fx) * fy;
    }
    out.data[o + 3] = 255;
  }
  ctx.putImageData(out, 0, 0); return cv;
}

// ------------------------------------------------------------------ the display reader (onnxruntime-web)
let session = null, loading = null, generation = 0;
export function resetReader() { session = null; loading = null; generation++; }
export const readerReady = () => !!session;   // the next read loads a model again (shared/bench.js compares two)
// The model's version is in its URL, so no browser can keep using an older model it saved (version 2: 1 Dec 2026).
export const MODEL_URL = "/app/model/reader_int8.onnx?v=2";
export async function loadReader(url = MODEL_URL) {   // 8-bit: 1.6 MB, same accuracy (model/quantize.py)
  if (session) return session;
  if (!loading) {   // callers that arrive while the model loads wait for the same load
    const mine = generation, ort = globalThis.ort;
    ort.env.wasm.wasmPaths = "/vendor/"; ort.env.wasm.numThreads = 1;
    loading = ort.InferenceSession.create(url, { executionProviders: ["wasm"] }).then(
      (s) => { if (mine === generation) session = s; return s; },
      (e) => { if (mine === generation) loading = null; throw e; });
  }
  return loading;
}
export function preprocess(srcCanvas) {   // exactly as model/synth.py preprocess()
  const sw = srcCanvas.width, sh = srcCanvas.height, scale = Math.min(IH / sh, IW / sw);
  const nw = Math.max(1, Math.round(sw * scale)), nh = Math.max(1, Math.round(sh * scale));
  const c = document.createElement("canvas"); c.width = nw; c.height = nh;
  const x = c.getContext("2d", { willReadFrequently: true }); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high";
  x.drawImage(srcCanvas, 0, 0, nw, nh);
  const d = x.getImageData(0, 0, nw, nh).data, g = new Float32Array(nw * nh);
  for (let i = 0; i < nw * nh; i++) g[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
  const border = [];
  for (let i = 0; i < nw; i++) border.push(g[i], g[(nh - 1) * nw + i]);
  for (let j = 0; j < nh; j++) border.push(g[j * nw], g[j * nw + nw - 1]);
  border.sort((a, b) => a - b);
  const out = new Float32Array(IH * IW).fill(border[Math.floor(border.length / 2)]);
  const y0 = Math.floor((IH - nh) / 2), x0 = Math.floor((IW - nw) / 2);
  for (let j = 0; j < nh; j++) for (let i = 0; i < nw; i++) out[(y0 + j) * IW + x0 + i] = g[j * nw + i];
  let m = 0; for (const v of out) m += v; m /= out.length;
  let s = 0; for (const v of out) s += (v - m) * (v - m); s = Math.sqrt(s / out.length) + 1e-6;
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - m) / s;
  return out;
}
// One model run at a time. Two runs overlapping on one onnxruntime-web session never finish and freeze the page
// (seen when a camera was closed mid-read and another opened), so every caller queues here.
let lastRun = Promise.resolve();
export async function readCrops(canvases) {   // -> [{text, conf 0..1 (least certain character), ms}]
  const sess = await loadReader(), n = canvases.length, ort = globalThis.ort;
  const data = new Float32Array(n * IH * IW);
  canvases.forEach((c, i) => data.set(preprocess(c), i * IH * IW));
  const run = lastRun.then(async () => {
    const t0 = performance.now(), r = await sess.run({ image: new ort.Tensor("float32", data, [n, 1, IH, IW]) });
    return [r, performance.now() - t0];
  });
  lastRun = run.catch(() => {});
  const [res, ms] = await run, L = res.logits, T = L.dims[1], C = L.dims[2], v = L.data, out = [];
  for (let b = 0; b < n; b++) {
    let text = "", prev = 0, conf = 1;
    for (let t = 0; t < T; t++) {
      const o = (b * T + t) * C; let best = 0, mx = -Infinity, sum = 0;
      for (let k = 0; k < C; k++) if (v[o + k] > mx) { mx = v[o + k]; best = k; }
      for (let k = 0; k < C; k++) sum += Math.exp(v[o + k] - mx);
      if (best !== prev && best !== 0) { text += CHARS[best - 1]; conf = Math.min(conf, 1 / sum); }
      prev = best;
    }
    out.push({ text, conf, ms: ms / n });
  }
  return out;
}

// ------------------------------------------------------------------ finding the display in a frame or photo
// Crops are scaled down to at most 320 px wide: the reader sees 160x32 anyway, and a cheap phone holds many of them.
export function cropCanvas(src, [x, y, w, h], maxW = 320) {
  const s = Math.min(1, maxW / w), c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(h * s));
  const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(src, x, y, w, h, 0, 0, c.width, c.height);
  return c;
}
// candidate display boxes for a photo with no guide frame: four widths, two shapes, eleven heights (and three
// horizontal places for the smaller boxes) = 176 boxes
export function searchRects(W, H, aspect = 3.6) {
  const out = [];
  for (const fw of [0.9, 0.7, 0.55, 0.42]) for (const ar of [aspect, aspect * 0.75]) {
    const w = W * fw, h = Math.min(H, w / ar);
    for (const cx of fw > 0.6 ? [0.5] : [0.32, 0.5, 0.68]) for (let k = 0; k <= 10; k++) {
      const cy = 0.2 + k * 0.06;
      out.push([Math.min(Math.max(0, W * cx - w / 2), W - w), Math.min(Math.max(0, H * cy - h / 2), H - h), w, h]);
    }
  }
  return out;
}
// small nudges around the guide frame, for a capture that didn't read cleanly (27 boxes)
export function jitterRects([x, y, w, h], W, H) {
  const out = [];
  for (const s of [0.88, 1, 1.14]) for (const dx of [-0.06, 0, 0.06]) for (const dy of [-0.12, 0, 0.12]) {
    const nw = w * s, nh = h * s, nx = Math.max(0, x + (w - nw) / 2 + dx * w), ny = Math.max(0, y + (h - nh) / 2 + dy * h);
    const cw = Math.min(W - nx, nw), ch = Math.min(H - ny, nh);
    if (cw > 8 && ch > 8) out.push([nx, ny, cw, ch]);
  }
  return out;
}
// Read every box (48 at a time); the valid reading the boxes agree on most, weighted by confidence, wins.
// The live reading's check before a value locks: the guide at three sizes and three heights (9 boxes). In 3,600
// simulated photos of the test display on a laptop screen this caught as much as all 27 nudges (4 wrong locks against
// 3, the same share locked) at a third of the work (model/screen_test.py, results/screen_test.json).
export function nudgeRects([x, y, w, h], W, H) {
  const out = [];
  for (const s of [0.88, 1, 1.14]) for (const dy of [-0.12, 0, 0.12]) {
    const nw = w * s, nh = h * s, nx = Math.max(0, x + (w - nw) / 2), ny = Math.max(0, y + (h - nh) / 2 + dy * h);
    const cw = Math.min(W - nx, nw), ch = Math.min(H - ny, nh);
    if (cw > 8 && ch > 8) out.push([nx, ny, cw, ch]);
  }
  return out;
}
export async function readBest(src, rects, valid, { chunk = 48, margin = 2, minVotes = 3, earlyVotes = 4, earlyMargin = 3, info = {} } = {}) {
  const tally = new Map(), ranked = () => [...tally.values()].sort((a, b) => b.score - a.score);
  let ms = 0;
  info.read = 0;
  for (let i = 0; i < rects.length; i += chunk) {
    const part = rects.slice(i, i + chunk), reads = await readCrops(part.map((r) => cropCanvas(src, r)));
    info.read += part.length;
    reads.forEach((r, j) => {
      ms += r.ms;
      if (!r.text || !valid(r.text)) return;
      const t = tally.get(r.text) || { text: r.text, score: 0, votes: 0, conf: 0, rect: part[j] };
      t.score += r.conf; t.votes++;
      if (r.conf > t.conf) { t.conf = r.conf; t.rect = part[j]; }
      tally.set(r.text, t);
    });
    // Stop early once a reading is already well clear: at least 4 boxes and three times its rival's score. On 96
    // gallery photos this read about 70 boxes instead of 176 with exactly the full search's results (reader version 2).
    const [lead, next] = ranked();
    if (i + chunk < rects.length && lead && lead.votes >= earlyVotes && (!next || lead.score >= earlyMargin * next.score)) break;
  }
  const [best, second] = ranked();
  // A clear winner only: at least three boxes agree and the reading scores twice its nearest rival, because a plain
  // vote can crown a wrong reading. On two sets of 48 test photos with the display anywhere, reader version 2 with this
  // rule read 48 and 41, declined 0 and 6, and got 0 and 1 wrong; version 1 read 35 and 38, declined 12 and 8, and got
  // 1 and 2 wrong (results/gallery_search.json).
  if (!best || best.votes < minVotes || (second && best.score < margin * second.score)) return null;
  return { ...best, n: info.read, ms, runnerUp: second ? { text: second.text, score: second.score, votes: second.votes } : null };
}

// ------------------------------------------------------------------ reading a printout back (the checker)
// digits a single pen stroke can turn into another digit: digit -> [[new digit, the segments the pen adds]]
export const PEN_EDITS = { 0: [["8", "g"]], 1: [["7", "a"], ["4", "fg"]], 2: [["8", "cf"]], 3: [["9", "f"], ["8", "ef"]], 4: [["9", "ad"], ["8", "ade"]], 5: [["6", "e"], ["9", "b"]], 6: [["8", "b"]], 7: [["3", "gd"], ["9", "fgd"]], 9: [["8", "e"]] };
function scaleImage(img, s) {
  const a = document.createElement("canvas"); a.width = img.width; a.height = img.height; a.getContext("2d").putImageData(img, 0, 0);
  const b = document.createElement("canvas"); b.width = Math.round(img.width * s); b.height = Math.round(img.height * s);
  const x = b.getContext("2d", { willReadFrequently: true }); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high";
  x.drawImage(a, 0, 0, b.width, b.height);
  return x.getImageData(0, 0, b.width, b.height);
}
// The QR decoder (250 KB) loads on first use: a family opening a code link never needs it.
let jsqrLoading = null;
export function loadJsQR() {
  if (globalThis.jsQR) return Promise.resolve();
  return (jsqrLoading ??= new Promise((ok, fail) => {
    const s = document.createElement("script"); s.src = "/vendor/jsQR.js"; s.onload = ok;
    s.onerror = () => { jsqrLoading = null; fail(new Error("The QR reader could not load; check the connection and try again.")); };
    document.head.append(s);
  }));
}
// A photo of a printout (ImageData) -> its signed record and the four printed figures as the reader sees them.
// A small or soft QR often decodes at another size, so a still photo is tried at 1x, 1.5x, 1.25x and 2x: on 150 harsh
// test photos this found the QR in 112 instead of 76. Live camera frames try 1x only; the next frame is the retry.
export async function readPrintout(img, fetchPayload, { scales = [1, 1.5, 1.25, 2] } = {}) {
  await loadJsQR();
  let qr = null, f = 1;
  for (const s of scales) {
    const d = s === 1 ? img : scaleImage(img, s);
    qr = globalThis.jsQR(d.data, d.width, d.height, { inversionAttempts: "dontInvert" });
    if (qr) { f = s; break; }
  }
  if (!qr) return { error: "No Raseed QR found. Get the whole receipt in the photo, flat and in focus.", noQR: true };
  const signed = await unpackQR(qr.data, fetchPayload);
  if (!signed) return { error: "That QR is not a Raseed receipt." };
  if (signed.missing) return { error: `Receipt ${signed.id} is not on the server yet. If it was made offline, check again after the shop syncs.` };
  const L = qr.location, k = 1 / f;   // corners back in the photo's own pixels
  const H = homography([[0, 0], [1, 0], [1, 1], [0, 1]],
    [[L.topLeftCorner.x * k, L.topLeftCorner.y * k], [L.topRightCorner.x * k, L.topRightCorner.y * k], [L.bottomRightCorner.x * k, L.bottomRightCorner.y * k], [L.bottomLeftCorner.x * k, L.bottomLeftCorner.y * k]]);
  const crops = LINES.map((ln) => rectify(img, H, ln.digits, 300, 68));
  return { signed, crops, reads: await readCrops(crops) };
}
// each printed figure against the signed one. A figure read with low confidence is unclear (ask for a retake), never
// "changed": the checker only says Altered about a figure it read clearly.
export function compareFigures(payload, reads) {
  const rows = printedFigures(payload).map((f, i) => {
    const r = reads[i];
    return { ...f, printed: r.text, conf: r.conf, same: r.text === f.text, unsure: r.conf < 0.5 || !r.text };
  });
  const changed = rows.filter((r) => !r.same && !r.unsure), unclear = rows.filter((r) => r.unsure && !r.same);
  return { rows, changed, unclear, verdict: changed.length ? "altered" : unclear.length ? "unclear" : "valid" };
}

// ------------------------------------------------------------------ tiny IndexedDB store
let _db;
function idb() {
  return (_db ||= new Promise((ok, bad) => {
    const r = indexedDB.open("raseed", 1);
    r.onupgradeneeded = () => { r.result.createObjectStore("kv"); r.result.createObjectStore("receipts", { keyPath: "payload.id" }); };
    r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error);
  }));
}
async function tx(store, mode, fn) {
  const db = await idb();
  return new Promise((ok, bad) => { const t = db.transaction(store, mode); const r = fn(t.objectStore(store)); t.oncomplete = () => ok(r?.result); t.onerror = () => bad(t.error); });
}
export const kv = { get: (k) => tx("kv", "readonly", (s) => s.get(k)), set: (k, v) => tx("kv", "readwrite", (s) => s.put(v, k)) };
export const local = {
  put: (rec) => tx("receipts", "readwrite", (s) => s.put(rec)),
  all: () => tx("receipts", "readonly", (s) => s.getAll()),
};
