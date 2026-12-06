// Raseed counter app. One exchange: capture -> AI reads -> itemise + explain -> family confirms -> signed receipt.
// Works offline once loaded: receipts are signed on this phone and queue until the server can be reached.
import * as K from "/shared/core.js";
import * as V from "/app/voice.js";

const $ = (s) => document.querySelector(s);
const view = $("#view"), bar = $("#bar");
const IST = () => { const d = new Date(Date.now() + 5.5 * 3600e3); return d.toISOString().slice(0, 19) + "+05:30"; };
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
function placeToast(el = $("#toast")) {
  const below = $("#cam").classList.contains("show") ? $("#cam .ctl") : $("#bar");   // sit above the buttons, not on them
  el.style.bottom = `${(below?.offsetHeight || 12) + 12}px`;
}
function toast(t, ms = 2600) {
  const el = $("#toast"); placeToast(el); el.textContent = t; el.classList.add("show"); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove("show"), ms); }
// A notice shown before the buttons were drawn ("The demo server had restarted", from the sync at start) stayed where
// it was and the home screen's New exchange bar then grew under it (6 Dec): it moves up with the bar now.
if (typeof ResizeObserver === "function") new ResizeObserver(() => placeToast()).observe($("#bar"));

// a small dialog in place of prompt() and confirm(), which look foreign and which some in-app browsers block.
// Resolves to the typed text (input given), true (no input), or null when cancelled.
function ask({ title, text = "", input = "", value = "", mode = "decimal", secret = false, ok = "OK", danger = false }) {
  return new Promise((done) => {
    $("#dlgT").textContent = title; $("#dlgP").textContent = text;
    $("#dlgIn").innerHTML = input ? `<label class="f" for="dlgV">${esc(input)}</label><input class="t mono" id="dlgV" inputmode="${mode}" autocomplete="off" value="${esc(value)}"${secret ? ' type="password"' : ""}>` : "";
    const okb = $("#dlgOk"); okb.textContent = ok; okb.className = "btn " + (danger ? "danger" : "primary");
    $("#dlg").classList.add("on"); const field = $("#dlgV"); (field || okb).focus(); field?.select();
    const close = (v) => { $("#dlg").classList.remove("on"); okb.onclick = $("#dlgNo").onclick = null; document.removeEventListener("keydown", key); done(v); };
    const key = (e) => { if (e.key === "Escape") close(null); else if (e.key === "Enter" && field) { e.preventDefault(); okb.click(); } };
    document.addEventListener("keydown", key);
    okb.onclick = () => close(field ? field.value.trim() : true); $("#dlgNo").onclick = () => close(null);
  });
}

const ITEMS = ["Chain", "Bangle", "Ring", "Earrings", "Necklace", "Mangalsutra", "Coin", "Other"];
const HALLMARKS = [["22K916", "22K 916"], ["18K750", "18K 750"], ["24K999", "24K 999"], ["14K585", "14K 585"], ["", "No hallmark"]];
let cfg = null, dev = null, keys = null, S = null, step = "home";

// ------------------------------------------------------------------ boot
async function boot() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/app/sw.js").catch(() => {});
    // After a deploy this page still runs the old code; when the new version takes over, reload into it at once if
    // no exchange is open, or when the counter next returns home. (No reload on a first visit: nothing to replace.)
    const hadOne = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (hadOne) newVersion = true; reloadIfIdle(); });
  }
  dev = await K.kv.get("device");
  cfg = await K.kv.get("config");
  await refresh();
  window.addEventListener("online", () => { netState(); syncNow(true); });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") syncNow(true); });
  window.addEventListener("offline", netState);
  netState();
  // start the reader's one-time download (runtime and model, about 4 MB compressed) now, even before enrolment
  K.loadReader().catch(() => toast("The reader model could not load; readings can be typed"));
  if (!dev) return go("setup");
  go("home");
  syncNow(true);
}
async function refresh() {
  // Both at once, and at most 6 s each: on a connection that is up but barely working the app goes on with what this
  // phone already has (it works offline) instead of waiting on a blank screen.
  const get = (url, opts = {}) => fetch(url, { ...opts, signal: AbortSignal.timeout?.(6000) });
  const [r, k] = await Promise.allSettled([get("/api/config", { cache: "no-store" }), get("/api/keys")]);
  try { if (r.value?.ok) { cfg = await r.value.json(); await K.kv.set("config", cfg); await K.kv.set("rate", cfg.rate); } } catch { /* keep the saved config */ }
  try {
    if (!k.value?.ok) throw new Error("keys");
    keys = await k.value.json(); await K.kv.set("keys", keys);
    if (dev && !keys.keys.some((x) => x.kid === dev.kid)) {   // the server forgot this phone (demo server restarted)
      await reEnrol(); toast("The demo server had restarted: this phone re-enrolled and is re-sending its receipts", 3500);
    }
  } catch { keys = await K.kv.get("keys"); }
  if (cfg) $("#shopName").textContent = `${cfg.shop.name}, ${cfg.shop.town}`;
  rateLine();
}
async function rateLine() {
  const r = await K.kv.get("rate");
  if (!r) { $("#rateText").textContent = "rate: not yet fetched"; return; }
  const ageH = (Date.now() - Date.parse(r.at)) / 3600e3;
  $("#rateText").textContent = `24K Rs ${K.rateText(r.g24_paise)}/g · ${r.live ? "IBJA" : "sample"}${ageH > (cfg?.shop.policy.rate_stale_hours ?? 6) ? " · stale" : ""}`;
}
function netState() {
  const on = navigator.onLine; $("#net").className = "dot " + (on ? "on" : "off");
  $("#netText").textContent = on ? "online" : "offline: receipts will queue";
  queueLine();
}
async function queueLine() {
  const all = (await K.local.all()) || [];
  const q = all.filter((r) => !r.synced && !r.refused).length, refused = all.filter((r) => r.refused).length;
  $("#queueText").textContent = q ? `${q} to sync` : refused ? `${refused} refused` : (all.length ? "all synced" : "");
}

let newVersion = false;
function reloadIfIdle() { if (newVersion && (step === "home" || step === "setup")) { newVersion = false; location.reload(); } }
function go(s) { step = s; render(); window.scrollTo(0, 0); reloadIfIdle(); }
function render() { ({ setup, home, capture, itemise, confirm, receipt }[step])(); }
const stepsBar = (n) => `<div class="steps">${[1, 2, 3, 4].map((i) => `<i class="${i <= n ? "on" : ""}"></i>`).join("")}</div>`;

