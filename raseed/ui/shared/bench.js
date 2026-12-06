// Raseed's in-browser measurements, kept here so anyone can run them again. Open /verify/ (it loads the QR maker and
// onnxruntime-web; jsQR loads on first use), then in the browser console:
//
//   const B = await import("/shared/bench.js");
//   await B.useModel();                                    // the shipped model, or pass another model's URL
//   await B.browserCheck();                                // 48 displays drawn in the browser
//   await B.tamperCheck({ variant: "default" });           // 150 printouts, two in three with a pen edit
//   await B.gallerySearch({ from: 0, count: 12 });         // gallery photos with the display anywhere (48 in all)
//
// Every image is drawn in the browser from fixed seeds, so two models see exactly the same images. Printouts are drawn
// with the checker's own code (core.js drawVerifyBlock) from the demo shop's signed receipts, and read back with the
// checker's own pipeline (core.js readPrintout, compareFigures). Nothing here is a real photo.
import * as K from "/shared/core.js";

export function rand(seed) {   // mulberry32
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (r, xs) => xs[Math.floor(r() * xs.length)];
const between = (r, a, b) => a + r() * (b - a);
const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
async function jpeg(src, quality) {
  const blob = await new Promise((ok) => src.toBlob(ok, "image/jpeg", quality));
  const bmp = await createImageBitmap(blob), c = canvas(bmp.width, bmp.height);
  c.getContext("2d").drawImage(bmp, 0, 0);
  return c;
}
export async function useModel(url = K.MODEL_URL) { K.resetReader(); await K.loadReader(url); return url; }

// ------------------------------------------------------------------ 1. displays drawn in the browser
const LOOKS = {
  scale: { bg: "#B9C4A8", fg: "#262a22", ghost: "#a7b296", kind: "w" },
  meter: { bg: "#0d1512", fg: "#6CF0A8", ghost: "#16241e", kind: "p" },
  led: { bg: "#0a0606", fg: "#ff4a36", ghost: "#2a0f0c", kind: "w" },
  print: { bg: "#ffffff", fg: "#111111", ghost: null, kind: "w" },
};
const value = (r, kind) => (kind === "p" ? 75 + r() * 24.5 : 2 + r() * 46).toFixed(2);
export async function browserCheck({ seed = 1, each = 12 } = {}) {
  const r = rand(seed), warm = canvas(360, 100);
  await K.readCrops([warm]); await K.readCrops([warm]);
  let correct = 0, n = 0, ms = 0;
  const wrong = [];
  for (const look of Object.values(LOOKS)) {
    for (let i = 0; i < each; i++) {
      const text = value(r, look.kind), c = canvas(360, 100), x = c.getContext("2d");
      x.fillStyle = look.bg; x.fillRect(0, 0, 360, 100);
      K.drawSeg(x, text, 30, 18, 64, { color: look.fg, ghost: look.ghost });
      const t0 = performance.now(), [res] = await K.readCrops([c]);
      ms += performance.now() - t0; n++;
      if (res.text === text) correct++; else wrong.push(`${text} -> ${res.text}`);
    }
  }
  return { correct, n, mean_ms: +(ms / n).toFixed(1), wrong };
}

// ------------------------------------------------------------------ 2. catching a pen edit on a printout
export async function printout(p, sig, pen = {}) {   // as the checker's jury test draws one (verify/index.html drawPaper)
  const c = canvas(1400, 560), x = c.getContext("2d");
  x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = "#111"; x.font = "600 34px Newsreader, Georgia, serif"; x.fillText("Demo Jewellers · exchange receipt", 40, 54);
  x.fillStyle = "#555"; x.font = "22px Inter, sans-serif"; x.fillText(`${p.item.desc} ${p.item.hallmark} · ${p.ts.slice(0, 16).replace("T", " ")}`, 40, 90);
  const qr = globalThis.qrcode(0, "L"); qr.addData(await K.packQR(p, sig)); qr.make();
  K.drawVerifyBlock(x, qr, K.printedFigures(p), 380, 40, 130, pen);
  return c;
}
// "default" is exactly the jury test's "photograph at an angle, with blur"; the other two are harder
export const PHOTO = {
  default: () => ({ s: 1, b: 0.035, c: -0.06, d: 0.97, blur: 0.8, q: null }),
  moderate: (r) => ({ s: between(r, 0.6, 1), b: between(r, -0.08, 0.08), c: between(r, -0.1, 0.1), d: between(r, 0.92, 1), blur: between(r, 0.5, 1.5), q: between(r, 0.6, 0.9) }),
  // about half size, steep, blurred and JPEG 40: the QR is found in roughly half of these, as in the first harsh run
  harsh: (r) => ({ s: between(r, 0.45, 0.6), b: between(r, -0.12, 0.12), c: between(r, -0.15, 0.15), d: between(r, 0.85, 1), blur: between(r, 1.0, 1.6), q: 0.4 }),
};
export async function photo(src, variant, r) {
  const v = PHOTO[variant](r), c = canvas(1300, 620), x = c.getContext("2d");
  x.fillStyle = "#8d8478"; x.fillRect(0, 0, c.width, c.height);
  x.save(); x.translate(60, 40); x.transform(1, v.b, v.c, v.d, 0, 0); x.filter = `blur(${v.blur}px)`;
  x.drawImage(src, 0, 0, 1150 * v.s, 460 * v.s); x.restore();
  return v.q ? jpeg(c, v.q) : c;
}
export async function tamperCheck({ variant = "default", trials = 150, seed = 3, from = 0, count = trials } = {}) {
  const ids = (await (await fetch("/api/dashboard")).json()).receipts.map((x) => x.id).sort(), recs = [];
  for (const id of ids) recs.push(await (await fetch(`/api/receipts/${encodeURIComponent(id)}/full`)).json());   // with signatures
  const cache = new Map();
  const fetchPayload = async (id) => {
    if (!cache.has(id)) { const res = await fetch("/api/receipt/" + encodeURIComponent(id)); cache.set(id, res.ok ? (await res.json()).payload : null); }
    return cache.get(id);
  };
  return penTrials(recs, fetchPayload, { variant, trials, seed, from, count });
}
// A scale that shows milligrams gives weights like 20.405 g, and since 6 Dec the printout prints all three decimals
// (core.js grams; before, it printed 20.41). The demo shop's receipts all weigh to two decimals, so these receipts are
// built here from fixed seeds (2 to 48 g, a third decimal always, the rate, purity and cut varied), signed with a key
// made for the run, and read back exactly as tamperCheck reads the demo shop's: same photos, same pen strokes.
export async function threeDecimalCheck({ variant = "default", trials = 150, seed = 5, from = 0, count = trials } = {}) {
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]);
  const kid = await K.keyId(await K.publicJwk(pair)), recs = [], byId = new Map();
  for (let i = 0; i < 30; i++) {
    const r = rand(seed * 7919 + i), gross = 10 * (200 + Math.floor(r() * 4600)) + 1 + Math.floor(r() * 9);   // last digit 1-9
    const p = K.buildPayload({ kid, seq: i + 1, prev: K.ZERO, shop: "S-DEMO-MANDYA", ts: "2026-12-06T11:00:00+05:30",
      staff: "Counter 1", desc: "Chain", huid: "", huid_src: "", hallmark: "22K916", hallmark_bp: 9160,
      gross_mg: gross, stones_mg: r() < 0.7 ? 0 : 10 * Math.floor(r() * 60),
      w_src: "ai", w_conf: 97, meter_bp: 8900 + Math.floor(r() * 450), p_src: "ai", p_conf: 95,
      rate_paise: 1150000 + Math.floor(r() * 200000), rate_src: "IBJA 999 PM", rate_at: "2026-12-04T15:30:00+05:30",
      cut_bp: 100 + Math.floor(r() * 400), policy_bp: 200, conf_by: "otp", conf_at: "2026-12-06T11:00:00+05:30", phone: "",
      lang: "hi", heard: true, status: "confirmed" });
    recs.push({ payload: p, sig: await K.sign(pair.privateKey, p) }); byId.set(p.id, p);
  }
  return penTrials(recs, async (id) => byId.get(id) || null, { variant, trials, seed, from, count });
}
async function penTrials(recs, fetchPayload, { variant, trials, seed, from, count }) {
  const out = { variant, trials: 0, clean: 0, clean_valid: 0, clean_unclear: 0, clean_false_alarm: 0, edited: 0, caught: 0,
    caught_read_exactly: 0, unclear: 0, missed: 0, qr_not_found: 0, other_error: 0, missed_cases: [], false_alarm_cases: [] };
  for (let i = from; i < Math.min(trials, from + count); i++) {
    const r = rand(seed * 100003 + i * 7 + variant.length), rec = recs[i % recs.length], p = rec.payload, figs = K.printedFigures(p);
    let pen = {}, edit = null;
    if (i % 3) {   // two in three printouts get one pen stroke that turns a digit into another
      const options = [];
      figs.forEach((f, k) => { let di = 0; for (const ch of f.text) { if (ch === ".") continue; for (const [to, segs] of K.PEN_EDITS[ch] || []) options.push({ k, di, to, segs }); di++; } });
      edit = pick(r, options);
      pen = { [edit.k]: { [edit.di]: edit.segs } };
      let di = 0;
      edit.text = [...figs[edit.k].text].map((ch) => (ch === "." ? ch : di++ === edit.di ? edit.to : ch)).join("");
    }
    const shot = await photo(await printout(p, rec.sig, pen), variant, r);
    const res = await K.readPrintout(shot.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, shot.width, shot.height), fetchPayload);
    out.trials++;
    if (res.error) { res.noQR ? out.qr_not_found++ : out.other_error++; continue; }
    const cmp = K.compareFigures(res.signed.payload, res.reads);
    if (!edit) {
      out.clean++;
      if (cmp.verdict === "valid") out.clean_valid++;
      else if (cmp.verdict === "altered") { out.clean_false_alarm++; out.false_alarm_cases.push(`${p.id}: ${cmp.changed.map((c) => `${c.text} read ${c.printed}`).join(", ")}`); }
      else out.clean_unclear++;
    } else {
      out.edited++;
      if (cmp.verdict === "altered") {
        out.caught++;
        const hit = cmp.changed.find((c) => c.key === figs[edit.k].key);
        if (hit && hit.printed === edit.text) out.caught_read_exactly++;
      } else if (cmp.verdict === "unclear") out.unclear++;
      else { out.missed++; out.missed_cases.push(`${p.id}: ${figs[edit.k].text} -> ${edit.text}`); }
    }
  }
  return out;
}

