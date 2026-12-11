// Retakes the README's four screens (docs/screens) from a LOCAL server only, with headless Chrome over its DevTools
// protocol (as deck/round2/shots.mjs does). The counter shot enrols a phone and makes one exchange on that local
// server; taken together with the receipt shot it also signs that exchange in person, and the receipt shot shows it,
// at the day's IBJA rate (the demo shop's seeded receipts carry a sample rate). Today looks best on a server whose clock is in the evening, with a day of
// exchanges behind it.   node tools/readme_shots.mjs http://127.0.0.1:8780 docs/screens [counter] [today] [receipt] [check]
// The landing page's link preview (the picture a chat app shows for the demo's link) only when asked for by name:
//   node tools/readme_shots.mjs http://127.0.0.1:8780 raseed/ui/landing og      writes og.jpg, 1200 x 630
// CHROME=path/to/chrome if it isn't at the Windows default.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const BASE = process.argv[2].replace(/\/$/, ""), OUT = process.argv[3];
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(BASE)) throw new Error("local servers only");
const ONLY = process.argv.slice(4), want = (s) => !ONLY.length || ONLY.includes(s);
const CHROME = process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT = 9334, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const profile = mkdtempSync(path.join(tmpdir(), "raseed-readme-"));
const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
  "--hide-scrollbars", "--no-first-run", "--no-default-browser-check", "about:blank"], { stdio: "ignore" });
