// Reads a phone photo of an XRF machine's report: the Excel sheet its software shows on the shop's computer (8 Dec).
// Built for the layout one jeweller's machine shows, from the 21 photos he sent (7-8 Dec): the red "Gold Purity" and
// "Karat" figures, then the table of other metals, in two layouts ("gold", 6 rows x 3 columns, and "puregold", 3 x 3).
// The display reader in core.js reads every number; it was not retrained for this report.
// Two checks the report itself carries decide what is kept:
//   karat = purity x 24 / 100, to the cent: the purity is kept only with a karat that matches it, so a misread larger
//   than about 0.04% can't get through (a 0.01 karat step is 0.0417% purity);
//   gold plus every other metal = 99.99 exactly, as on all 21 reports he sent: the table is kept only when it adds up,
//   and when up to two cells can't be read but the rest already make 99.99, those cells must be 0.00 (none is negative).
// The sheet's "Date & Time" cell is not read: it shows when the file was opened, not when the piece was tested (all 21
// reports, tested 3-7 Dec, show 7 Dec 5:29-5:56 PM, when he photographed them).
// Everything but readXrf works on plain arrays, so tests run in node (tests/js_xrf.mjs); model/xrf_bench.mjs measures
// this file in Chrome on his photos.

export const LAYOUTS = {
  gold: [["Silver", "Iridium", "Nickel"], ["Copper", "Cadmium", "Tin"], ["Zinc", "Palladium", "Osmium"],
    ["Ruthenium", "Lead", "Chromium"], ["Indium", "Iron", "Bismuth"], ["Rhenium", "Cobalt", "Other"]],
  puregold: [["Silver", "Copper", "Zinc"], ["Ruthenium", "Rhenium", "Osmium"], ["Iridium", "Cadmium", "Other"]],
};
// Heavy metals that melting finds and a surface reading can miss (they stay behind as hard grains); solder boils off.
export const HIDDEN = ["Iridium", "Ruthenium", "Osmium", "Rhenium"];
export const SOLDER = ["Cadmium", "Lead"];
export const TOTAL = 9999;   // hundredths: the parts of every report add to 99.99
const NUM = /^\d{1,3}\.\d{2}$/, VAL = /^\d{1,2}\.\d{2}$/;
export const cents = (t) => Math.round(parseFloat(t) * 100);

/** karat = purity x 24 / 100 to the cent ("91.62", "21.99" -> true). Integer arithmetic. */
export const karatMatches = (purity, karat) => NUM.test(purity) && NUM.test(karat) && cents(purity) <= 10000
  && Math.abs(cents(purity) * 24 - cents(karat) * 100) <= 51;

/** The table's verdict from its cells ({name: "2.60" | null}) and the purity: every cell read and the parts add to
 *  99.99; or up to two unread and the rest already add to 99.99, so those are 0.00. */
export function tableVerdict(purity, cells) {
  const names = Object.keys(cells), unread = names.filter((n) => cells[n] == null);
  const sum = cents(purity) + names.reduce((a, n) => a + (cells[n] == null ? 0 : cents(cells[n])), 0);
  const ok = sum === TOTAL && unread.length <= 2;
  const filled = ok ? Object.fromEntries(names.map((n) => [n, cells[n] ?? "0.00"])) : cells;
  const listed = (set) => ok ? set.filter((n) => n in filled && cents(filled[n]) > 0).map((n) => `${n} ${filled[n]}`) : [];
  return { ok, sum, unread, implied: ok ? unread : [], cells: filled, hidden: listed(HIDDEN), solder: listed(SOLDER) };
}

/** A cell always shows two decimals, so three or four digits read with no dot are a dot the photo lost: "447" is 4.47.
 *  A lost last digit ("0.0" for 0.04) can't be put back, so it stays unread. */
export const cellText = (raw) => /^\d{3,4}$/.test(raw) ? (parseInt(raw, 10) / 100).toFixed(2) : raw;

