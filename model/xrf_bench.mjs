// Measures the XRF report reader (raseed/ui/shared/xrf.js) as the counter app runs it, on real photos of an XRF
// machine's report: headless Chrome, the app's own 8-bit reader, each photo drawn at most 1600 px on its long side.
//   node model/xrf_bench.mjs [base URL] [folder]   (defaults: http://127.0.0.1:8791 and field/xrf; Node 22 or later)
// The folder holds the photos and labels.json: each report's figures, typed by hand from the photo and checked by the
// report's own two rules (the parts add to 99.99, karat = purity x 24 / 100). Writes results/xrf_real.json with, per
// photo, only whether the purity and the table were read right, declined or wrong, and the totals: never the figures
// or the photos, which are the jeweller's (field/ is not in git).
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASE = (process.argv[2] || "http://127.0.0.1:8791").replace(/\/$/, "");
const DIR = path.resolve(ROOT, process.argv[3] || "field/xrf");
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
  const s = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement("canvas");
  c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  const t0 = performance.now(), dbg = ${debug ? "{}" : "null"}, r = await X.readXrf(c, K.readCrops, dbg), ms = Math.round(performance.now() - t0);
  return { ms, dbg, r: r && { purity: r.purity, karat: r.karat, table: r.table && { layout: r.table.layout, ok: r.table.ok, cells: r.table.cells, implied: r.table.implied } } };
})()`;

try {
  const labels = JSON.parse(readFileSync(path.join(DIR, "labels.json"), "utf8")).reports;
  await connect();
  await send("Page.enable");
  await send("Page.navigate", { url: `${BASE}/app/` });
  for (let i = 0; i < 100 && !(await js("typeof ort !== 'undefined'").catch(() => false)); i++) await sleep(200);
  const files = readdirSync(DIR).filter((f) => /\.jpe?g$/i.test(f)).sort();
  const extra = path.join(ROOT, "field/2026-12-07_xrf_report.jpg");   // the first photo he sent, 7 Dec
  const photos = files.map((f) => [path.parse(f).name, path.join(DIR, f)]);
  if (labels["2026-12-07_xrf_report"]) photos.push(["2026-12-07_xrf_report", extra]);
  const per = [], ms = [], votesOut = [];
  for (const [name, file] of photos) {
    const want = labels[name];
    if (!want) continue;
    const { r, ms: t, dbg } = await js(READ(readFileSync(file).toString("base64"), process.env.XRF_DEBUG === name || !!process.env.XRF_DIAG || !!process.env.XRF_VOTES));
    if (dbg && !process.env.XRF_DIAG) console.log(JSON.stringify(dbg, null, 1));
    ms.push(t);
    const purity = !r ? "declined" : r.purity === want.purity && r.karat === want.karat ? "right" : "wrong";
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
    per.push({ photo: name, purity, table });
    console.log(name, purity, "|", table, `${t} ms`);
  }
  const count = (k, v) => per.filter((p) => p[k] === v).length, sorted = [...ms].sort((a, b) => a - b);
  const out = {
    what: "The counter app's XRF report reader (raseed/ui/shared/xrf.js) on photos of one jeweller's XRF machine report, "
      + "run in headless Chrome by model/xrf_bench.mjs. The display reader was not retrained for this report. The reader's "
      + "rules were set while looking at these photos, so this is not a held-out test. A table counts as right with a cell the "
    + "total settled when the crops' majority reads didn't add to 99.99 and exactly one way of changing one cell, to one of "
    + "its crops' own reads (or 0.00), did (resolveTable).",
    when: new Date().toISOString().slice(0, 10),
    photos: per.length,
    purity_and_karat: { right: count("purity", "right"), declined: count("purity", "declined"), wrong: count("purity", "wrong") },
    table: { right: count("table", "right"), right_with_a_cell_the_total_settled: count("table", "right, with a cell the 99.99 total settled"),
      declined: count("table", "declined"), wrong: count("table", "wrong") },
    ms_median: sorted[Math.floor(sorted.length / 2)],
    per_photo: per,
  };
  if (process.env.XRF_VOTES) writeFileSync(process.env.XRF_VOTES, JSON.stringify(votesOut));   // never inside the repository
  writeFileSync(path.join(ROOT, "results/xrf_real.json"), JSON.stringify(out, null, 1) + "\n");
  console.log(JSON.stringify({ purity_and_karat: out.purity_and_karat, table: out.table, ms_median: out.ms_median }));
} finally {
  quit();
}
