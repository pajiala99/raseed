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
export const ratePerG = (paise) => (paise / 100).toFixed(2);   // printed figure: digits and a point only, for the reader
/** How many decimals a display reading shows: "39.51" has 2. */
export const decimals = (t) => (String(t).split(".")[1] || "").length;
/** The decimals an instrument shows, once its last two confirmed camera readings agree; null until then. */
export const knownDecimals = (history) => (history?.length >= 2 && history.at(-1) === history.at(-2) ? history.at(-1) : null);
/** The rate for people to read, grouped the Indian way: 12,400.60. */
export const rateText = (paise) => (paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** What changes hands. Without a new purchase the family receives the payout. With one, the payout is credited
 *  against the new piece and only the balance moves, one way or the other. */
export function settlement(p) {
  if (!p.buy) return { label: "Family receives", paise: p.payout_paise, net: false, pays: false };
  const bal = p.balance_paise ?? p.buy.total_paise - p.payout_paise;
  return { label: bal > 0 ? "Family pays" : "Family receives", paise: Math.abs(bal), net: true, pays: bal > 0 };
}
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "2026-11-30T19:56:00+05:30" -> "30 Nov 2026, 19:56", the time as the record states it (IST), never shifted. */
export const when = (ts, year = true) => !ts ? "" :
  `${+ts.slice(8, 10)} ${MONTHS[+ts.slice(5, 7) - 1]}${year ? " " + ts.slice(0, 4) : ""}, ${ts.slice(11, 16)}`;
export const toMg = (s) => Math.round(parseFloat(s) * 1000);
export const toBp = (s) => Math.round(parseFloat(s) * 100);
export function hallmarkBp(h) {   // "22K916" -> 9160 basis points
  const m = /(\d{3})\s*$/.exec(h || ""); if (m) return parseInt(m[1], 10) * 10;
  const k = /(\d{2})\s*K/i.exec(h || ""); return k ? Math.round((parseInt(k[1], 10) / 24) * 10000) : 0;
}

// ------------------------------------------------------------------ the receipt (mirrors raseed/seed.py build_payload)
export function buildPayload(r) {
  const net = r.gross_mg - r.stones_mg;
  const agree = r.hallmark_bp > 0 && Math.abs(r.meter_bp - r.hallmark_bp) <= (r.agree_bp ?? 50);
  const used = agree ? r.hallmark_bp : r.meter_bp;
  // Money is signed in whole rupees (since 6 Dec): a jeweller settles in rupees, and every figure the family sees or
  // hears then adds up exactly. When the record kept paise and each screen rounded each figure on its own, 11 of the
  // 34 demo receipts showed a value minus the cut one rupee away from the payout. Mirrored in seed.build_payload.
  const value = Math.round((net * used * r.rate_paise) / 1_000_000_000) * 100;
  const cutAmt = Math.round((value / 100) * r.cut_bp / 10_000) * 100;
  const p = {
    v: 1, kind: "exchange", id: `RS-${r.kid}-${String(r.seq).padStart(6, "0")}`, seq: r.seq, prev: r.prev, kid: r.kid,
    shop: r.shop, ts: r.ts, staff: r.staff,
    item: { desc: r.desc, huid: r.huid, huid_src: r.huid_src, hallmark: r.hallmark },
    w: { gross_mg: r.gross_mg, stones_mg: r.stones_mg, net_mg: net, src: r.w_src, conf: r.w_conf, sim: true },
    p: { meter_bp: r.meter_bp, used_bp: used, basis: agree ? "hallmark, meter within 0.50%" : "meter reading",
         src: r.p_src, conf: r.p_conf, sim: true },
    rate: { g24_paise: r.rate_paise, src: r.rate_src, at: r.rate_at, stale: !!r.rate_stale },
    cuts: [{ k: "melting_loss", bp: r.cut_bp, amt: cutAmt, policy_bp: r.policy_bp, approved: r.approved ?? null }],
    value_paise: value, payout_paise: value - cutAmt,
    conf: { by: r.conf_by, at: r.conf_at, phone: r.phone || "", lang: r.lang, heard: !!r.heard },
    status: r.status, sim: true,
  };
  if (r.buy && r.buy.net_mg > 0) {
    const bv = Math.round((r.buy.net_mg * r.buy.fine_bp * r.rate_paise) / 1_000_000_000) * 100;
    const making = Math.round((bv / 100) * r.buy.making_bp / 10_000) * 100;
    p.buy = { desc: r.buy.desc, net_mg: r.buy.net_mg, fine_bp: r.buy.fine_bp, making_bp: r.buy.making_bp,
              value_paise: bv, making_paise: making, total_paise: bv + making };
    p.balance_paise = p.buy.total_paise - p.payout_paise;   // >0: family pays; <0: family receives
  }
  return p;
}
// the four figures the printout carries in seven-segment type, in print order
export function printedFigures(p) {
  return [
    { key: "net", label: "NET g", text: grams(p.w.net_mg) },
    { key: "purity", label: "PURITY %", text: pct(p.p.used_bp) },
    { key: "rate", label: "RATE Rs/g", text: ratePerG(p.rate.g24_paise) },
    { key: "payout", label: "PAYOUT Rs", text: String(Math.round(p.payout_paise / 100)) },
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