/** What the receipt keeps of the report besides gold (p.xrf, a text field the server caps at 200 characters): the
 *  karat, then the other metals, hidden ones first and then the largest, as many as fit. */
export function reportText(karat, table, max = 200) {
  if (!table?.ok) return `karat ${karat}; table not read`;
  const list = Object.entries(table.cells).filter(([, v]) => cents(v) > 0)
    .sort((a, b) => HIDDEN.includes(b[0]) - HIDDEN.includes(a[0]) || cents(b[1]) - cents(a[1])).map(([k, v]) => `${k.toLowerCase()} ${v}`);
  const make = (n) => `karat ${karat}; ${!list.length ? "no other metal" : !n ? `${list.length} other metals`
    : list.slice(0, n).join(", ") + (n < list.length ? `, ${list.length - n} more` : "")}; parts add to 99.99`;
  let n = list.length;
  while (n > 0 && make(n).length > max) n--;
  return make(n);
}

/** The table from each cell's crop reads (votes: name -> {text: crops}). A cell three crops agree on is read. If those
 *  reads don't add to 99.99, the total may settle one cell, with one of the crops' own reads: a doubtful cell (no three
 *  agree) one of its reads or 0.00, a read cell a read that two crops gave; and only when exactly one way adds up. One
 *  cell, because for two the total fixes only their sum: two misreads can cancel (3.53 read 3.59 and 0.06 read 0.00 on
 *  a simulated photo, 8 Dec). A table the total can't pin down is declined, never guessed. */
export function resolveTable(purity, votes, { maxPicks = 1, freeZero = true } = {}) {
  const names = Object.keys(votes), top = {}, opts = {};
  for (const n of names) {
    const v = Object.entries(votes[n] || {}).sort((a, b) => b[1] - a[1]);
    top[n] = v[0] && v[0][1] >= 3 ? v[0][0] : null;
    opts[n] = top[n] != null ? [top[n], ...v.slice(1).filter((e) => e[1] >= 2).map((e) => e[0])] : [...new Set([...v.map((e) => e[0]), ...(freeZero ? ["0.00"] : [])])];
  }
  const first = tableVerdict(purity, top);
  if (first.ok || names.filter((n) => top[n] == null).length > maxPicks) return first;
  let ways = new Map([[`${cents(purity)},0`, { n: 1, pick: {} }]]);   // "sum,cells picked" -> ways (capped at 2), one of them
  for (const n of names) {
    const next = new Map();
    for (const [key, w] of ways) {
      const [s, k] = key.split(",").map(Number);
      for (const o of opts[n]) {
        const t = s + cents(o), kk = k + (o === top[n] ? 0 : 1);
        if (t > TOTAL || kk > maxPicks) continue;
        const e = next.get(`${t},${kk}`);
        if (e) e.n = Math.min(2, e.n + w.n); else next.set(`${t},${kk}`, { n: w.n, pick: { ...w.pick, [n]: o } });
      }
    }
    ways = next;
  }
  const hits = Array.from({ length: maxPicks }, (_, i) => ways.get(`${TOTAL},${i + 1}`)).filter(Boolean);
  if (hits.length !== 1 || hits[0].n !== 1) return first;
  const v = tableVerdict(purity, hits[0].pick);
  return { ...v, unread: first.unread, implied: names.filter((n) => hits[0].pick[n] !== top[n]) };
}

// ------------------------------------------------------------------ image steps (plain arrays)
/** A made-up report for the simulated screen (/instrument/). It passes the same checks as a real one (the parts add to
 *  99.99, karat = purity x 24 / 100) and now and then holds a heavy metal that melting finds. R: a 0-1 random source. */
