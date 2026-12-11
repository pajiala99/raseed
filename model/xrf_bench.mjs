// Measures the XRF report reader (raseed/ui/shared/xrf.js) as the counter app runs it, on real photos of an XRF
// machine's report: headless Chrome, the app's own 8-bit reader, each photo drawn at most 1600 px on its long side.
// XRF_HARDER=rotate:3,scale:0.6,blur:1.5,jpeg:0.5 (any of them, in order) first makes each photo look taken less
// carefully: turned by degrees, shrunk, blurred by pixels, saved again as JPEG at that quality. The reader is unchanged.
//   node model/xrf_bench.mjs [base URL] [folder] [output]   (defaults: http://127.0.0.1:8791, field/xrf and
//   results/xrf_real.json; Node 22 or later; on Windows set CHROME to chrome.exe)
// The folder holds the photos and labels.json: each report's figures, typed by hand from the photo and checked by the
// report's own two rules (the parts add to 99.99, karat = purity x 24 / 100), and optionally "about": what the photos
// are. Writes the output with, per photo, only whether the purity and the table were read right, declined or wrong,
// and whether a hidden metal on the report was warned about, and the totals: never the figures or the photos, which
// are the jeweller's (field/ is not in git).
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASE = (process.argv[2] || "http://127.0.0.1:8791").replace(/\/$/, "");
const DIR = path.resolve(ROOT, process.argv[3] || "field/xrf");
const OUT = path.resolve(ROOT, process.argv[4] || "results/xrf_real.json");
const HIDDEN = ["Iridium", "Ruthenium", "Osmium", "Rhenium"];   // as in shared/xrf.js: the app warns about these
const HARDER = process.env.XRF_HARDER || "";
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PORT = 9334, sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const profile = mkdtempSync(path.join(tmpdir(), "raseed-xrf-"));
const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
  "--no-first-run", "--no-default-browser-check", "about:blank"], { stdio: "ignore" });
const quit = () => { chrome.kill(); setTimeout(() => rmSync(profile, { recursive: true, force: true }), 500); };
let ws, seq = 0;
const waiting = new Map();
async function connect() {
  for (let i = 0; i < 100; i++) {
    const page = (await fetch(`http://127.0.0.1:${PORT}/json/list`).then((r) => r.json()).catch(() => [])).find((t) => t.type === "page");
    if (page) {
      ws = new WebSocket(page.webSocketDebuggerUrl);
      await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
      ws.onmessage = (m) => {
        const d = JSON.parse(m.data), w = waiting.get(d.id);
        if (w) { waiting.delete(d.id); d.error ? w[1](new Error(d.error.message)) : w[0](d.result); }
      };
      return;
    }
    await sleep(200);
  }
  throw new Error("Chrome didn't start: set CHROME to its path");
}
const send = (method, params = {}) => new Promise((ok, no) => { waiting.set(++seq, [ok, no]); ws.send(JSON.stringify({ id: seq, method, params })); });
async function js(expression) {
  const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}

const READ = (b64, debug) => `(async () => {
  const K = await import("/shared/core.js"), X = await import("/shared/xrf.js");
  const img = new Image(); img.src = "data:image/jpeg;base64,${b64}"; await img.decode();
  const s = Math.min(1, 1600 / Math.max(img.width, img.height));
  let c = document.createElement("canvas");
  c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  for (const part of ${JSON.stringify(HARDER)}.split(",").filter(Boolean)) {   // XRF_HARDER: a photo taken less carefully
    const [k, v] = part.split(":"), n = Number(v), d = document.createElement("canvas"), g = d.getContext("2d");
    d.width = k === "scale" ? Math.round(c.width * n) : c.width; d.height = k === "scale" ? Math.round(c.height * n) : c.height;
    if (k === "scale") g.drawImage(c, 0, 0, d.width, d.height);
    else if (k === "rotate") { g.fillStyle = "#808080"; g.fillRect(0, 0, d.width, d.height); g.translate(d.width / 2, d.height / 2);
      g.rotate(n * Math.PI / 180); g.drawImage(c, -c.width / 2, -c.height / 2); }
    else if (k === "blur") { g.filter = "blur(" + n + "px)"; g.drawImage(c, 0, 0); }
    else if (k === "jpeg") { const b = await new Promise((ok) => c.toBlob(ok, "image/jpeg", n)); g.drawImage(await createImageBitmap(b), 0, 0); }
    else throw new Error("XRF_HARDER: unknown " + k);
    c = d;
  }
  const t0 = performance.now(), dbg = ${debug ? "{}" : "null"}, r = await X.readXrf(c, K.readCrops, dbg), ms = Math.round(performance.now() - t0);
  return { ms, dbg, px: img.width + " x " + img.height, r: r && { purity: r.purity, karat: r.karat, table: r.table && { layout: r.table.layout, ok: r.table.ok, cells: r.table.cells, implied: r.table.implied, hidden: r.table.hidden } } };
})()`;

