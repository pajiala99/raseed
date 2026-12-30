// The server's receipt rules, for the copy of Raseed that runs without a server (GitHub Pages). Mirrors
// raseed/receipts.py, message for message; tests/test_local_server.py sends both the same receipts and compares the
// answers, so change them together.
import * as K from "../shared/core.js";

export const MAX_PAYLOAD_BYTES = 8000, MAX_TEXT = 200;
const ID_RE = /^RS-[A-Z2-9]{8}-\d{6}$/;
export const TS_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+05:30$/;
const PHOTO_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
const HEX64 = /^[0-9a-f]{64}$/;
const INTS = [["w", "gross_mg", 1e7], ["w", "stones_mg", 1e7], ["w", "net_mg", 1e7], ["p", "meter_bp", 1e4], ["p", "used_bp", 1e4],
  ["rate", "g24_paise", 1e8], ["", "value_paise", 1e12], ["", "payout_paise", 1e12], ["", "seq", 1e6]];
const SHAPE = {
  "": { v: "int", kind: "text", prev: "text", kid: "text", shop: "text", staff: "text", sim: "bool", balance_paise: "int", settle: "text" },
  item: { desc: "text", huid: "text", huid_src: "text", hallmark: "text" },
  w: { src: "text", conf: "int", sim: "bool" },
  p: { basis: "text", src: "text", conf: "int", sim: "bool", spot2_bp: "int", spot2_src: "text", spot2_conf: "int", check: "text", xrf: "text" },
  rate: { src: "text", at: "text", stale: "bool" },
  conf: { by: "text", at: "text", phone: "text", lang: "text", heard: "bool" },
  buy: { desc: "text", net_mg: "int", fine_bp: "int", making_bp: "int", value_paise: "int", making_paise: "int", total_paise: "int" },
  pay: { mode: "text", warn: "text", pan: "text" },
  lm: { cert: "text", until: "text" },
};
const KIND_WORDS = { text: "text", int: "a whole number", bool: "true or false" };
const PAY_MODES = ["set_off", "upi", "bank", "cash"], PAN_TICKS = ["", "pan", "form97"];
const PAY_WARN = /^(?:[a-z0-9_]{1,24}(?:,[a-z0-9_]{1,24}){0,7})?$/;
const CONF_BY = ["otp", "in_person"], LANGS = ["hi", "en", "kn", "ta", "te", "mr", "bn"];
const MASKED_PHONE = /^(?:\+91\*{6}\d{1,2})?$/;

export const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
export const isInt = (v) => typeof v === "number" && Number.isInteger(v);
export const isStr = (v) => typeof v === "string";
export const len = (s) => [...s].length;   // characters, as Python counts them
const alnum = (s) => /^[\p{L}\p{N}]+$/u.test(s);
const whole = (v, lo, hi) => isInt(v) && v >= lo && v <= hi;
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const sameKeys = (o, keys) => Object.keys(o).sort().join() === [...keys].sort().join();
const pad6 = (n) => String(n).padStart(6, "0");
const none = (v) => v === null || v === undefined;

/** Bytes of the canonical form, for any JSON value (core.js canonical refuses fractions, which are reported in words). */
function size(v) {
  const walk = (x) => Array.isArray(x) ? "[" + x.map(walk).join(",") + "]"
    : isObj(x) ? "{" + Object.keys(x).sort().map((k) => JSON.stringify(k) + ":" + walk(x[k])).join(",") + "}" : JSON.stringify(x) ?? "null";
  return new TextEncoder().encode(walk(v)).length;
}
function* texts(v) {
  if (isStr(v)) yield v;
  else if (v !== null && typeof v === "object") for (const x of Object.values(v)) yield* texts(x);
}
/** A real date and time: not 2026-13-45. */
function realTime(ts) {
  const [y, mo, d, h, mi, s] = ts.match(/\d+/g).map(Number), t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d && (h ?? 0) < 24 && (mi ?? 0) < 60 && (s ?? 0) < 60;
}
const isTime = (ts) => isStr(ts) && TS_RE.test(ts) && realTime(ts);
const isDate = (s) => isStr(s) && /^\d{4}-\d{2}-\d{2}$/.test(s) && realTime(s);
/** A field that is there holds its kind; one left out (or null) is fine: a phone may not have it. */
const holds = (v, kind) => none(v) || (kind === "int" ? isInt(v) && Math.abs(v) <= 1e12 : kind === "text" ? isStr(v) : typeof v === "boolean");

