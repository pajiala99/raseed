// Retakes two of the deck's screens from the live demo with headless Chrome, over its DevTools protocol:
//   melt.png   the owner's melt page (slide 5, since 7 Dec; it was the Today page, today.png), in the window the
//              round-2 deck was first made with: 1280 x 940 at 1.25x
//   check.png  the jury test after one pen stroke on the payout, and the checker's verdict (slide 3), at 2x
// Both pages only read the demo: nothing is signed, sent or stored. counter.png needs an exchange made on the
// counter app, so it is taken by hand from a local run (deck/README.md). Run:
//   node deck/round2/shots.mjs [base URL] [melt] [check]   (default: the live demo, both; Node 22 or later)
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const BASE = (process.argv[2] || "https://raseed-dfym.onrender.com").replace(/\/$/, "");
const ONLY = process.argv.slice(3), want = (shot) => !ONLY.length || ONLY.includes(shot);
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "assets");
const PORT = 9333;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const profile = mkdtempSync(path.join(tmpdir(), "raseed-shots-"));
const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
  "--hide-scrollbars", "--no-first-run", "--no-default-browser-check", "about:blank"], { stdio: "ignore" });
const quit = () => { chrome.kill(); setTimeout(() => rmSync(profile, { recursive: true, force: true }), 500); };

let ws, seq = 0;
const waiting = new Map();
async function connect() {
  for (let i = 0; i < 100; i++) {
    const list = await fetch(`http://127.0.0.1:${PORT}/json/list`).then((r) => r.json()).catch(() => []);
    const page = list.find((t) => t.type === "page");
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
async function until(expression, what, ms = 120000) {   // a free Render server can take a minute to wake
  for (const end = Date.now() + ms; Date.now() < end; await sleep(300)) if (await js(expression).catch(() => false)) return;
  throw new Error(`timed out waiting for ${what}`);
}
async function open(url, width, height, scale) {
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scale, mobile: false });
  await send("Page.navigate", { url });
  await until("document.readyState === 'complete'", url);
}
async function save(file, clip) {
  const { data } = await send("Page.captureScreenshot", { format: "png", ...(clip && { clip: { ...clip, scale: 1 } }) });
  writeFileSync(path.join(OUT, file), Buffer.from(data, "base64"));
  console.log("wrote", file, clip ? `(${Math.round(clip.width)} x ${Math.round(clip.height)} CSS px)` : "");
}

try {
  await connect();
  await send("Page.enable");

  // slide 5: the owner's melt page, as a visitor first sees it
  if (want("melt")) {
    await open(`${BASE}/dashboard/#/melt`, 1280, 940, 1.25);
    await until("document.querySelector('.mchart .mline') && document.fonts.status === 'loaded'", "the owner's melt page");
    await sleep(800);
    await save("melt.png");
  }

  if (want("check")) {
    // slide 3: the jury test. One tap on the payout's second digit adds a stroke (a 0 becomes an 8); if a stroke can't
    // change that digit (an 8 is already full, 12 Dec), the next digit is tried.
    // The window is tall enough that nothing scrolls, so page and window coordinates agree.
    await open(`${BASE}/verify/#test`, 1280, 2400, 2);
    await until("/^No pen strokes/.test(document.querySelector('#penNote').textContent) && document.fonts.status === 'loaded'", "the jury test's printout");
    const paper = await js("(() => { const r = document.querySelector('#paper').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()");
    // drawVerifyBlock(ctx, qr, figures, 380, 40, 130) in shared/core.js: digits start at x 40 + 1.65 * 380, are 57 px
    // high and 39.125 px apart; the payout line starts at y 130 + 0.795 * 380. In the canvas's own pixels (1400 x 560).
    const at = (mx, my) => ({ x: paper.x + mx * paper.w / 1400, y: paper.y + my * paper.h / 560 });
    let note = "";
    for (let k = 1; k <= 5 && !/PAYOUT Rs digit \d/.test(note); k++) {
      const tap = at(40 + 1.65 * 380 + k * 39.125 + 14.8, 130 + 0.795 * 380 + 28.5);
      for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, ...tap, button: "left", clickCount: 1 });
      note = await js("document.querySelector('#penNote').textContent");
    }
    if (!/PAYOUT Rs digit \d/.test(note)) throw new Error(`no tap on the payout's digits added a stroke: ${note}`);
    await js("document.querySelector('#scanPaper').click()");
    await until("document.querySelector('#verdict.show h2') && document.querySelector('#verdict table')", "the verdict");
    const verdict = await js("document.querySelector('#verdict h2').textContent");
    if (!/^Altered/.test(verdict)) throw new Error(`expected Altered, the checker said: ${verdict}`);
    await sleep(500);
    // from the tabs to the verdict's first line (printed, signed), as wide as the cards: about square, for the slide
    const clip = await js(`(() => {
      const a = document.querySelector('.seg.modes').getBoundingClientRect(), c = document.querySelector('#t-test .panel').getBoundingClientRect();
      const lead = document.querySelector('#verdict h2 + p').getBoundingClientRect();
      return { x: c.left - 20, y: a.top - 20, width: c.width + 40, height: lead.bottom + 12 - (a.top - 20) };
    })()`);
    await save("check.png", clip);
  }
} finally {
  ws?.close();
  quit();
}