export function simReport(purity, R = Math.random) {
  const pc = cents(purity), layout = pc >= 9800 ? "puregold" : "gold", c = {};
  LAYOUTS[layout].flat().forEach((n) => (c[n] = 0));
  let rest = TOTAL - pc;
  const put = (name, v) => { v = Math.max(0, Math.min(rest, Math.round(v))); c[name] += v; rest -= v; };
  if (layout === "gold") {
    if (R() < 0.3) put(HIDDEN[Math.floor(R() * HIDDEN.length)], 15 + R() * 150);
    if (R() < 0.8) put("Zinc", R() * Math.min(150, rest * 0.15));
    if (R() < 0.7) put("Cadmium", R() < 0.2 ? 30 + R() * 80 : 2 + R() * 8);
    if (R() < 0.1) put("Lead", 10 + R() * 70);
    put("Silver", rest * (0.2 + R() * 0.4));
  } else put("Silver", rest * (0.7 + R() * 0.3));
  put("Copper", rest);
  const fig = (v) => (v / 100).toFixed(2);
  return { layout, purity: fig(pc), karat: fig(Math.round((pc * 24) / 100)),
    cells: Object.fromEntries(Object.entries(c).map(([n, v]) => [n, fig(v)])), hidden: HIDDEN.filter((n) => c[n] > 0) };
}

export function redMask({ width: W, height: H, data: d }) {
  const m = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) { const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2]; m[i] = r > 110 && r - g > 55 && r - b > 40 ? 1 : 0; }
  return m;
}

/** 8-connected parts of a 0/1 mask: [{x, y, w, h, a, cx, cy}], kept if area >= amin and hmin <= h <= hmax, w <= wmax. */
export function components(mask, W, H, { amin = 6, hmin = 2, hmax = 120, wmax = 4 * hmax } = {}) {
  const seen = new Uint8Array(W * H), stack = new Int32Array(W * H), out = [];
  for (let s = 0; s < W * H; s++) {
    if (!mask[s] || seen[s]) continue;
    let top = 0, a = 0, x0 = W, y0 = H, x1 = -1, y1 = -1;
    stack[top++] = s; seen[s] = 1;
    while (top) {
      const p = stack[--top], x = p % W, y = (p - x) / W; a++;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (let yy = Math.max(0, y - 1); yy <= Math.min(H - 1, y + 1); yy++)
        for (let xx = Math.max(0, x - 1); xx <= Math.min(W - 1, x + 1); xx++) {
          const q = yy * W + xx; if (mask[q] && !seen[q]) { seen[q] = 1; stack[top++] = q; }
        }
    }
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    if (a >= amin && h >= hmin && h <= hmax && w <= wmax) out.push({ x: x0, y: y0, w, h, a, cx: x0 + w / 2, cy: y0 + h / 2 });
  }
  return out;
}

const rot = (c, th) => { const s = Math.sin(th), co = Math.cos(th); return [c.cx * co + c.cy * s, c.cy * co - c.cx * s]; };

/** The red Gold Purity / Karat line: the angle (+-20 degrees) at which the tallest red text lines up best, so a tilted
 *  photo works. -> {th, hb (its text height), members} or null. */