function addedFields(payload) {
  const out = [], p = isObj(payload.p) ? payload.p : {}, s2 = p.spot2_bp;
  if (!none(s2) && !whole(s2, 1, 10_000)) out.push("p.spot2_bp must be a whole number from 1 to 10000");
  if (!none(p.check) && p.check !== "" && p.check !== "expert") out.push('p.check must be "expert" when it is there');
  const ph = payload.ph;
  if (!none(ph) && !(isObj(ph) && Object.keys(ph).length > 0 && Object.keys(ph).length <= 6
      && Object.entries(ph).every(([k, v]) => alnum(k) && len(k) <= 12 && isStr(v) && HEX64.test(v)))) {
    out.push("ph must give each photo's SHA-256 as 64 hex characters");
  }
  const pay = payload.pay;
  if (!none(pay)) {
    const get = (k) => own(pay, k) ? pay[k] : "";
    if (isObj(pay) && !Object.keys(pay).every((k) => ["mode", "warn", "pan"].includes(k))) out.push("pay holds only mode, warn and pan: never the PAN itself");
    else if (!isObj(pay) || !["", ...PAY_MODES].includes(get("mode"))) out.push("pay.mode must be set_off, upi, bank, cash or empty");
    else if (!PAN_TICKS.includes(get("pan"))) out.push('pay.pan must be "pan", "form97" or empty');
    else if (!isStr(get("warn")) || !PAY_WARN.test(get("warn"))) out.push("pay.warn must be warning codes joined by commas");
    else if (!get("mode") && !get("pan")) out.push("pay must note how it was paid or the PAN tick");
  }
  const lm = payload.lm;
  if (!none(lm) && !(isObj(lm) && sameKeys(lm, ["cert", "until"]) && isStr(lm.cert) && len(lm.cert.trim()) > 0 && len(lm.cert.trim()) <= 40 && isDate(lm.until))) {
    out.push("lm must give the scale's certificate (1 to 40 characters) and the date it is valid until, like 2027-03-31");
  }
  if (!none(payload.settle)) {   // settled on the melted bar: no blanket melting-loss cut on the receipt
    const cut = Array.isArray(payload.cuts) ? payload.cuts[0] ?? {} : {};
    if (payload.settle !== "melt") out.push('settle must be "melt" when it is there');
    else if (!isObj(cut) || cut.bp !== 0 || cut.amt !== 0) out.push("a receipt settled after melting takes no melting-loss cut: the melted bar decides the amount");
  }
  return out;
}