try {
  const set = JSON.parse(readFileSync(path.join(DIR, "labels.json"), "utf8")), labels = set.reports;
  await connect();
  await send("Page.enable");
  await send("Page.navigate", { url: `${BASE}/app/` });
  for (let i = 0; i < 100 && !(await js("typeof ort !== 'undefined'").catch(() => false)); i++) await sleep(200);
  const files = readdirSync(DIR).filter((f) => /\.jpe?g$/i.test(f)).sort();
  const extra = path.join(ROOT, "field/2026-12-07_xrf_report.jpg");   // the first photo he sent, 7 Dec
  const photos = files.map((f) => [path.parse(f).name, path.join(DIR, f)]);
  if (labels["2026-12-07_xrf_report"]) photos.push(["2026-12-07_xrf_report", extra]);
  const per = [], ms = [], votesOut = [], sizes = new Set(), off = [];
  for (const [name, file] of photos) {
    const want = labels[name];
    if (!want) continue;
    const { r, ms: t, dbg, px } = await js(READ(readFileSync(file).toString("base64"), process.env.XRF_DEBUG === name || !!process.env.XRF_DIAG || !!process.env.XRF_VOTES));
    if (dbg && !process.env.XRF_DIAG) console.log(JSON.stringify(dbg, null, 1));
    ms.push(t);
    const purity = !r ? "declined" : r.purity === want.purity && r.karat === want.karat ? "right" : "wrong";
    sizes.add(px);
    if (purity === "wrong") {   // how far off, published; the figures themselves stay private
      const d = Number(r.purity) - Number(want.purity);
      off.push({ points: Math.round(d * 100) / 100, share_of_value_pct: Math.round(d / Number(want.purity) * 10000) / 100,
        karat_right: r.karat === want.karat });
    }
    if (process.env.XRF_DIAG && purity === "wrong") console.log(name, "purity read", r.purity, r.karat, "labelled", want.purity, want.karat);   // private, on screen only
    let table = "declined";
    if (r?.table?.ok) {
      const ok = Object.entries(r.table.cells).every(([k, v]) => v === (want.nonzero[k] || "0.00")) && r.table.layout === want.layout;
      table = !ok ? "wrong" : r.table.implied.length ? "right, with a cell the 99.99 total settled" : "right";
    }
    if (process.env.XRF_VOTES && dbg?.votes) votesOut.push({ want, purity: r?.purity, layout: r?.table?.layout, votes: dbg.votes });   // private: a scratch file
    if (process.env.XRF_DIAG && table !== "right" && dbg?.votes)   // private, on screen only: each doubtful cell's reads
      console.log(name, table, Object.entries(dbg.votes).map(([k, v]) => {
        const top = Object.entries(v).sort((a, b) => b[1] - a[1])[0], truth = want.nonzero[k] || "0.00";
        return top && top[1] >= 3 && top[0] === truth ? null : `${k}=${truth} ${JSON.stringify(v)} low:${(dbg.low?.[k] || []).join(",")}`;
      }).filter(Boolean).join(" | "));
    // the app shows the hidden-metal warning only from a table it read (app.js readReport: t.ok ? t.hidden : [])
    const has = HIDDEN.filter((k) => want.nonzero[k]), warned = r?.table?.ok ? r.table.hidden || [] : [];
    const hidden = has.length ? (warned.length ? "warned" : `not warned: the table ${table}`) : warned.length ? "warned, though none is there" : null;
    per.push({ photo: name, purity, table, ...(hidden ? { hidden_metal: hidden } : {}) });
    console.log(name, purity, "|", table, "|", hidden || "-", `${t} ms`);
  }
  const count = (k, v) => per.filter((p) => p[k] === v).length, sorted = [...ms].sort((a, b) => a - b);
  const settled = "A table counts as right with a cell the total settled when the crops' majority reads didn't add to 99.99 "
    + "and exactly one way of changing one cell, to one of its crops' own reads (or 0.00), did (resolveTable).";
  const hid = (v) => per.filter((p) => p.hidden_metal && p.hidden_metal.startsWith(v)).length;
  // From the labels, published only as aggregates: when the tests were made, and the tests saved under one name with
  // _1, _2 added after it (more spots on one piece, by the look of it): how far apart their purities are
  const named = Object.values(labels).filter((w) => w.test).sort((a, b) => (a.test < b.test ? -1 : 1)), groups = [];
  let cur = [];
  for (const w of named) {
    const m = /^(\d{8})_(\d{6})_(.+?)(?:_(\d+))?$/.exec(w.test), last = cur[cur.length - 1], x = m && { day: m[1], name: m[3], p: Number(w.purity) };
    if (x && m[4] && last && last.day === x.day && last.name === x.name) cur.push(x);
    else { if (cur.length > 1) groups.push(cur); cur = x ? [x] : []; }
  }
  if (cur.length > 1) groups.push(cur);
  const spread = groups.map((g) => Math.round((Math.max(...g.map((x) => x.p)) - Math.min(...g.map((x) => x.p))) * 100) / 100).sort((a, b) => a - b);
  const day = (t) => `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)}`;
  // The rules were set on built_from of these photos, which aren't named: what holds for whichever ones they are
  const fresh = (b, f = per.length - b) => ({ built_from: b, new_to_the_reader: { photos: f,
    purity_and_karat_right_at_least: Math.max(0, f - (per.length - count("purity", "right"))),
    wrong_at_most: Math.min(f, count("purity", "wrong") + count("table", "wrong")), false_warnings_at_most: Math.min(f, hid("warned,")) } });
  const out = {
    what: set.about
      ? `The counter app's XRF report reader (raseed/ui/shared/xrf.js), run in headless Chrome by model/xrf_bench.mjs, on ${set.about} `
        + `The display reader was not retrained for this report. ${settled}`
        + (HARDER ? ` Each photo was first made harder (XRF_HARDER ${HARDER}: turned by degrees, shrunk, blurred by pixels, saved again as JPEG at that quality).` : "")
      : "The counter app's XRF report reader (raseed/ui/shared/xrf.js) on photos of one jeweller's XRF machine report, "
      + "run in headless Chrome by model/xrf_bench.mjs. The display reader was not retrained for this report. The reader's "
      + "rules were set while looking at these photos, so this is not a held-out test. " + settled,
    when: new Date().toISOString().slice(0, 10),
    ...(HARDER ? { harder: HARDER } : {}),
    photos: per.length,
    ...(named.length ? { tests: { different: new Set(named.map((w) => w.test)).size, from: day(named[0].test), to: day(named[named.length - 1].test) } } : {}),
    photo_px: [...sizes],
    purity_and_karat: { right: count("purity", "right"), declined: count("purity", "declined"), wrong: count("purity", "wrong") },
    table: { right: count("table", "right"), right_with_a_cell_the_total_settled: count("table", "right, with a cell the 99.99 total settled"),
      declined: count("table", "declined"), wrong: count("table", "wrong") },
    hidden_metal: { photos_with_one: per.filter((p) => p.hidden_metal && !p.hidden_metal.startsWith("warned,")).length,
      warned: hid("warned") - hid("warned,"), not_warned: hid("not warned"), warned_with_none_there: hid("warned,"),
      seen: HIDDEN.filter((k) => per.some((p) => labels[p.photo].nonzero[k])) },
    ...(off.length ? { purity_off_by: off } : {}),
    ...(groups.length ? { same_name_groups: { groups: groups.length, photos: groups.flat().length,
      purity_spread_points: { least: spread[0], most: spread[spread.length - 1] } } } : {}),
    ...(set.built_from ? fresh(set.built_from) : {}),
    ms_median: sorted[Math.floor(sorted.length / 2)],
    per_photo: per,
  };
  if (process.env.XRF_VOTES) writeFileSync(process.env.XRF_VOTES, JSON.stringify(votesOut));   // never inside the repository
  writeFileSync(OUT, JSON.stringify(out, null, 1) + "\n");
  console.log(JSON.stringify({ purity_and_karat: out.purity_and_karat, table: out.table, hidden_metal: out.hidden_metal, new_to_the_reader: out.new_to_the_reader, ms_median: out.ms_median }));
} finally {
  quit();
}