// ------------------------------------------------------------------ setup: enrol this phone's key
function setup() {
  const staff = cfg?.staff || ["Counter 1", "Counter 2", "Counter 3"];
  view.innerHTML = `
    <div class="sec"><h1 style="font-size:26px">Set up this counter phone</h1>
    <p class="muted">Raseed makes a signing key on this phone. It can sign receipts but can never be copied out. The server
    keeps only the public half, so anyone can check a receipt later.</p></div>
    <div class="card sec"><label class="f" id="staffLbl">Who uses this phone</label>
      <div class="chips" id="staff" role="group" aria-labelledby="staffLbl">${staff.map((s, i) => `<button class="chip ${i === 0 ? "on" : ""}">${esc(s)}</button>`).join("")}</div>
      <label class="f">Shop</label><div>${esc(cfg ? `${cfg.shop.name}, ${cfg.shop.town}` : "Demo Jewellers (connect once to enrol)")}</div>
      <p class="note" style="margin-top:12px">Prototype: this browser build keeps the key in the browser's own key store
      (WebCrypto, non-extractable); an Android build would keep it in Android Keystore. Every reading in this demo is simulated.</p>
    </div>`;
  chips("#staff");
  bar.innerHTML = `<button class="btn primary big" id="enrol">Make key and enrol</button>`;
  // off while it enrols: a second tap made a second key, and the owner's view listed two phones for one (4 Dec)
  $("#enrol").onclick = async (e) => {
    const btn = e.currentTarget, label = btn.textContent;
    if (btn.disabled) return;
    btn.disabled = true; btn.textContent = "Enrolling...";
    try {
      const staffName = $("#staff .on").textContent;
      const pair = await K.newKeyPair();
      const jwk = await K.publicJwk(pair);
      const r = await fetch("/api/devices", { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ shop: cfg?.shop.id, label: `Counter phone (${staffName})`, staff: staffName, jwk }) });
      // the server's own reason, not 'Enrolment needs a connection once: {"detail":"too many requests: ..."}' (4 Dec)
      if (!r.ok) { const why = (await r.json().catch(() => ({}))).detail; return toast(`Couldn't enrol: ${typeof why === "string" ? why : "the server said " + r.status}`, 4500); }
      const d = await r.json();
      dev = { kid: d.kid, shop: d.shop, staff: staffName, label: d.label, pair, seq: 0, prev: K.ZERO, enrolled_at: d.enrolled_at };
      await K.kv.set("device", dev);
      toast(`Enrolled: key ${d.kid}`); await refresh(); go("home");
    } catch { toast("Enrolment needs a connection once: try again when this phone is online", 4000); }
    finally { btn.disabled = false; btn.textContent = label; }
  };
}
function chips(sel, onPick) {   // one choice per group; aria-pressed tells a screen reader which one
  const all = document.querySelectorAll(`${sel} .chip`);
  all.forEach((b) => b.setAttribute("aria-pressed", b.classList.contains("on")));
  all.forEach((b) => b.onclick = () => {
    all.forEach((x) => { x.classList.remove("on"); x.setAttribute("aria-pressed", "false"); });
    b.classList.add("on"); b.setAttribute("aria-pressed", "true"); onPick && onPick(b);
  });
}

// ------------------------------------------------------------------ home
// When the owner revoked this phone's key (a lost or replaced phone); the server lists every key with its revoked_at.
const revokedAt = () => (dev && keys?.keys?.find((x) => x.kid === dev.kid)?.revoked_at) || null;
async function home() {
  const all = ((await K.local.all()) || []).sort((a, b) => b.payload.ts.localeCompare(a.payload.ts));
  const rev = revokedAt();
  view.innerHTML = `
    <div class="sec"><h1 style="font-size:26px">Namaste, ${esc(dev.staff)}</h1>
    <p class="muted small">Phone key <span class="mono">${dev.kid}</span> · receipts signed here: ${dev.seq}</p></div>
    ${rev ? `<div class="card sec" role="alert" style="border-color:var(--bad);background:var(--bad-tint)"><h2 style="color:var(--bad)">This phone can't sign receipts</h2>
      <p>The owner revoked its key on ${K.when(rev)}, as for a lost or replaced phone. Receipts it signed before then still
      check out; the server refuses any signed after. To use this phone again, set it up with a new key.</p></div>` : ""}
    <div class="card sec">
      <h2>Receipts on this phone <button class="btn small" id="sync">Sync now</button></h2>
      ${all.length ? all.slice(0, 30).map((r) => `<div class="rec" data-id="${r.payload.id}" role="button" tabindex="0">
        <div><div><b>${esc(r.payload.item.desc)}</b> · <span class="mono">${K.grams(r.payload.w.net_mg)} g</span></div>
        <div class="small faint mono">${r.payload.id.slice(-6)} · ${r.payload.ts.slice(11, 16)} · ${r.code}</div></div>
        <div style="text-align:right"><div class="mono">Rs ${K.rupees(r.payload.payout_paise)}</div>
        ${r.payload.status === "disputed" ? `<span class="pill bad">re-test</span>` : r.synced ? `<span class="pill ok">synced</span>` : r.refused ? `<span class="pill bad">refused</span>` : `<span class="pill gold">queued</span>`}</div></div>`).join("")
        : `<p class="muted">No receipts yet. Start the first exchange below.</p>`}
    </div>
    <div class="note">Try the jury test after making a receipt: print it, change any digit with a pen, and scan it in the
      <a href="/verify/">verifier</a>.</div>`;
  view.querySelectorAll(".rec").forEach((el) => {
    el.onclick = () => { const r = all.find((x) => x.payload.id === el.dataset.id); S = { done: r }; go("receipt"); };
    el.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); el.onclick(); } };
  });
  $("#sync").onclick = () => syncNow(false);
  if (rev) {   // no new exchange: the family would confirm a receipt the server then refuses
    bar.innerHTML = `<button class="btn primary big" id="rekey">Set up with a new key</button>`;
    $("#rekey").onclick = async () => {
      if (!(await ask({ title: "Set up with a new key?", text: "This phone makes a new signing key and enrols it. The receipts already on it stay here.", ok: "Set up again" }))) return;
      dev = null; await K.kv.set("device", null); go("setup");
    };
    return;
  }
  bar.innerHTML = `<button class="btn primary big" id="new">New exchange</button>`;
  $("#new").onclick = () => { S = fresh(); go("capture"); };
}
function fresh() {
  return { desc: "Chain", huid: "", hallmark: "22K916", w: null, stones: "0.00", p: null, photos: {}, cut_bp: cfg?.shop.policy.melting_loss_bp ?? 200,
           approved: null, lang: "hi", heard: false, phone: "", otp: null, verified: false, by: null, status: "confirmed", buy: null };
}