/** Why a synced payload is not a receipt a counter phone could have made (empty when it is fine). */
export function problems(payload) {
  if (!isObj(payload)) return ["the receipt is not a JSON object"];
  const out = [];
  if (size(payload) > MAX_PAYLOAD_BYTES) out.push(`the receipt is larger than ${MAX_PAYLOAD_BYTES} bytes`);
  if ([...texts(payload)].some((t) => len(t) > MAX_TEXT)) out.push(`a text field is longer than ${MAX_TEXT} characters`);
  const { id: rid, kid, seq } = payload;
  if (!isStr(rid) || !ID_RE.test(rid)) out.push("the receipt id is not RS-<key>-<6-digit number>");
  else if (!(isInt(seq) && rid === `RS-${kid}-${pad6(seq)}`)) out.push("the receipt id does not match its key and number");
  for (const [part, field, hi] of INTS) {
    if (!whole(part ? payload[part]?.[field] : payload[field], 0, hi)) out.push(`${part ? part + "." : ""}${field} must be a whole number from 0 to ${hi}`);
  }
  const cuts = payload.cuts;
  for (const c of Array.isArray(cuts) ? cuts : []) {
    if (!isObj(c) || !["bp", "amt"].every((k) => whole(c[k], 0, 1e12))) { out.push("each cut needs whole-number bp and amt"); break; }
    if (!(holds(c.k, "text") && holds(c.policy_bp, "int") && holds(c.approved, "text"))) { out.push("a cut's k, policy_bp or approved is not what a counter phone sends"); break; }
  }
  if (!(Array.isArray(cuts) && cuts.length >= 1 && cuts.length <= 5 && isObj(cuts[0]) && cuts[0].k === "melting_loss")) out.push("cuts must start with the melting loss");
  for (const part of ["item", "w", "p", "rate", "conf"]) if (!isObj(payload[part])) out.push(`${part} must be an object`);
  if (!none(payload.buy) && !isObj(payload.buy)) out.push("buy must be an object");
  for (const [part, fields] of Object.entries(SHAPE)) {
    const obj = part ? payload[part] : payload;
    if (isObj(obj)) for (const [field, kind] of Object.entries(fields)) if (!holds(obj[field], kind)) out.push(`${part ? part + "." : ""}${field} must be ${KIND_WORDS[kind]}`);
  }
  if (!isTime(payload.ts)) out.push("ts must be the time in India to the second, like 2026-12-04T10:30:00+05:30");
  if (own(payload, "status") && !["confirmed", "disputed"].includes(payload.status)) out.push('status must be "confirmed" or "disputed"');
  const conf = isObj(payload.conf) ? payload.conf : null;
  if (conf && !CONF_BY.includes(conf.by)) out.push('conf.by must be "otp" or "in_person"');
  if (conf && isStr(conf.phone) && !MASKED_PHONE.test(conf.phone)) out.push("conf.phone must be the family's number masked to its last two digits, like +91******12, or empty");
  if (conf && isStr(conf.lang) && !LANGS.includes(conf.lang)) out.push(`conf.lang must be one of ${LANGS.join(", ")}`);
  if (!none(payload.pay) && !isObj(payload.pay)) out.push("pay must be an object");
  return [...out, ...addedFields(payload)];
}

/** What the public checker may show: no full phone number, no names. */
export function masked(payload) {
  const { conf: signed, ...out } = payload, conf = { ...(signed || {}) };
  if (conf.phone && !MASKED_PHONE.test(conf.phone)) conf.phone = conf.phone.slice(0, 3) + "******" + conf.phone.slice(-2);
  delete conf.name;
  return { ...out, conf };
}

/** The fingerprint the phone signs for a photo (core.js photoPrints): SHA-256 of the image's own bytes. */
export async function photoSha(dataUrl) {
  return K.hex(await K.sha256(Uint8Array.from(atob(dataUrl.split(",")[1]), (c) => c.charCodeAt(0))));
}
/** A display photo the phone took: a short kind and a plain base64 JPEG, PNG or WebP under 400 KB. */
export const photoOk = (kind, dataUrl) => isStr(kind) && alnum(kind) && len(kind) <= 12 && isStr(dataUrl) && dataUrl.length < 400_000 && PHOTO_RE.test(dataUrl);

/** Math.round(num / den) for num >= 0, worked out on whole numbers. */
export const halfUp = (num, den) => Math.floor((2 * num + den) / (2 * den));

// ------------------------------------------------------------------ melts: what the melted bar gave back
const MELT_ID_RE = /^MT-[A-Z2-9]{8}-\d{6}$/, CODE_RE = /^[A-Z2-9]{4}-[A-Z2-9]{4}$/;
const MELT_FIELDS = ["v", "kind", "id", "seq", "prev", "kid", "shop", "ts", "staff", "of", "bar", "fine", "rate", "value_paise", "payout_paise", "conf", "status", "sim"];