export function purityLine(comps) {
  if (comps.length < 6) return null;
  const hs = comps.map((c) => c.h).sort((a, b) => a - b), hb = hs[Math.floor(hs.length * 0.9)];
  const big = comps.filter((c) => c.h >= 0.6 * hb);
  let best = null;
  for (let k = -40; k <= 40; k++) {
    const th = (k * 0.5 * Math.PI) / 180, s = Math.sin(th), co = Math.cos(th);
    const ys = big.map((c) => [c.cy * co - c.cx * s, c.h]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    let i = 0, sum = 0;
    for (let j = 0; j < ys.length; j++) {
      sum += ys[j][1];
      while (ys[j][0] - ys[i][0] > 0.3 * hb) sum -= ys[i++][1];
      if (!best || sum > best.score || (sum === best.score && Math.abs(k) < Math.abs(best.k))) best = { score: sum, k, th, y0: (ys[i][0] + ys[j][0]) / 2 };
    }
  }
  const s = Math.sin(best.th), co = Math.cos(best.th);
  const members = comps.filter((c) => Math.abs(c.cy * co - c.cx * s - best.y0) < 0.55 * hb && c.h >= 0.25 * hb);
  return { th: best.th, hb, members };
}

/** Parts into words along the line: a gap wider than `gap` starts a new word. */
export function groups(members, th, gap) {
  const cs = [...members].sort((a, b) => rot(a, th)[0] - rot(b, th)[0]), out = [];
  let cur = [cs[0]], right = rot(cs[0], th)[0] + cs[0].w / 2;
  for (const c of cs.slice(1)) {
    const u = rot(c, th)[0];
    if (u - c.w / 2 - right < gap) cur.push(c); else { out.push(cur); cur = [c]; right = -Infinity; }
    right = Math.max(right, u + c.w / 2);
  }
  out.push(cur);
  return out;
}

/** A crop along angle th around parts cs, padded, scaled so text of height textH is targetH pixels tall. */
export function cropBox(cs, th, { padY, padX = padY, textH, targetH = 22 }) {
  const s = Math.sin(th), co = Math.cos(th), us = [], vs = [];
  for (const c of cs) for (const [x, y] of [[c.x, c.y], [c.x + c.w, c.y], [c.x, c.y + c.h], [c.x + c.w, c.y + c.h]]) {
    us.push(x * co + y * s); vs.push(y * co - x * s);
  }
  const u0 = Math.min(...us) - padX, u1 = Math.max(...us) + padX, v0 = Math.min(...vs) - padY, v1 = Math.max(...vs) + padY;
  const k = targetH / (textH || Math.max(...vs) - Math.min(...vs));
  return { th, u0, v0, k, W: Math.max(1, Math.round((u1 - u0) * k)), H: Math.max(1, Math.round((v1 - v0) * k)) };
}

const median = (a) => { const s = [...a].sort((x, y) => x - y), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };

/** Rows of words in the straightened table: label, value, label, value ... (colons and specks are dropped). */
export function tableWords({ width: W, height: H, data: d }, hb) {
  const g = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) g[i] = Math.round(0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]);
  // local mean over a (win x win) box, borders reflected as cv2.blur does
  const win = Math.floor(hb * 1.6) | 1, r = win >> 1, PW = W + 2 * r, PH = H + 2 * r;
  const ref = (i, n) => (i < 0 ? -i : i >= n ? 2 * n - 2 - i : i);
  const I = new Float64Array((PW + 1) * (PH + 1));
  for (let y = 0; y < PH; y++) {
    let row = 0;
    for (let x = 0; x < PW; x++) { row += g[ref(y - r, H) * W + ref(x - r, W)]; I[(y + 1) * (PW + 1) + x + 1] = I[y * (PW + 1) + x + 1] + row; }
  }
  const dark = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const S = I[(y + win) * (PW + 1) + x + win] - I[y * (PW + 1) + x + win] - I[(y + win) * (PW + 1) + x] + I[y * (PW + 1) + x];
    dark[y * W + x] = g[y * W + x] < (S / (win * win)) * 0.86 ? 1 : 0;
  }
  // cell borders: straight runs at least 2.2 text heights wide or 1.2 tall (a run touching the edge: half that)
  const runs = (m, L, horiz) => {
    const out = new Uint8Array(W * H), n1 = horiz ? H : W, n2 = horiz ? W : H, at = (a, b) => (horiz ? a * W + b : b * W + a);
    for (let a = 0; a < n1; a++) for (let b = 0; b < n2;) {
      if (!m[at(a, b)]) { b++; continue; }
      let e = b; while (e < n2 && m[at(a, e)]) e++;
      if (e - b >= L || ((b === 0 || e === n2) && e - b >= Math.ceil(L / 2))) for (let t = b; t < e; t++) out[at(a, t)] = 1;
      b = e;
    }
    return out;
  };
  const hl = runs(dark, Math.floor(hb * 2.2), true), vl = runs(dark, Math.floor(hb * 1.2), false);
  const text = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let line = 0;
    for (let yy = Math.max(0, y - 1); yy <= Math.min(H - 1, y + 1) && !line; yy++)
      for (let xx = Math.max(0, x - 1); xx <= Math.min(W - 1, x + 1); xx++) if (hl[yy * W + xx] || vl[yy * W + xx]) { line = 1; break; }
    text[y * W + x] = dark[y * W + x] && !line ? 1 : 0;
  }
  const solid = runs(text, 2, false);   // specks: a single row of pixels
  const th = Math.max(4, Math.round(hb * 0.6)), kw = Math.max(3, Math.floor(th * 0.9)), ax = kw >> 1;
  const blob = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    for (let t = x - ax; t <= x - ax + kw - 1; t++) if (t >= 0 && t < W && solid[y * W + t]) { blob[y * W + x] = 1; break; }
  }
  const words = components(blob, W, H, { amin: 6, hmax: Math.floor(hb * 1.4) }).filter((c) => c.h >= 0.45 * th && c.w >= 2 * th && c.w < W * 0.3);   // narrower: a colon's dots (a sharp photo keeps them)
  const rows = [];
  for (const c of [...words].sort((a, b) => a.cy - b.cy)) {
    const R = rows.find((R) => Math.abs(c.cy - R.cy) < 0.55 * th);
    if (R) { R.w.push(c); R.cy = median(R.w.map((k) => k.cy)); } else rows.push({ w: [c], cy: c.cy });
  }
  return { th, rows: rows.filter((R) => R.w.length >= 3).map((R) => R.w.sort((a, b) => a.cx - b.cx)) };
}