// ------------------------------------------------------------------ step 1: capture, AI reads
function capture() {
  const r = (x, kind) => x ? `<div class="reading"><img src="${x.crop}" alt="display crop">
      <div><div class="val">${esc(x.text)} <span class="small faint">${kind === "w" ? "g" : "%"}</span></div>
      <div class="tags">${x.src === "ai" ? `<span class="pill info">Read by AI from photo · ${Math.round(x.conf * 100)}%</span>` : `<span class="pill gold">Manual entry</span>`}
      <span class="pill sim">SIMULATED</span></div></div></div>` : "";
  view.innerHTML = `${stepsBar(1)}
    <div class="card sec"><h2>The piece</h2>
      <div class="chips" id="items" role="group" aria-label="The piece">${ITEMS.map((i) => `<button class="chip ${S.desc === i ? "on" : ""}">${i}</button>`).join("")}</div>
      <label class="f" id="hallLbl">Hallmark on the piece</label>
      <div class="chips" id="hall" role="group" aria-labelledby="hallLbl">${HALLMARKS.map(([v, t]) => `<button class="chip ${S.hallmark === v ? "on" : ""}" data-v="${v}">${t}</button>`).join("")}</div>
      <label class="f" for="huid">HUID (6 characters, from the hallmark photo)</label>
      <div class="row"><input class="t mono" id="huid" maxlength="6" placeholder="AB12C3" value="${esc(S.huid)}" style="flex:1;text-transform:uppercase">
      <button class="btn" id="hallPhoto">${S.photos.hallmark ? "Retake" : "Photo"}</button></div>
      <div class="tags"><span class="pill gold">HUID typed: labelled manual</span>${S.photos.hallmark ? `<span class="pill ok">hallmark photo kept</span>` : ""}</div>
    </div>
    <div class="card sec"><h2>Scale display <button class="btn small" id="readW">${S.w ? "Read again" : "Photograph"}</button></h2>
      ${r(S.w, "w") || `<p class="muted small">Photograph the scale's display. The model on this phone reads the digits.</p>`}
      <label class="f" for="stones">Stones and non-gold parts (declared, grams)</label><input class="t mono" id="stones" inputmode="decimal" value="${esc(S.stones)}">
    </div>
    <div class="card sec"><h2>Purity meter <button class="btn small" id="readP">${S.p ? "Read again" : "Photograph"}</button></h2>
      ${r(S.p, "p") || `<p class="muted small">Photograph the meter's screen (XRF or karatmeter). No meter? Type the jeweller's touchstone estimate and it is labelled so.</p>`}
      <div class="row" style="margin-top:8px"><button class="btn small" id="manualW">Type weight</button><button class="btn small" id="manualP">Type purity</button></div>
    </div>`;
  chips("#items", (b) => (S.desc = b.textContent));
  chips("#hall", (b) => (S.hallmark = b.dataset.v));
  $("#huid").oninput = (e) => (S.huid = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""));
  $("#stones").oninput = (e) => (S.stones = e.target.value);
  $("#readW").onclick = () => camera("w");
  $("#readP").onclick = () => camera("p");
  $("#hallPhoto").onclick = () => camera("hallmark");
  $("#manualW").onclick = () => manual("w"); $("#manualP").onclick = () => manual("p");
  bar.innerHTML = `<button class="btn" id="back">Cancel</button><button class="btn primary" id="next">Itemise</button>`;
  $("#back").onclick = () => go("home");
  $("#next").onclick = () => {
    if (!S.w || !S.p) return toast("Read the scale and the meter first (or type them)");
    if (S.huid && !/^[A-Z0-9]{6}$/.test(S.huid)) return toast("HUID has 6 letters or digits");
    const stones = (S.stones || "").trim() || "0";
    if (!GRAMS.test(stones)) return toast("Stones: type the weight in grams, like 0.50 (0 if none)");
    const g = K.toMg(S.w.text), st = K.toMg(stones);
    if (!(g > 0) || st >= g) return toast("Check the weights: stones must be less than the gross weight");
    S.stones = stones; go("itemise");
  };
}
async function manual(kind) {
  const v = await ask(kind === "w"
    ? { title: "Type the weight", text: "The gross weight in grams, as the scale shows it. A typed reading is marked as typed on the receipt.", input: "Grams, for example 20.40", ok: "Use this weight" }
    : { title: "Type the purity", text: "The purity in %, as the meter shows it. A typed reading is marked as typed on the receipt.", input: "Percent, for example 91.40", ok: "Use this purity" });
  if (!v) return;
  const ok = kind === "w" ? /^\d{1,4}(\.\d{1,3})?$/.test(v) : /^\d{2}(\.\d{1,2})?$/.test(v) && +v >= 30 && +v < 100;
  if (!ok) return toast("That doesn't look like a " + (kind === "w" ? "weight" : "purity"));
  // a weight keeps three decimals, as a camera reading does: (+"20.405").toFixed(2) gave 20.41, and 1.005 gave 1.00
  S[kind] = { text: (+v).toFixed(kind === "w" && /\.\d{3}$/.test(v) ? 3 : 2), conf: 1, src: "manual", crop: placeholder(v) };
  render();
}
function placeholder(t) { const c = document.createElement("canvas"); c.width = 264; c.height = 80; const x = c.getContext("2d"); x.fillStyle = "#F3EEE6"; x.fillRect(0, 0, 264, 80); x.fillStyle = "#8C6A1F"; x.font = "28px IBM Plex Mono, monospace"; x.fillText("typed " + t, 14, 52); return c.toDataURL("image/jpeg", 0.7); }

// ------------------------------------------------------------------ camera: a guide frame and a live reading
let camKind = null, stream = null, live = null;
// one value however it is written: 37.8 and 37.80 are the same weight
const sameReading = (kind, a, b) => kind === "w" ? K.toMg(a) === K.toMg(b) : K.toBp(a) === K.toBp(b);
// A weight typed in grams: the declared stones, the new piece. parseFloat alone takes "1.2.3" as 1.2, "0,5" as 0, and
// "." or "-" (both on a phone's decimal keypad) as NaN, which no check caught: the bill said Rs NaN and signing failed
// without a word.
const GRAMS = /^(\d{1,4}(\.\d{1,3})?|\.\d{1,3})$/;
// A percentage typed: the melting loss, the making charge. "2,5" was taken as 2 and "1.2.3" as 1.2 without a word.
const PERCENT = /^(\d{1,2}(\.\d{1,2})?|\.\d{1,2})$/;
const validReading = (kind, t) => kind === "w" ? /^\d{1,4}\.\d{1,3}$/.test(t) && +t > 0 : /^\d{2}\.\d{1,2}$/.test(t) && +t >= 30 && +t < 100;
// An instrument always shows the same number of decimals. Once this phone's last two signed receipts agree on it
// (camera readings only), a live reading with a different count can't lock: that is a guide cutting off the last
// digit, 39.51 read as 39.5. Photograph and Gallery still take any valid reading, so a new scale is never locked out,
// and each signed receipt updates the memory.
const knownDp = (kind) => K.knownDecimals(dev?.dp?.[kind]);
const liveValid = (kind, t) => validReading(kind, t) && (knownDp(kind) === null || K.decimals(t) === knownDp(kind));
async function camera(kind) {
  camKind = kind; $("#cam").classList.add("show"); $("#simCanvas").hidden = true; $("#video").hidden = false;
  $("#cam").classList.toggle("hallmark", kind === "hallmark");   // the frame takes the shape of what is kept (guideRect)
  $("#cam").classList.remove("sim");
  $("#camHint").textContent = kind === "hallmark" ? "Fill the frame with the hallmark and HUID" : "Fit the display's digits inside the frame. It reads live and locks when steady.";
  $("#camSim").hidden = kind === "hallmark";
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1920 } }, audio: false });
    $("#video").srcObject = stream; startLive();
  } catch { $("#camHint").textContent = "No camera here: use Gallery, or Simulated for a demo display"; }
}
function closeCam() { stopLive(); $("#cam").classList.remove("show"); stream?.getTracks().forEach((t) => t.stop()); stream = null; }
$("#camCancel").onclick = closeCam;
function frameNow() {   // the current camera (or simulated) frame as a canvas
  const v = $("#video"), sim = $("#simCanvas");
  if (!sim.hidden) sim.redraw?.();
  const src = !sim.hidden ? sim : v, w = src.videoWidth || src.width, h = src.videoHeight || src.height;
  if (!w || !h) return null;
  const full = document.createElement("canvas"); full.width = w; full.height = h; full.getContext("2d").drawImage(src, 0, 0, w, h);
  return full;
}
function guideRect(full) {   // the on-screen guide (80% of the width, centred) mapped into the frame (object-fit: cover)
  const stage = $("#cam .stage").getBoundingClientRect(), W = full.width, H = full.height;
  const scale = Math.max(stage.width / W, stage.height / H), offX = (W * scale - stage.width) / 2, offY = (H * scale - stage.height) / 2;
  const gw = stage.width * 0.8, gh = gw / (camKind === "hallmark" ? 1.6 : 3.6), gx = stage.width * 0.1, gy = (stage.height - gh) / 2;
  return [(gx + offX) / scale, (gy + offY) / scale, gw / scale, gh / scale];
}
// Live reading: the model reads the guide about five times a second. Three identical, confident readings in a row,
// confirmed by a vote of nudged boxes, lock the value in, the way a person waits for a scale to settle. Capture still
// works at any time.
function startLive() {
  if (camKind === "hallmark") return;
  stopLive();
  const kind = camKind, me = live = { seen: [], busy: false, timer: 0, misses: 0, hint: "" }, el = $("#camLive");
  const gone = () => live !== me;   // this camera was closed (or reopened): stop, even mid-read, and leave the next one alone
  const tick = async () => {
    if (gone()) return;
    const full = me.busy ? null : frameNow();
    if (full) {
      me.busy = true;
      try {
        if (!K.readerReady()) { el.hidden = false; el.textContent = "Getting the reader ready (a one-time download)..."; }
        const crop = K.cropCanvas(full, guideRect(full)), [res] = await K.readCrops([crop]);
        if (gone()) return;
        const sure = validReading(kind, res.text) && res.conf >= 0.75, ok = sure && liveValid(kind, res.text), unit = kind === "w" ? "g" : "%";
        me.seen = ok ? [...me.seen, res.text].slice(-3) : [];
        let locked = false;
        el.hidden = false; el.classList.toggle("ok", ok);
        if (me.seen.length === 3 && me.seen.every((t) => t === res.text)) {
          // Before a value locks, the guide at three sizes and three heights must clearly agree with it (the gallery's
          // clear-winner rule on 9 boxes). With reader version 2, on two sets of 1,800 simulated photos of the test
          // display on a laptop screen, it takes wrong locks from 9 to 2 and from 8 to 2, as well as 27 boxes did at a
          // third of the work; knowing the instrument's decimals (liveValid) takes them to 1 and 2 (model/screen_test.py,
          // results/screen_test.json).
          el.textContent = `${res.text} ${unit} · checking`;
          const best = await K.readBest(full, K.nudgeRects(guideRect(full), full.width, full.height), (x) => liveValid(kind, x));
          if (gone()) return;
          locked = !!best && sameReading(kind, best.text, res.text);
          if (!locked) me.seen = [];
        }
        if (ok) { me.misses = 0; me.hint = ""; }
        else if (++me.misses % 3 === 0) {   // too close? a slightly larger frame reads what the guide cuts off
          const [wide] = await K.readCrops([K.cropCanvas(full, K.nudgeRects(guideRect(full), full.width, full.height)[7])]);
          if (gone()) return;
          me.hint = liveValid(kind, wide.text) && wide.conf >= 0.75 ? "Move back a little: the digits are cut off" : "";
        }
        const dp = knownDp(kind), shows = `this ${kind === "w" ? "scale" : "meter"} shows ${dp} decimal${dp === 1 ? "" : "s"}`;
        const other = !sure || ok ? ""   // read clearly, but not with this instrument's decimals: usually a cut-off digit
          : K.decimals(res.text) < dp ? `Move back a little: ${shows}` : `${res.text} ${unit}? ${shows[0].toUpperCase() + shows.slice(1)}: centre the digits`;
        el.textContent = ok ? `${res.text} ${unit} · ${Math.round(res.conf * 100)}% · ${locked ? "locked" : "hold steady"}`
          : me.hint || other || "Looking for the digits...";
        if (locked) { navigator.vibrate?.(40); closeCam(); useReading(kind, crop, res, "live"); return; }
      } catch { /* the model may still be loading; try again on the next tick */ }
      finally { me.busy = false; }
    }
    if (!gone()) me.timer = setTimeout(tick, 200);
  };
  me.timer = setTimeout(tick, 300);
}
function stopLive() { if (live) clearTimeout(live.timer); live = null; const el = $("#camLive"); if (el) { el.hidden = true; el.textContent = ""; } }
$("#camShot").onclick = async () => {
  const full = frameNow(); if (!full) return toast("Camera not ready");
  const kind = camKind, rect = guideRect(full), crop = K.cropCanvas(full, rect, 480);
  closeCam();
  if (kind === "hallmark") { S.photos.hallmark = shrink(crop, 360); toast("Hallmark photo kept as evidence"); return render(); }
  toast("Reading on this phone...");
  try {
    let [res] = await K.readCrops([crop]), used = crop;
    // A confident read is taken only if the guide at 3 sizes and 3 heights agrees, as before a live lock; otherwise
    // the 27 nudged boxes decide, or the app asks for a retake rather than guess. On 7,200 simulated photos of the test
    // display on a laptop screen, wrong readings went from 88 to 9 and retakes from 13 to 81 (model/capture_test.py).
    const sure = validReading(kind, res.text) && res.conf >= 0.6;
    const nine = sure ? await K.readBest(full, K.nudgeRects(rect, full.width, full.height), (x) => validReading(kind, x)) : null;
    if (!(nine && sameReading(kind, nine.text, res.text))) {
      const best = await K.readBest(full, K.jitterRects(rect, full.width, full.height), (x) => validReading(kind, x));
      if (best) { res = best; used = K.cropCanvas(full, best.rect, 480); }
      else res = { ...res, conf: 0 };   // no clear agreement anywhere
    }
    useReading(kind, used, res, "capture");
  } catch (e) { toast("Reader failed: " + e.message); }
};
$("#camFile").onchange = (e) => {   // a photo from the gallery has no guide frame, so look for the display in it
  const f = e.target.files[0]; if (!f) return;
  const kind = camKind, img = new Image();
  // a photo this phone's browser can't open (HEIC, a damaged file) did nothing at all: no message, the camera stayed up
  img.onerror = () => { URL.revokeObjectURL(img.src); toast("This phone can't open that photo (HEIC, say). Take it with the camera, or type the reading.", 4000); };
  img.onload = async () => {
    const s = Math.min(1, 2000 / Math.max(img.width, img.height)), full = document.createElement("canvas");
    full.width = Math.round(img.width * s); full.height = Math.round(img.height * s);
    full.getContext("2d").drawImage(img, 0, 0, full.width, full.height); URL.revokeObjectURL(img.src);
    closeCam();
    if (kind === "hallmark") { S.photos.hallmark = shrink(full, 360); toast("Hallmark photo kept as evidence"); return render(); }
    toast("Looking for the display in the photo...");
    try {
      const best = await K.readBest(full, K.searchRects(full.width, full.height), (x) => validReading(kind, x));
      if (!best) return toast("Couldn't find a clear reading in that photo. Crop it to the display, retake it, or type it.", 4000);
      useReading(kind, K.cropCanvas(full, best.rect, 480), best, "gallery");
    } catch (er) { toast("Reader failed: " + er.message); }
  };
  img.src = URL.createObjectURL(f); e.target.value = "";
};
$("#camSim").onclick = () => {   // a simulated instrument display, drawn here, read by the same model
  const c = $("#simCanvas"); c.hidden = false; $("#video").hidden = true; c.width = 1080; c.height = 1920;
  $("#cam").classList.add("sim");   // the live reading goes under the frame, off the label drawn above the display
  const kind = camKind, text = kind === "w" ? (Math.random() * 45 + 3).toFixed(2) : (91.6 + (Math.random() - 0.6) * 0.8).toFixed(2);
  const g = kind === "w" ? "#a7b296" : "#16241e", col = kind === "w" ? "#262a22" : "#6CF0A8", h = 170;
  const tw = K.drawSeg(document.createElement("canvas").getContext("2d"), text, 0, 0, h).width;
  // Redrawn for every frame the reader takes, a few pixels off each time, as a hand-held phone sees a real display.
  // Held perfectly still, a few values stayed just under the lock's 0.75 confidence (212 of 225 locked on five
  // screen sizes); moving like this, all 225 locked within 3 seconds, none wrong.
  c.redraw = (shake = 5) => {
    const x = c.getContext("2d"), bw = 864, bh = 240, bx = 108 + (Math.random() - 0.5) * 2 * shake, by = 840 + (Math.random() - 0.5) * 2 * shake;
    x.fillStyle = "#3a3633"; x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = kind === "w" ? "#B9C4A8" : "#0d1512"; x.fillRect(bx, by, bw, bh);
    K.drawSeg(x, text, bx + (bw - tw) / 2, by + (bh - h) / 2, h, { color: col, ghost: g });   // centred, as on /instrument/
    x.fillStyle = "#fff"; x.font = "34px Inter, sans-serif"; x.fillText(kind === "w" ? "SIMULATED SCALE  ·  g" : "SIMULATED METER  ·  Au %", bx, by - 24);
  };
  c.redraw(0);
  $("#camHint").textContent = "Simulated display: the reader is reading it live";
  startLive();
};
function useReading(kind, crop, res, how) {
  if (!validReading(kind, res.text) || res.conf < 0.6) {   // often a digit cut at the frame's edge, or too small to read
    toast(`Not sure ("${res.text || "nothing"}"). ${how === "gallery" ? "Try a sharp photo with the display large in it" : "Fit every digit inside the frame and retake"}, or type it.`, 4000);
    return render();
  }
  const thumb = shrink(crop, 360);
  S[kind] = { text: kind === "w" && /\.\d{3}$/.test(res.text) ? res.text : (+res.text).toFixed(2), conf: res.conf, src: "ai", crop: thumb, ms: Math.round(res.ms), dp: K.decimals(res.text) };
  S.photos[kind === "w" ? "scale" : "meter"] = thumb;
  toast(how === "live" ? `Locked ${res.text}: three matching reads` : how === "gallery" ? `Read ${res.text}: ${res.votes} of ${res.n} crops agree`
    : `Read ${res.text} in ${Math.round(res.ms)} ms`);
  render();
}
function shrink(c, maxW) { const s = Math.min(1, maxW / c.width), o = document.createElement("canvas"); o.width = Math.round(c.width * s); o.height = Math.round(c.height * s); o.getContext("2d").drawImage(c, 0, 0, o.width, o.height); return o.toDataURL("image/jpeg", 0.72); }

// ------------------------------------------------------------------ step 2: itemise and explain
async function quote() {
  const rate = await K.kv.get("rate");
  const pol = cfg?.shop.policy || { melting_loss_bp: 200, owner_approval_above_bp: 200, rate_stale_hours: 6, purity_agree_bp: 50 };
  const stale = (Date.now() - Date.parse(rate.at)) / 3600e3 > pol.rate_stale_hours;
  const base = {
    kid: dev.kid, shop: dev.shop, seq: dev.seq + 1, prev: dev.prev, ts: IST(), staff: dev.staff, desc: S.desc, huid: S.huid,
    huid_src: S.huid ? "manual" : "", hallmark: S.hallmark, hallmark_bp: K.hallmarkBp(S.hallmark), agree_bp: pol.purity_agree_bp,
    gross_mg: K.toMg(S.w.text), stones_mg: K.toMg(S.stones || "0"), meter_bp: K.toBp(S.p.text),
    w_src: S.w.src, w_conf: Math.round(S.w.conf * 100), p_src: S.p.src, p_conf: Math.round(S.p.conf * 100),
    rate_paise: rate.g24_paise, rate_src: rate.src, rate_at: rate.at, rate_stale: stale,
    cut_bp: S.cut_bp, policy_bp: pol.melting_loss_bp, approved: S.approved,
    conf_by: S.by, conf_at: IST(), phone: S.phone ? "+91******" + S.phone.slice(-2) : "", lang: S.lang, heard: S.heard, status: S.status, buy: S.buy,
  };
  return { p: K.buildPayload(base), rate, pol, stale };
}
async function itemise() {
  const { p, rate, pol, stale } = await quote();
  const cut = p.cuts[0], over = cut.bp > pol.owner_approval_above_bp;
  view.innerHTML = `${stepsBar(2)}
    <div class="card sec"><h2>Itemised value <span class="pill sim">SIMULATED READINGS</span></h2>
    <table class="bill">
      <tr><td>Gross weight<span class="sub">${p.w.src === "ai" ? "read by AI from the scale photo" : "typed by hand"}</span></td><td>${K.grams(p.w.gross_mg)} g</td></tr>
      <tr><td>Stones and non-gold<span class="sub">declared</span></td><td>- ${K.grams(p.w.stones_mg)} g</td></tr>
      <tr><td>Net gold</td><td>${K.grams(p.w.net_mg)} g</td></tr>
      <tr><td>Purity used<span class="sub">${esc(p.p.basis)}; meter ${K.pct(p.p.meter_bp)}%</span></td><td>${K.pct(p.p.used_bp)}%</td></tr>
      <tr><td>Day's rate, 24K<span class="sub">${esc(rate.src)} · ${esc(K.when(rate.at))}${stale ? " · stale: confirm with family" : ""}</span></td><td>Rs ${K.rateText(p.rate.g24_paise)}/g</td></tr>
      <tr><td>Gold value<span class="sub">net x purity x rate</span></td><td>Rs ${K.rupees(p.value_paise)}</td></tr>
      <tr><td>Melting loss ${K.pct(cut.bp)}%<span class="sub">posted policy ${K.pct(pol.melting_loss_bp)}%${over ? (S.approved ? " · approved by owner" : " · above policy: owner must approve") : ""}</span></td><td>- Rs ${K.rupees(cut.amt)}</td></tr>
      ${p.buy ? `<tr><td>New ${esc(p.buy.desc)}<span class="sub">${K.grams(p.buy.net_mg)} g at ${K.pct(p.buy.fine_bp)}% + making ${K.pct(p.buy.making_bp)}% (Rs ${K.rupees(p.buy.making_paise)})</span></td><td>Rs ${K.rupees(p.buy.total_paise)}</td></tr>` : ""}
      <tr class="total"><td>${p.buy ? (p.balance_paise > 0 ? "Family pays" : "Family receives") : "Family receives"}</td><td>Rs ${K.rupees(p.buy ? Math.abs(p.balance_paise) : p.payout_paise)}</td></tr>
    </table>
    <div class="row" style="margin-top:10px"><label class="small muted" for="cut">Melting loss %</label>
      <input class="t mono" id="cut" style="width:90px" value="${K.pct(S.cut_bp)}" inputmode="decimal"><button class="btn small" id="buyBtn">${S.buy ? "Edit new purchase" : "Also buying new jewellery"}</button></div>
    </div>
    <div class="card sec"><h2>Explain it aloud</h2>
      <div class="chips" id="lang" role="group" aria-label="Language to read aloud in">${V.ORDER.map((l) => `<button class="chip ${S.lang === l ? "on" : ""}" data-l="${l}" lang="${V.LANGS[l].tag}">${V.LANGS[l].name}</button>`).join("")}</div>
      <div class="row" style="margin-top:10px"><button class="btn gold" id="speak">Read the breakdown aloud</button>${V.canListen ? `<button class="btn" id="ask">Ask by voice</button>` : ""}<button class="btn ghost" id="stop">Stop</button></div>
      <div class="qa">${V.questions(S.lang).map((q, i) => `<button class="chip" data-q="${i}" lang="${V.LANGS[S.lang].tag}">${esc(q)}</button>`).join("")}</div>
      <div class="caption" id="caption" aria-live="polite" lang="${V.LANGS[S.lang].tag}" hidden></div>
      <p class="small faint" style="margin-top:8px">Speaks with this phone's own text-to-speech, so it works offline once the language's voice is installed. Asking by voice uses the phone's speech recogniser, which may need data; tapping a question always works.</p>
    </div>`;
  chips("#lang", (b) => { S.lang = b.dataset.l; V.stop(); render(); });
  const speak = (text, heading) => {
    const cap = $("#caption"); cap.hidden = false;
    const spoke = V.say(S.lang, text);
    cap.innerHTML = `${heading ? `<b>${esc(heading)}</b>` : ""}<p>${esc(text)}</p>${spoke === "ok" ? "" : `<p class="small faint" lang="en">${spoke === "fallback" ? `No ${esc(V.LANGS[S.lang].name)} voice on this phone, so the Hindi voice is reading it.` : `No ${esc(V.LANGS[S.lang].name)} voice is installed on this phone, so the text is shown instead.`} Add the language in the phone's text-to-speech settings.</p>`}`;
  };
  $("#speak").onclick = () => { speak(V.explain(S.lang, p, rate, pol)); S.heard = true; };
  $("#stop").onclick = () => V.stop();
  view.querySelectorAll("[data-q]").forEach((b) => b.onclick = () => speak(V.answer(S.lang, +b.dataset.q, p, rate, pol), V.questions(S.lang)[+b.dataset.q]));
  if ($("#ask")) $("#ask").onclick = () => {
    const btn = $("#ask"); btn.textContent = "Listening..."; btn.disabled = true; V.stop();
    const reset = () => { btn.textContent = "Ask by voice"; btn.disabled = false; };
    V.listen(S.lang, {
      onheard: (heard, i) => { reset(); if (i < 0) return toast(`Heard "${heard}". Ask about the cut, the rate, purity or a re-test.`, 4000); speak(V.answer(S.lang, i, p, rate, pol), `"${heard}"  ·  ${V.questions(S.lang)[i]}`); },
      onfail: (msg) => { reset(); toast(msg, 3500); },
    });
  };
  $("#cut").onchange = async (e) => {
    const typed = e.target.value.trim(), bp = PERCENT.test(typed) ? K.toBp(typed) : NaN;
    if (!(bp >= 0 && bp <= 1000)) { toast("Enter a percentage between 0 and 10"); return render(); }   // the field shows the cut in use again
    if (bp > pol.owner_approval_above_bp) {
      const pin = await ask({ title: "Owner approval", text: `${K.pct(bp)}% is above the posted ${K.pct(pol.owner_approval_above_bp)}%. The owner types the PIN to approve it (demo PIN ${cfg?.demo_pin || "2468"}).`, input: "Owner PIN", mode: "numeric", secret: true, ok: "Approve" });
      if (pin !== (cfg?.demo_pin || "2468")) { toast("Not approved; keeping the posted rate"); return render(); }
      S.approved = "owner PIN";
    } else S.approved = null;
    S.cut_bp = bp; render();
  };
  $("#buyBtn").onclick = async () => {
    const w = (await ask({ title: "The new piece", text: "Net gold weight of the piece the family is buying.", input: "Grams", value: S.buy ? K.grams(S.buy.net_mg) : "10.00", ok: "Next" }))?.trim(); if (!w) return;
    if (!GRAMS.test(w) || !(K.toMg(w) > 0)) return toast("The new piece's weight: grams, like 10.00");   // asked before the making charge is typed
    const m = (await ask({ title: "Making charge", text: "The making charge on the new piece, in %.", input: "Percent", value: S.buy ? K.pct(S.buy.making_bp) : "12.00", ok: "Add the new piece" }))?.trim(); if (!m) return;
    if (!PERCENT.test(m)) return toast("The making charge: a percentage under 100, like 12.00");
    S.buy = { desc: "jewellery", net_mg: K.toMg(w), fine_bp: 9160, making_bp: K.toBp(m) }; render();
  };
  bar.innerHTML = `<button class="btn" id="back">Back</button><button class="btn primary" id="next">Family confirms</button>`;
  $("#back").onclick = () => go("capture"); $("#next").onclick = () => go("confirm");
}
// ------------------------------------------------------------------ step 3: the family confirms
async function confirm() {
  const { p } = await quote();
  view.innerHTML = `${stepsBar(3)}
    <div class="card sec"><h2>${K.settlement(p).label} Rs ${K.rupees(K.settlement(p).paise)}</h2>${p.buy ? `<p class="small">Old gold Rs ${K.rupees(p.payout_paise)}, set against the new piece at Rs ${K.rupees(p.buy.total_paise)}.</p>` : ""}
      <p class="muted small">Nothing is signed until the family agrees. They can also disagree and ask for a re-test.</p>
      <label class="f" for="phone">Family's mobile number (for the OTP and the receipt code)</label>
      <div class="row"><span class="mono">+91</span><input class="t mono" id="phone" inputmode="numeric" maxlength="10" value="${esc(S.phone)}" placeholder="98xxxxxx12" style="flex:1"></div>
      <div class="row" style="margin-top:10px"><button class="btn gold" id="sendOtp">${S.otp ? "Send OTP again" : "Send OTP by SMS"}</button></div>
      ${S.otp ? `<label class="f" for="otpIn">OTP the family reads out</label><input class="t otp" id="otpIn" inputmode="numeric" maxlength="6">
        <p class="small faint">Prototype: the OTP is ${S.otp} (shown here because the demo has no SMS gateway; the SMS opens from this phone's own messages app).</p>` : ""}
    </div>
    <div class="card sec"><h2>No phone with the family?</h2>
      <p class="small muted">Confirm in person after the breakdown has been read aloud. ${S.heard ? `<span class="pill ok">read aloud</span>` : `<span class="pill gold">not read aloud yet</span>`}</p>
      <button class="btn" id="inPerson" ${S.heard ? "" : "disabled"}>Family agrees in person</button>
    </div>
    <div class="card sec" style="border-color:#F0CFCA"><h2>Family disagrees</h2>
      <p class="small muted">The receipt is signed with the disagreement, and the piece is held unmelted for a re-test at a BIS-recognised Assaying & Hallmarking Centre.</p>
      <button class="btn danger" id="dispute">Hold for re-test</button></div>`;
  $("#phone").oninput = (e) => (S.phone = e.target.value.replace(/\D/g, ""));
  $("#sendOtp").onclick = () => {
    if (!/^\d{10}$/.test(S.phone)) return toast("Enter the family's 10-digit number");
    S.otp = String(Math.floor(100000 + Math.random() * 900000));
    const body = `Raseed OTP ${S.otp} to confirm your old-gold exchange at ${cfg?.shop.name || "the shop"}: ${p.buy ? `old gold Rs ${K.rupees(p.payout_paise)} against the new piece Rs ${K.rupees(p.buy.total_paise)}, so you ${K.settlement(p).pays ? "pay" : "receive"} Rs ${K.rupees(K.settlement(p).paise)}` : `you receive Rs ${K.rupees(p.payout_paise)}`}. Share it only if you agree.`;
    location.href = `sms:+91${S.phone}?body=${encodeURIComponent(body)}`;
    setTimeout(render, 400);
  };
  if (S.otp) $("#otpIn").oninput = (e) => { if (e.target.value === S.otp) finish("otp", "confirmed"); };
  $("#inPerson").onclick = () => finish("in_person", "confirmed");
  $("#dispute").onclick = async () => { if (!(await ask({ title: "Hold for a re-test?", text: "The receipt is signed as disputed, and the piece stays unmelted until a BIS-recognised centre re-tests it.", ok: "Sign as disputed", danger: true }))) return; await finish(S.otp ? "otp" : "in_person", "disputed"); };
  bar.innerHTML = `<button class="btn" id="back">Back</button>`;
  $("#back").onclick = () => go("itemise");
}

// ------------------------------------------------------------------ sign, store, receipt
// One receipt per exchange. A second tap on "Family agrees in person" before the first had signed signed another
// receipt with the same number, stored over the first, and the family could be sent the code of a receipt the server
// never kept (4 Dec and before). A tap while one is signing, or once it is signed, now does nothing.
let signing = false;
async function finish(by, status) {
  if (signing || S?.done) return;
  signing = true;
  try {
    S.by = by; S.status = status;
    const { p } = await quote();
    const sig = await K.sign(dev.pair.privateKey, p);
    const code = await K.receiptCode(p, sig);
    const rec = { payload: p, sig, code, photos: S.photos, synced: false, flags: [], phone: S.phone };
    await K.local.put(rec);
    dev.seq = p.seq; dev.prev = await K.digest(p);
    dev.dp = { ...dev.dp };   // the decimals each instrument showed, from camera readings the family has now confirmed
    for (const k of ["w", "p"]) if (p.status === "confirmed" && S[k]?.src === "ai" && S[k].dp) dev.dp[k] = [...(dev.dp[k] || []), S[k].dp].slice(-5);
    await K.kv.set("device", dev);
    S = { done: rec };
    toast(p.status === "disputed" ? "Signed as disputed: hold the piece" : "Signed on this phone");
    go("receipt"); syncNow(true);
  } finally { signing = false; }   // a signing that failed can be tapped again
}
async function receipt() {
  const rec = S.done, p = rec.payload;
  view.innerHTML = `${stepsBar(4)}
    <div class="card sec"><h2>${p.status === "disputed" ? "Signed: held for re-test" : "Signed receipt"} <span class="pill ${rec.synced ? "ok" : rec.refused ? "bad" : "gold"}">${rec.synced ? "synced" : rec.refused ? "refused" : "queued"}</span></h2>
      <div id="printArea"><canvas id="rc" width="1200" height="1260"></canvas></div>
      <p class="small muted" style="margin-top:8px">Receipt code <b class="mono">${rec.code}</b> · signed by key <span class="mono">${p.kid}</span> · ${K.when(p.ts)}</p>
      <div id="rflags">${(rec.flags || []).map((f) => `<p class="note">${esc(f)}</p>`).join("")}</div>
    </div>`;
  await drawReceipt($("#rc"), rec);
  bar.innerHTML = `<button class="btn" id="home">Done</button><button class="btn" id="sms">SMS code</button><button class="btn" id="share">Share</button><button class="btn primary" id="print">Print</button>`;
  $("#home").onclick = () => go("home");
  $("#print").onclick = () => window.print();
  // the receipt image through the phone's share sheet (WhatsApp, say), so the family keeps it where they keep their
  // papers; its QR still checks out from a photo or screenshot. Without a share sheet, the image is saved instead.
  const checkLink = `${location.origin}/verify/#c=${rec.code}`;   // opens the checker with the code already looked up
  $("#share").onclick = async () => {
    const blob = await new Promise((ok) => $("#rc").toBlob(ok, "image/png"));
    const file = new File([blob], `raseed-${rec.code}.png`, { type: "image/png" });
    const text = `Raseed receipt ${rec.code} from ${cfg?.shop.name || "the shop"}. Check it any time: ${checkLink}`;
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], text }); } catch { /* the share sheet was closed */ }
      return;
    }
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast("Receipt image saved: send it from the phone's gallery");
  };
  $("#sms").onclick = () => {
    const ph = rec.phone || "";   // the full number stays on this phone only; the signed receipt holds a masked one
    location.href = `sms:${ph ? "+91" + ph : ""}?body=${encodeURIComponent(`Raseed receipt ${rec.code} from ${cfg?.shop.name || "the shop"}: Rs ${K.rupees(p.payout_paise)} for ${K.grams(p.w.net_mg)} g${p.buy ? `, set against your new piece: you ${K.settlement(p).pays ? "paid" : "received"} Rs ${K.rupees(K.settlement(p).paise)}` : ""}. Check it any time: ${checkLink}`)}`;
  };
}
export async function drawReceipt(c, rec) {
  c.height = rec.payload.buy ? 1360 : 1260;   // 9 bill lines (11 with a new piece) + the verify block + footer
  const p = rec.payload, x = c.getContext("2d"), W = c.width;
  x.fillStyle = "#fff"; x.fillRect(0, 0, W, c.height); x.fillStyle = "#111"; x.textBaseline = "top";
  x.font = "600 54px Newsreader, Georgia, serif"; x.fillText(cfg?.shop.name || "Demo Jewellers", 60, 50);
  x.font = "28px Inter, sans-serif"; x.fillStyle = "#555"; x.fillText(`${cfg?.shop.town || ""} · Old-gold exchange receipt · ${p.ts.slice(0, 16).replace("T", " ")}`, 60, 120);
  x.fillStyle = "#B42318"; x.font = "600 26px Inter, sans-serif"; x.fillText("PROTOTYPE · SIMULATED READINGS", 60, 162);
  x.fillStyle = "#111"; x.font = "30px IBM Plex Mono, monospace";
  const lines = [
    [`${p.item.desc}${p.item.hallmark ? " · " + p.item.hallmark : ""}`, p.item.huid ? `HUID ${p.item.huid} (typed)` : "no HUID"],
    ["Gross weight", `${K.grams(p.w.gross_mg)} g  ${p.w.src === "ai" ? "AI-read" : "typed"}`], ["Stones (declared)", `-${K.grams(p.w.stones_mg)} g`],
    ["Purity used", `${K.pct(p.p.used_bp)} %  (meter ${K.pct(p.p.meter_bp)})`], ["Rate 24K", `Rs ${K.rateText(p.rate.g24_paise)}/g  ${p.rate.src.split(" (")[0]}`],
    ["Gold value", `Rs ${K.rupees(p.value_paise)}`], [`Melting loss ${K.pct(p.cuts[0].bp)}% (policy ${K.pct(p.cuts[0].policy_bp)}%)`, `-Rs ${K.rupees(p.cuts[0].amt)}`],
    ...(p.buy ? [["Old gold credited", `Rs ${K.rupees(p.payout_paise)}`], [`New piece ${K.grams(p.buy.net_mg)} g + making ${K.pct(p.buy.making_bp)}%`, `-Rs ${K.rupees(p.buy.total_paise)}`],
      [K.settlement(p).label, `Rs ${K.rupees(K.settlement(p).paise)}`]] : [["Family receives", `Rs ${K.rupees(p.payout_paise)}`]]),
    ["Confirmed", p.status === "disputed" ? "DISPUTED: re-test before melting" : p.conf.by === "otp" ? `by OTP ${p.conf.phone ? "to ..." + p.conf.phone.slice(-2) : ""}` : "in person, after read-aloud"],
  ];
  let y = 230;
  for (const [a, b] of lines) { x.fillText(a, 60, y); const tw = x.measureText(b).width; x.fillText(b, W - 60 - tw, y); y += 50; }
  const url = await K.packQR(p, rec.sig);
  const qr = qrcode(0, "L"); qr.addData(url); qr.make();
  const S0 = 330, oy = y + 50;
  K.drawVerifyBlock(x, qr, K.printedFigures(p), S0, 60, oy);
  x.fillStyle = "#111"; x.font = "28px IBM Plex Mono, monospace";
  x.fillText(`Code ${rec.code}  ·  ${p.id}`, 60, oy + S0 + 40);
  x.fillStyle = "#555"; x.font = "24px Inter, sans-serif";
  x.fillText("Scan the QR at /verify: the app compares these printed figures with the signed original.", 60, oy + S0 + 90);
  x.fillText("Changing any digit shows 'Altered'.", 60, oy + S0 + 124);
  x.fillText("Raseed records the instruments' readings; it does not certify purity.", 60, oy + S0 + 158);
}