const quit = () => { chrome.kill(); setTimeout(() => rmSync(profile, { recursive: true, force: true }), 800); };
let ws, seq = 0; const waiting = new Map();
async function connect() {
  for (let i = 0; i < 100; i++) {
    const list = await fetch(`http://127.0.0.1:${PORT}/json/list`).then((r) => r.json()).catch(() => []);
    const page = list.find((t) => t.type === "page");
    if (page) {
      ws = new WebSocket(page.webSocketDebuggerUrl);
      await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
      ws.onmessage = (m) => { const d = JSON.parse(m.data), w = waiting.get(d.id); if (w) { waiting.delete(d.id); d.error ? w[1](new Error(d.error.message)) : w[0](d.result); } };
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
async function until(expression, what, ms = 60000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(250)) if (await js(expression).catch(() => false)) return;
  throw new Error(`timed out waiting for ${what}`);
}
async function open(url, width, height, scale, mobile = false) {
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scale, mobile });
  await send("Page.navigate", { url });
  await until("document.readyState === 'complete'", url);
}
async function save(file, clip) {   // a .jpg at quality 90: chat apps skip a preview picture much over 300 KB
  const jpg = file.endsWith(".jpg");
  const { data } = await send("Page.captureScreenshot", { format: jpg ? "jpeg" : "png", ...(jpg && { quality: 90 }),
    ...(clip && { clip: { ...clip, scale: 1 } }) });
  writeFileSync(path.join(OUT, file), Buffer.from(data, "base64"));
  console.log("wrote", file);
}
const click = (sel) => js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) throw new Error("no ${sel}"); e.click(); return true; })()`);

try {
  await connect(); await send("Page.enable");
  if (want("counter")) {   // the bill on a phone, 375 x 812 at 2x: enrol Counter 1, read the scale and meter off the simulated displays
    await open(`${BASE}/app/`, 375, 812, 2, true);
    await until("document.querySelector('#enrol') || document.querySelector('#new')", "the counter app");
    if (await js("!!document.querySelector('#enrol')")) { await click("#enrol"); await until("document.querySelector('#new')", "enrolment"); }
    await click("#new"); await until("document.querySelector('#readW')", "a new exchange");
    for (const [btn, what] of [["#readW", "the scale"], ["#readP", "the meter"]]) {
      await click(btn); await until("document.querySelector('#cam.show')", "the camera");
      await click("#camSim");
      await until(`!document.querySelector('#cam.show') && /Read again/.test(document.querySelector(${JSON.stringify(btn)})?.textContent || "")`, `a reading of ${what}`);
      await sleep(400);
    }
    await click("#next"); await until("document.querySelector('.bill') && /Family receives/.test(document.body.textContent) && document.fonts.status === 'loaded'", "the bill");
    await until("!document.querySelector('#toast.show')", "the toast to go", 10000);
    await js("window.scrollTo(0, 0)"); await sleep(900);
    console.log(await js("[...document.querySelectorAll('.bill tr')].map((t) => t.textContent.replace(/\\s+/g, ' ').trim()).join(' | ')"));
    await save("counter.png");
    if (want("receipt")) {   // sign it, so the receipt shot shows the day's IBJA rate (the seeded history's is a sample rate)
      await click("#speak"); await sleep(600);
      await js("(document.querySelector('#stop')?.click(), speechSynthesis.cancel(), true)");
      await click("#next"); await until("document.querySelector('#inPerson') && !document.querySelector('#inPerson').disabled", "the confirm step");
      await click("#inPerson"); await until("!document.querySelector('#inPerson') && /code/i.test(document.querySelector('main')?.textContent || document.body.textContent)", "the signed receipt");
      await until("fetch('/api/dashboard').then((r) => r.json()).then((d) => d.receipts.some((r) => /IBJA/.test(r.payload?.rate?.src || '') && r.status === 'confirmed'))", "the receipt to reach the server", 30000);
    }
  }
  if (want("today") || want("receipt")) {
    await open(`${BASE}/dashboard/`, 1280, 940, 1.25);
    await js("localStorage.setItem('raseed-guide', 'off'), true");
  }
  if (want("today")) {   // the owner's Today scene, as a visitor sees it after dismissing the guide
    await open(`${BASE}/dashboard/?r=1#/today`, 1280, 940, 1.25);
    await until("document.querySelector('.dayline') && document.querySelector('.lrow') && document.fonts.status === 'loaded'", "the Today page");
    await sleep(900);
    await save("today.png");
  }
  if (want("receipt")) {   // one receipt in the owner's view: a necklace by Counter 1, confirmed by OTP, unflagged
    const id = await js(`fetch('/api/dashboard').then((r) => r.json()).then((d) => d.receipts.find((r) => /IBJA/.test(r.payload?.rate?.src || '') && !r.flags.length && r.status === 'confirmed')?.id)`);
    if (!id) throw new Error("no confirmed, unflagged receipt at the day's IBJA rate");
    await open(`${BASE}/dashboard/?r=2#/receipts/${encodeURIComponent(id)}`, 1280, 940, 1.25);
    await until("document.querySelector('.bill') && document.fonts.status === 'loaded'", "the receipt");
    await sleep(1200);
    // scrolled so the bill's last line (what the family receives) sits above the floating action bar
    await js("(() => { const t = [...document.querySelectorAll('.bill dt, .bill tr, .bill > *')].pop().getBoundingClientRect(); window.scrollTo(0, Math.max(0, t.bottom - (innerHeight - 24))); return true; })()");
    await sleep(700);
    await save("receipt.png");
  }
  if (want("check")) {   // the jury test after one pen stroke on the payout, at 2x (as deck/round2/shots.mjs takes it)
    await open(`${BASE}/verify/#test`, 1280, 2400, 2);
    await until("/^No pen strokes/.test(document.querySelector('#penNote').textContent) && document.fonts.status === 'loaded'", "the jury test's printout");
    const paper = await js("(() => { const r = document.querySelector('#paper').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()");
    const at = (mx, my) => ({ x: paper.x + mx * paper.w / 1400, y: paper.y + my * paper.h / 560 });
    const tap = at(40 + 1.65 * 380 + 39.125 + 14.8, 130 + 0.795 * 380 + 28.5);
    for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, ...tap, button: "left", clickCount: 1 });
    const note = await js("document.querySelector('#penNote').textContent");
    if (!/PAYOUT Rs digit 2/.test(note)) throw new Error(`the tap missed the payout's second digit: ${note}`);
    await click("#scanPaper");
    await until("document.querySelector('#verdict.show h2') && document.querySelector('#verdict table')", "the verdict");
    const verdict = await js("document.querySelector('#verdict h2').textContent");
    if (!/^Altered/.test(verdict)) throw new Error(`expected Altered, the checker said: ${verdict}`);
    await sleep(800);
    const clip = await js(`(() => {
      const a = document.querySelector('.seg.modes').getBoundingClientRect(), c = document.querySelector('#t-test .panel').getBoundingClientRect();
      const v = document.querySelector('#verdict').getBoundingClientRect();
      return { x: c.left - 24, y: a.top - 24, width: c.width + 48, height: v.bottom + 24 - (a.top - 24) };
    })()`);
    await save("check.png", clip);
  }
  if (ONLY.includes("og")) {   // the landing page's opening, without its top bar, laid out 1280 wide and saved 1200 x 630
    await open(`${BASE}/`, 1280, 672, 1200 / 1280);
    await until("document.fonts.status === 'loaded' && document.querySelector('.hero h1')", "the landing page");
    await js(`(() => { const s = document.createElement('style'); s.textContent = 'nav.top { display: none } .hero { min-height: 100vh; box-sizing: border-box; display: grid; align-content: center; padding: 0 }'; document.head.append(s); return true; })()`);
    await sleep(900);
    await save("og.jpg");
  }
} finally { ws?.close(); quit(); }