/** Which word in each row is the value in each of the three columns: from rows with exactly six words (label, value,
 *  label, value, label, value), the value columns' centres; then the nearest word to each centre in every row. */
export function valueCells(rows) {
  const six = rows.filter((r) => r.length === 6);
  if (six.length < 2) return null;
  const cols = [1, 3, 5].map((i) => median(six.map((r) => r[i].cx)));
  const reach = Math.min(cols[1] - cols[0], cols[2] - cols[1]) / 4;
  return rows.map((r) => cols.map((x) => {
    const c = r.reduce((b, w) => (Math.abs(w.cx - x) < Math.abs(b.cx - x) ? w : b));
    return Math.abs(c.cx - x) < reach ? c : null;
  }));
}

// ------------------------------------------------------------------ in the browser
const NUDGES = [[0.7, 0.35, 0], [0.9, 0.5, 0], [0.7, 0.35, -0.12], [0.7, 0.35, 0.12], [0.55, 0.6, 0]];   // padX, padY, shift

function drawCrop(src, b) {
  const c = document.createElement("canvas"); c.width = b.W; c.height = b.H;
  const x = c.getContext("2d", { willReadFrequently: true }), s = Math.sin(b.th), co = Math.cos(b.th);
  x.fillStyle = "#fff"; x.fillRect(0, 0, b.W, b.H); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high";
  x.setTransform(b.k * co, -b.k * s, b.k * s, b.k * co, -b.k * b.u0, -b.k * b.v0);
  x.drawImage(src, 0, 0);
  return c;
}

/** Read the report in a photo (a canvas). `read` is core.js readCrops. -> null when the red Gold Purity line can't be
 *  read with a karat that matches it; else {purity, karat, crop (the purity figure), table: tableVerdict + layout, or null}. */