// ------------------------------------------------------------------ sync
// A sync asked for while one is on its way runs as soon as that one ends. It was dropped: a receipt signed meanwhile
// stayed queued once the first sync went through, until something else started one (4 Dec and before).
let syncing = false, syncAgain = false;
// The free demo server forgets everything when it sleeps. If it no longer knows this phone's key, enrol the same key
// again and re-send every receipt from this phone (the server keeps one copy of each), so nothing signed here is lost.
// Only this key's receipts: a key the phone had before it was set up again went with that setup and can't be enrolled
// again. Re-sending its receipts made every later sync re-enrol and send everything again (4 Dec and before).
async function reEnrol() {
  const jwk = await K.publicJwk(dev.pair);
  const r = await fetch("/api/devices", { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ shop: dev.shop, label: dev.label, staff: dev.staff, jwk }) });
  if (!r.ok) throw new Error(await r.text());
  for (const rec of (await K.local.all()) || []) if (rec.payload.kid === dev.kid) { rec.synced = false; await K.local.put(rec); }
}
// A sync that fails (no signal, a busy or restarting server) tries again by itself while the app is open: after 20 s,
// then 40 s, 80 s ... up to 5 minutes. A connection that comes back without dropping out fires no "online" event.
let retryTimer = 0, retryDelay = 20e3;
function retrySoon() { clearTimeout(retryTimer); retryTimer = setTimeout(() => syncNow(true), retryDelay); retryDelay = Math.min(retryDelay * 2, 300e3); }
async function syncNow(quiet) {
  if (!dev) return;
  if (syncing) { syncAgain = true; if (!quiet) toast("Syncing..."); return; }
  syncing = true;
  let failed = false, count = 0;
  try {
    for (let attempt = 0, round = 0; attempt < 2 && round < 50; attempt++, round++) {
      // a receipt the server refused (revoked key, bad signature) would be refused again: it isn't sent any more
      const all = (await K.local.all()) || [], waiting = all.filter((r) => !r.synced && !r.refused).sort((a, b) => a.payload.seq - b.payload.seq);
      if (!waiting.length) { if (!quiet) toast("Nothing to sync"); return; }
      // 100 at a time: the server reads 200 receipts a request and 25 MB at most, and a phone back after days offline
      // sent every receipt in one request, refused as too large at every retry (4 Dec and before)
      const q = waiting.slice(0, 100);
      const r = await fetch("/api/sync", { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ receipts: q.map((x) => ({ payload: x.payload, sig: x.sig, photos: x.photos })) }) });
      if (!r.ok) {   // 429 when the demo server is busy, 5xx while it restarts: keep everything queued and retry
        failed = true;
        if (!quiet) toast(r.status === 429 ? "The server is busy: receipts stay queued and go again in a minute" : "The server didn't answer properly: receipts stay queued and go again soon", 3500);
        return;
      }
      const out = await r.json();
      // "unknown key" for this phone's own key: the server forgot it (a restart, a deploy), so enrol it again
      const forgot = (x) => (x.errors || []).some((e) => /unknown key/.test(e)) && q.find((y) => y.payload.id === x.id)?.payload.kid === dev.kid;
      if (attempt === 0 && out.results.some(forgot)) {
        await reEnrol(); toast("The server had restarted: this phone re-enrolled and is sending its receipts again", 3500);
        continue;
      }
      for (const res of out.results) {
        const rec = q.find((x) => x.payload.id === res.id); if (!rec) continue;
        rec.synced = !!res.ok; rec.flags = res.flags || res.errors || [];
        // any other refusal is for good, an earlier key of this phone that the server doesn't know included
        rec.refused = !res.ok && !forgot(res);
        if (rec.refused && rec.payload.kid !== dev.kid && rec.flags.some((e) => /unknown key/.test(e)))
          rec.flags = ["Signed with this phone's earlier key, which the server no longer has (it was reset): it can't be sent again."];
        await K.local.put(rec);
      }
      if (out.keys) { keys = { keys: out.keys }; await K.kv.set("keys", keys); }   // in memory too: a revocation shows at once
      if (out.rate) await K.kv.set("rate", out.rate);
      count += out.results.filter((x) => x.ok).length;
      if (waiting.length > q.length && q.some((x) => x.synced || x.refused)) { attempt = -1; continue; }   // the next 100
      if (!quiet) toast(`Synced ${count} receipt(s)`);
      if (step === "home") render();
      if (step === "receipt" && S?.done) {
        const res = out.results.find((x) => x.id === S.done.payload.id);
        if (res) {
          S.done.synced = !!res.ok; S.done.flags = res.flags || res.errors || [];
          const pill = view.querySelector("h2 .pill");
          if (pill) { pill.className = `pill ${S.done.synced ? "ok" : "bad"}`; pill.textContent = S.done.synced ? "synced" : "refused"; }
          $("#rflags").innerHTML = S.done.flags.map((f) => `<p class="note">${esc(f)}</p>`).join("");
        }
      }
      return;
    }
  } catch { failed = true; if (!quiet) toast("Offline: receipts stay queued on this phone and go when it can"); }
  finally {
    syncing = false; queueLine(); rateLine();
    if (failed) retrySoon(); else { clearTimeout(retryTimer); retryDelay = 20e3; }
    if (syncAgain) { syncAgain = false; if (!failed) syncNow(true); }   // after a failure, the retry takes it
  }
}

boot();