// ------------------------------------------------------------------ 3. finding the display in a gallery photo
const SCHEMES = [
  { body: "#2a2826", screen: "#B9C4A8", fg: "#262a22", ghost: "#a7b296" }, { body: "#121212", screen: "#0a0606", fg: "#ff4a36", ghost: "#2a0f0c" },
  { body: "#22282b", screen: "#0d1512", fg: "#6CF0A8", ghost: "#16241e" }, { body: "#d9d4c8", screen: "#e8eadf", fg: "#1c1c1c", ghost: "#d6d8cc" },
];
async function galleryPhoto(i, seed) {
  const r = rand(seed * 1009 + i), W = 1200, H = 1600, text = (2 + r() * 46).toFixed(2), s = SCHEMES[i % SCHEMES.length];
  const c = canvas(W, H), x = c.getContext("2d");
  x.fillStyle = pick(r, ["#7b6a58", "#cfc6b8", "#3d3a36", "#a89c8a", "#efe9df"]); x.fillRect(0, 0, W, H);
  for (let k = 0; k < 14; k++) {   // things on the counter
    const w = between(r, 40, 300), h = between(r, 20, 200);
    x.save(); x.translate(r() * W, r() * H); x.rotate(between(r, -1, 1));
    x.fillStyle = `hsl(${Math.floor(r() * 360)},${Math.floor(between(r, 5, 40))}%,${Math.floor(between(r, 15, 85))}%)`;
    x.fillRect(-w / 2, -h / 2, w, h); x.restore();
  }
  const dw = W * between(r, 0.42, 0.87), dh = dw / between(r, 2.6, 3.4), dx = between(r, 0, W - dw), dy = H * between(r, 0.18, 0.78) - dh / 2;
  x.fillStyle = s.body; x.beginPath(); x.roundRect(dx - dw * 0.06, dy - dh * 0.18, dw * 1.12, dh * 1.36, dh * 0.12); x.fill();
  x.fillStyle = s.screen; x.beginPath(); x.roundRect(dx, dy, dw, dh, dh * 0.06); x.fill();
  const h = dh * 0.62, tw = K.drawSeg(canvas(8, 8).getContext("2d"), text, 0, 0, h).width;
  K.drawSeg(x, text, dx + (dw - tw) / 2, dy + (dh - h) / 2, h, { color: s.fg, ghost: s.ghost });
  x.save(); x.translate(between(r, 120, W - 120), between(r, 120, H - 120)); x.rotate(between(r, -0.4, 0.4));   // a price tag
  x.fillStyle = "#fff"; x.fillRect(-120, -48, 240, 96); x.fillStyle = "#111"; x.font = "600 40px Inter, sans-serif";
  x.fillText("Rs " + Math.floor(between(r, 500, 90000)).toLocaleString("en-IN"), -100, 14); x.restore();
  return { photo: await jpeg(c, 0.8), text, W, H };
}
// every search box's reading for each gallery photo, in the app's box order, so search rules can be compared offline
export async function galleryReads({ n = 48, seed = 11, from = 0, count = n } = {}) {
  const out = [];
  for (let i = from; i < Math.min(n, from + count); i++) {
    const { photo: ph, text, W, H } = await galleryPhoto(i, seed), rects = K.searchRects(W, H), reads = [];
    for (let j = 0; j < rects.length; j += 48) reads.push(...(await K.readCrops(rects.slice(j, j + 48).map((r) => K.cropCanvas(ph, r)))).map((r) => [r.text, +r.conf.toFixed(4)]));
    out.push({ i, text, reads });
  }
  return out;
}
export async function gallerySearch({ n = 48, seed = 11, from = 0, count = n } = {}) {
  const valid = (t) => /^\d{1,4}\.\d{1,3}$/.test(t) && +t > 0;
  const out = { n: 0, centre: { correct: 0 }, plain_vote: { correct: 0, declined: 0, wrong: 0 }, clear_winner: { correct: 0, declined: 0, wrong: 0 }, wrong_cases: [], boxes_read: 0 };
  for (let i = from; i < Math.min(n, from + count); i++) {
    const { photo: ph, text, W, H } = await galleryPhoto(i, seed), sw = W * 0.8, sh = sw / 3.6;
    const [centre] = await K.readCrops([K.cropCanvas(ph, [W * 0.1, (H - sh) / 2, sw, sh])]);
    if (centre.text === text) out.centre.correct++;
    const rects = K.searchRects(W, H);
    for (const [rule, opts] of [["plain_vote", { margin: 0, minVotes: 1, earlyVotes: Infinity }], ["clear_winner", { info: {} }]]) {
      const best = await K.readBest(ph, rects, valid, opts);
      if (rule === "clear_winner") out.boxes_read += opts.info.read;   // the app's own search, early stop included
      if (!best) out[rule].declined++;
      else if (best.text === text) out[rule].correct++;
      else { out[rule].wrong++; if (rule === "clear_winner") out.wrong_cases.push(`${text} -> ${best.text}`); }
    }
    out.n++;
  }
  return out;
}