export async function readXrf(src, read, dbg = null) {   // dbg: an object to fill with the steps, for model/xrf_bench.mjs
  const W = src.width, H = src.height, img = src.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, W, H);
  const comps = components(redMask(img), W, H), line = purityLine(comps);
  if (!line) return null;
  const { th, hb, members } = line, gs = groups(members, th, 0.42 * hb), boxes = [];
  for (let i = 0; i < gs.length; i++) for (let j = i; j < Math.min(i + 2, gs.length); j++)
    boxes.push({ i, j, b: cropBox(gs.slice(i, j + 1).flat(), th, { padY: 0.35 * hb, textH: hb }) });
  const reads = await read(boxes.map((x) => drawCrop(src, x.b)));
  const cands = boxes.map((x, n) => ({ ...x, ...reads[n] })).filter((r) => NUM.test(r.text) && r.conf >= 0.5);
  let pk = null;
  for (const a of cands) { for (const b of cands) if (b.i > a.j && karatMatches(a.text, b.text)) { pk = [a, b]; break; } if (pk) break; }
  if (!pk) return null;
  const out = { purity: pk[0].text, karat: pk[1].text, table: null,   // crop: the purity figure alone (the whole line shows as blank space in a 132 x 40 thumbnail)
    crop: drawCrop(src, cropBox(gs.slice(pk[0].i, pk[0].j + 1).flat(), th, { padY: 0.6 * hb, padX: 0.5 * hb, textH: hb, targetH: 40 })) };
  // the table: between the red line and the red note under it, straightened along the line
  const R = (c) => rot(c, th);
  const lu0 = Math.min(...members.map((c) => R(c)[0] - c.w / 2)), lu1 = Math.max(...members.map((c) => R(c)[0] + c.w / 2));
  const lv1 = Math.max(...members.map((c) => R(c)[1] + c.h / 2));
  const below = comps.filter((c) => R(c)[1] > lv1 + 0.5 * hb && lu0 - hb < R(c)[0] && R(c)[0] < lu1 + 2 * hb);
  let noteV = null;
  for (const v of below.map((c) => R(c)[1]).sort((a, b) => a - b)) {
    const band = below.filter((c) => Math.abs(R(c)[1] - v) < 0.3 * hb);
    if (band.length >= 15) { noteV = Math.min(...band.map((c) => R(c)[1] - c.h / 2)); break; }
  }
  if (dbg) Object.assign(dbg, { hb, noteV, lv1 });
  if (noteV == null) return out;
  const tb = { th, u0: lu0 - 0.3 * hb, v0: lv1 + 0.15 * hb, k: 1 };
  tb.W = Math.floor(lu1 + 0.6 * hb - tb.u0); tb.H = Math.floor(noteV - 0.1 * hb - tb.v0);
  if (tb.W < 50 || tb.H < 3 * hb) return out;
  const tab = drawCrop(src, tb), { th: tth, rows } = tableWords(tab.getContext("2d").getImageData(0, 0, tb.W, tb.H), hb);
  if (dbg) dbg.rows = rows.map((r) => r.map((w) => `${w.x}:${w.w}x${w.h}`).join(" "));
  const layout = rows.length === 6 ? "gold" : rows.length === 3 ? "puregold" : null, cells = layout && valueCells(rows);
  if (!cells) return out;
  const jobs = [];
  cells.forEach((row, ri) => row.forEach((c, ci) => {
    if (c) for (const [px, py, dy] of NUDGES)
      jobs.push({ key: `${ri},${ci}`, b: cropBox([{ ...c, y: c.y + dy * tth }], 0, { padY: py * tth, padX: px * tth, textH: Math.max(tth, 0.8 * c.h) }) });
  }));
  const got = jobs.length ? await read(jobs.map((j) => drawCrop(tab, j.b))) : [], votes = {};
  jobs.forEach((j, n) => {
    const { text: raw, conf } = got[n];
    const text = cellText(raw);
    if (VAL.test(text) && conf >= 0.5) (votes[j.key] ||= {})[text] = (votes[j.key][text] || 0) + 1;
    else if (dbg) ((dbg.lowRaw ||= {})[j.key] ||= []).push(`${text || "-"}@${conf.toFixed(2)}`);
  });
  const byName = {};
  LAYOUTS[layout].forEach((row, ri) => row.forEach((name, ci) => (byName[name] = votes[`${ri},${ci}`] || {})));
  if (dbg) Object.assign(dbg, { votes: byName, low: Object.fromEntries(LAYOUTS[layout].flatMap((row, ri) => row.map((n, ci) => [n, dbg.lowRaw?.[`${ri},${ci}`] || []]))) });
  out.table = { layout, ...resolveTable(out.purity, byName) };
  return out;
}