/** Why a synced melt record is not one a counter phone could have made (empty when it is fine). */
export function meltProblems(payload) {
  if (!isObj(payload)) return ["the melt record is not a JSON object"];
  const out = [], part = (name) => isObj(payload[name]) ? payload[name] : {};
  if (size(payload) > MAX_PAYLOAD_BYTES) out.push(`the melt record is larger than ${MAX_PAYLOAD_BYTES} bytes`);
  const { id: mid, kid, seq } = payload;
  if (payload.v !== 1 || payload.kind !== "melt") out.push('a melt record has v 1 and kind "melt"');
  if (!(isStr(mid) && MELT_ID_RE.test(mid) && whole(seq, 1, 1e6) && mid === `MT-${kid}-${pad6(seq)}`)) out.push("the melt id is not MT-<key>-<6-digit number> matching its key and number");
  if (!(isStr(payload.prev) && HEX64.test(payload.prev))) out.push("prev must be the SHA-256 of this phone's previous melt record");
  for (const f of ["shop", "staff"]) if (!(isStr(payload[f]) && len(payload[f]) > 0 && len(payload[f]) <= MAX_TEXT)) out.push(`${f} must be text`);
  for (const [where, ts] of [["ts", payload.ts], ["conf.at", part("conf").at]]) {
    if (!isTime(ts)) out.push(`${where} must be the time in India to the second, like 2026-12-04T10:30:00+05:30`);
  }
  const of = part("of"), bar = part("bar"), fine = part("fine"), rate = part("rate"), conf = part("conf");
  if (!(sameKeys(of, ["id", "hash", "code"]) && isStr(of.id) && ID_RE.test(of.id) && isStr(of.hash) && HEX64.test(of.hash) && isStr(of.code) && CODE_RE.test(of.code))) {
    out.push("of must name the receipt it settles: its id, SHA-256 and code");
  }
  if (!(sameKeys(bar, ["mg", "bp", "src", "grains_mg", "sim"]) && whole(bar.mg, 1, 1e7) && whole(bar.bp, 1, 1e4) && ["ai", "manual"].includes(bar.src)
      && whole(bar.grains_mg, 0, 1e7) && typeof bar.sim === "boolean")) {
    out.push("bar must give the melted bar's weight (mg), purity (bp), how they were taken, grains removed (mg) and sim");
  }
  if (!(sameKeys(fine, ["counted_mg", "got_mg"]) && whole(fine.counted_mg, 0, 1e7) && whole(fine.got_mg, 0, 1e7))) out.push("fine must give the fine gold counted at the counter and got from the bar, in mg");
  if (!(sameKeys(rate, ["g24_paise"]) && whole(rate.g24_paise, 1, 1e8))) out.push("rate must give the receipt's 24K rate in paise");
  if (!(sameKeys(conf, ["by", "at", "lang", "heard"]) && conf.by === "in_person" && LANGS.includes(conf.lang) && typeof conf.heard === "boolean")) {
    out.push("conf must say the family agreed in person, when, in which language and whether it was read aloud");
  }
  if (!["confirmed", "disputed"].includes(payload.status)) out.push('status must be "confirmed" or "disputed"');
  if (typeof payload.sim !== "boolean") out.push("sim must be true or false");
  if (!(whole(payload.value_paise, 0, 1e12) && payload.payout_paise === payload.value_paise)) out.push("value_paise must be a whole number and the payout must equal it: no cut is taken after melting");
  const extra = Object.keys(payload).filter((k) => !MELT_FIELDS.includes(k));
  if (extra.length) out.push(`a melt record holds no ${extra.sort().join(", ")}`);
  if (!out.length) {   // the arithmetic, as the phone does it
    if (fine.got_mg !== halfUp(bar.mg * bar.bp, 10_000)) out.push("fine.got_mg must be the bar's weight times its purity");
    else if (payload.value_paise !== K.meltValue(bar.mg, bar.bp, rate.g24_paise)) out.push("value_paise must be the bar's gold at the receipt's rate, in whole rupees");
  }
  return out;
}
