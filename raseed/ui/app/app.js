// Raseed counter app. One exchange: capture -> AI reads -> itemise + explain -> family confirms -> signed receipt.
// Works offline once loaded: receipts are signed on this phone and queue until the server can be reached.
import * as K from "/shared/core.js";
import * as X from "../shared/xrf.js";
import * as V from "/app/voice.js";

const $ = (s) => document.querySelector(s);
const view = $("#view"), bar = $("#bar");
const IST = () => { const d = new Date(Date.now() + 5.5 * 3600e3); return d.toISOString().slice(0, 19) + "+05:30"; };
let scaleRec = null, scaleEdit = false;   // the scale's Legal Metrology verification, as noted on this phone (7 Dec)
let moreOpen = false;   // the home screen's fold stays as the counter left it: it closed on every save inside it (11 Dec)
// Pledge mode (a gold-loan pledge and its release, built 7 Dec): switched off on 7 Dec, back on 9 Dec at Hardik's request.
const PLEDGES = true;
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
// The server's notes on a synced record, in words for the counter: they named the phone by its key and the other piece
// by its receipt id ("numbering gap: receipt 9 from K8EZ7FBZ has not arrived"), in lower case (11 Dec)
const capFirst = (t) => t.charAt(0).toUpperCase() + t.slice(1);
function flagText(f) {
  let m = /^numbering gap: (receipts? [\d-]+) from \S+ (?:has|have) not arrived/.exec(f);
  if (m) return `${capFirst(m[1].replace("-", " to "))} from this phone never reached the server. Tell the owner if ${m[1].startsWith("receipts") ? "they aren't" : "it isn't"} waiting to sync here.`;
  m = /^repeated HUID (\S+): also on \S+ \((.*), ([\d.]+) g\)/.exec(f);
  if (m) return `HUID ${m[1]} is also on another piece (${m[2]}, ${m[3]} g). Check the piece: resale or repair can explain it.`;
  if (f.startsWith("chain break:")) return "This record doesn't follow the last one from this phone. Tell the owner.";
  return capFirst(f) + (/[.!?]$/.test(f) ? "" : ".");
}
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
// One dialog at a time: a melting loss above policy, typed and then left by tapping "Also buying new jewellery",
// opened the owner's PIN and the new piece's weight together; the second replaced the first, whose answer never came
// (9 Dec). A dialog asked for while one is open now waits for it to close.
let asking = Promise.resolve();
function ask(o) {
  const turn = asking.then(() => askNow(o));
  asking = turn.catch(() => null);
  return turn;
}
function askNow({ title, text = "", input = "", value = "", mode = "decimal", secret = false, ok = "OK", danger = false }) {
  return new Promise((done) => {
    $("#dlgT").textContent = title; $("#dlgP").textContent = text;
    $("#dlgIn").innerHTML = input ? `<label class="f" for="dlgV">${esc(input)}</label><input class="t ${mode === "text" ? "mono" : "tnum"}" id="dlgV" inputmode="${mode}" autocomplete="off" value="${esc(value)}"${secret ? ' type="password"' : ""}>` : "";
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
      await reEnrol(); toast("The demo server had restarted: this phone set itself up again and is resending its receipts", 3500);
    }
  } catch { keys = await K.kv.get("keys"); }
  if (cfg) $("#shopName").textContent = `${cfg.shop.name}, ${cfg.shop.town}`;
  rateLine();
}
async function rateLine() {
  const r = await K.kv.get("rate");
  if (!r) { $("#rateText").textContent = "rate: not yet fetched"; return; }
  const ageH = (Date.now() - Date.parse(r.at)) / 3600e3;
  $("#rateText").textContent = `24K Rs ${K.rateText(r.g24_paise)}/g (${r.live ? "IBJA" : "sample"}${ageH > (cfg?.shop.policy.rate_stale_hours ?? 6) ? ", stale" : ""})`;
}
// The phone can have a network and still not reach the server (shop Wi-Fi with no internet, the server down): the top
// bar said "online" while a sync said "Offline: receipts stay queued" (11 Dec). The last sync's answer now counts too.
let unreachable = false;
function netState() {
  const on = navigator.onLine && !unreachable; $("#net").className = "dot " + (on ? "on" : "off");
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
function render() { ({ setup, home, capture, itemise, confirm, receipt, melt: meltStep, pledge: pledgeTerms, pledgeDone, release: releaseCheck, releaseDone }[step])(); }
// each flow's steps, named, so staff always see where they are and what comes next (9 Dec). A pledge and a release
// have three, one a screen: the borrower agrees on the terms screen, and the release code is checked on the
// weighing screen, so a fourth step showed a screen that never came (2 of 4, then 4 of 4; 9 Dec night)
const STEP_NAMES = { exchange: ["Weigh and test", "The bill, read aloud", "The family confirms", "The signed receipt"],
  pledge: ["Weigh and test", "Loan terms, read aloud", "The pledge certificate"],
  release: ["Pick the pledge", "Check the code, weigh it again", "The release record"] };
const stepsBar = (n) => {
  const names = STEP_NAMES[STEP_NAMES[S?.mode] ? S.mode : "exchange"], of = names.length;
  return `<div class="steps" aria-hidden="true">${names.map((_, i) => `<i class="${i < n ? "on" : ""}"></i>`).join("")}</div>
    <p class="stepname">Step ${n} of ${of}: <b>${names[n - 1]}</b>${n < of ? `. Next, ${names[n].toLowerCase()}.` : ""}</p>`;
};

// ------------------------------------------------------------------ setup: enrol this phone's key
function setup() {
  const staff = cfg?.staff || ["Counter 1", "Counter 2", "Counter 3"];
  view.innerHTML = `
    <div class="sec"><h1 style="font-size:26px">Set up this counter phone</h1>
    <p class="muted">Raseed gives this phone its own key for signing receipts. Anyone can check a receipt it signs, and
    the key can't be copied off the phone.</p></div>
    <div class="card sec"><label class="f" id="staffLbl">Who uses this phone</label>
      <div class="chips" id="staff" role="group" aria-labelledby="staffLbl">${staff.map((s, i) => `<button class="chip ${i === 0 ? "on" : ""}">${esc(s)}</button>`).join("")}</div>
      <label class="f">Shop</label><div>${esc(cfg ? `${cfg.shop.name}, ${cfg.shop.town}` : "Demo Jewellers (connect once to set up)")}</div>
      <p class="note" style="margin-top:12px">In this prototype the browser keeps the key (WebCrypto, non-extractable); an
      Android build would keep it in the phone's Keystore. Every reading in this demo is simulated.</p>
    </div>`;
  chips("#staff");
  bar.innerHTML = `<button class="btn primary big" id="enrol">Set up this phone</button>`;
  // off while it enrols: a second tap made a second key, and the owner's view listed two phones for one (4 Dec)
  $("#enrol").onclick = async (e) => {
    const btn = e.currentTarget, label = btn.textContent;
    if (btn.disabled) return;
    btn.disabled = true; btn.textContent = "Setting up...";
    try {
      const staffName = $("#staff .on").textContent;
      const pair = await K.newKeyPair();
      const jwk = await K.publicJwk(pair);
      const r = await fetch("/api/devices", { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ shop: cfg?.shop.id, staff: staffName, jwk,   // named as the demo's own phones are (11 Dec)
          label: /^Counter \d+$/.test(staffName) ? `Counter phone ${staffName.slice(8)}` : `${staffName} phone` }) });
      // the server's own reason, not 'Enrolment needs a connection once: {"detail":"too many requests: ..."}' (4 Dec)
      if (!r.ok) { const why = (await r.json().catch(() => ({}))).detail; return toast(`Couldn't set up this phone: ${typeof why === "string" ? why : "the server said " + r.status}`, 4500); }
      const d = await r.json();
      dev = { kid: d.kid, shop: d.shop, staff: staffName, label: d.label, pair, seq: 0, prev: K.ZERO, enrolled_at: d.enrolled_at };
      await K.kv.set("device", dev);
      toast(`Set up: this phone's key is ${d.kid}`); await refresh(); go("home");
    } catch { toast("Setting up needs a connection once: try again when this phone is online", 4000); }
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
    <p class="muted small">This phone's key is <span class="mono">${dev.kid}</span>. ${dev.seq ? `It has signed ${dev.seq} receipt${dev.seq === 1 ? "" : "s"}.` : "No receipts signed yet."}</p></div>
    ${rev ? `<div class="card sec" role="alert" style="border-color:var(--bad);background:var(--bad-tint)"><h2 style="color:var(--bad)">This phone can't sign receipts</h2>
      <p>The owner revoked its key on ${K.when(rev)}, as for a lost or replaced phone. Receipts it signed before then still
      check out; the server refuses any signed after. To use this phone again, set it up with a new key.</p></div>` : ""}
    <div class="card sec">
      <h2>Receipts on this phone <button class="btn small" id="sync">Sync now</button></h2>
      ${all.length ? all.slice(0, 30).map((r) => `<div class="rec" data-id="${r.payload.id}" role="button" tabindex="0">
        <div><div><b>${esc(r.payload.item.desc)}</b>, <span class="tnum">${K.grams(r.payload.w.net_mg)} g</span></div>
        <div class="small faint">${r.payload.ts.slice(11, 16)}, code <span class="mono" style="white-space:nowrap">${r.code}</span></div></div>
        <div style="text-align:right"><div class="tnum" style="white-space:nowrap">Rs ${K.rupees(r.melt ? r.melt.payload.value_paise : r.payload.payout_paise)}</div>
        ${r.payload.buy && !r.melt ? `<div class="small faint">credited</div>` : ""}${r.payload.status === "disputed" ? `<span class="pill bad">re-test</span>` : r.payload.settle === "melt" && !r.melt ? `<span class="pill gold">melt pending</span>` : r.synced ? `<span class="pill ok">synced</span>` : r.refused ? `<span class="pill bad">refused</span>` : `<span class="pill gold">queued</span>`}</div></div>`).join("")
        : `<p class="muted">No receipts yet. An exchange has four steps: weigh and test the piece, read the bill aloud to the family, they confirm, and this phone signs their receipt.</p>`}
    </div>
    <div class="note">Try the jury test after making a receipt: print it, change any digit with a pen, and scan it in the
      <a href="/verify/">checker</a>.</div>
    ${await (async () => {   // the counter's less frequent tools, folded so the home screen leads to New exchange (9 Dec)
      const scale = await scaleCard(), lapsed = scaleRec && scaleRec.until < IST().slice(0, 10);
      return `<details class="more"${scaleEdit || lapsed || moreOpen ? " open" : ""}><summary>More at this counter<span class="small faint">${PLEDGES ? "gold loans, " : ""}the scale's certificate</span></summary>
        ${PLEDGES ? await loanCard() : ""}${scale}</details>`;
    })()}`;
  view.querySelectorAll(".rec").forEach((el) => {
    el.onclick = () => { const r = all.find((x) => x.payload.id === el.dataset.id); S = { done: r }; go("receipt"); };
    el.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); el.onclick(); } };
  });
  $("#sync").onclick = () => syncNow(false);
  const more = view.querySelector("details.more"); if (more) more.ontoggle = () => (moreOpen = more.open);
  wireScale();
  if (rev) view.querySelectorAll("#pledgeNew, #pledgeRelease").forEach((b) => (b.disabled = true));   // a revoked key signs nothing
  else if ($("#pledgeNew")) { $("#pledgeNew").onclick = () => { S = { ...fresh(), mode: "pledge", loan: null }; go("capture"); };
    $("#pledgeRelease").onclick = () => { S = { mode: "release", pick: null, w: null, photos: {} }; go("release"); }; }
  if (rev) {   // no new exchange: the family would confirm a receipt the server then refuses
    bar.innerHTML = `<button class="btn primary big" id="rekey">Set up with a new key</button>`;
    $("#rekey").onclick = async () => {
      if (!(await ask({ title: "Set up with a new key?", text: "This phone makes a new signing key, then you pick who uses it, as the first time. The receipts already on it stay here.", ok: "Set up again" }))) return;
      dev = null; await K.kv.set("device", null); go("setup");
    };
    return;
  }
  bar.innerHTML = `<button class="btn primary big" id="new">New exchange</button>`;
  $("#new").onclick = () => { S = fresh(); go("capture"); };
}
function fresh() {
  return { desc: "Chain", huid: "", hallmark: "22K916", w: null, stones: "0.00", p: null, photos: {}, cut_bp: cfg?.shop.policy.melting_loss_bp ?? 200,
           approved: null, lang: "hi", heard: false, phone: "", otp: null, verified: false, by: null, status: "confirmed", buy: null, settle: false };
}

// ------------------------------------------------------------------ step 1: capture, AI reads
function capture() {
  const r = (x, kind) => x ? `<div class="reading"><img src="${x.crop}" alt="display crop">
      <div><div class="val">${esc(x.text)}${kind === "w" ? " " : ""}<span class="small faint">${kind === "w" ? "g" : "%"}</span></div>
      <div class="tags">${x.src === "ai" ? `<span class="pill info">Read by AI, ${K.sure(x.conf)}% sure</span>` : x.src === "xrf" ? `<span class="pill info">Read from the XRF report</span>` : x.src === "touchstone" ? `<span class="pill gold">Touchstone estimate, typed</span>` : `<span class="pill gold">Typed by hand</span>`}
      <span class="pill sim">Simulated</span></div></div></div>` : "";
  view.innerHTML = `${stepsBar(1)}
    ${S.mode === "pledge" ? `<div class="note sec">Gold loan: weigh and test the gold with the borrower present (RBI Directions 2025, para 23).</div>` : ""}
    ${scaleRec && scaleRec.until < IST().slice(0, 10) ? `<div class="note sec" style="border-color:var(--bad);background:var(--bad-tint)">The scale's Legal Metrology verification lapsed on ${K.dateText(scaleRec.until)}, and the receipt will say so. Get it re-verified, then update it on the home screen.</div>` : ""}
    <div class="card sec"><h2>The piece</h2>
      <div class="chips" id="items" role="group" aria-label="The piece">${ITEMS.map((i) => `<button class="chip ${S.desc === i ? "on" : ""}">${i}</button>`).join("")}</div>
      <label class="f" id="hallLbl">Hallmark on the piece</label>
      <div class="chips" id="hall" role="group" aria-labelledby="hallLbl">${HALLMARKS.map(([v, t]) => `<button class="chip ${S.hallmark === v ? "on" : ""}" data-v="${v}">${t}</button>`).join("")}</div>
      <label class="f" for="huid">HUID, if the hallmark has one (6 characters)</label>
      <div class="row"><input class="t mono" id="huid" maxlength="6" placeholder="AB12C3" value="${esc(S.huid)}" style="flex:1;text-transform:uppercase">
      <button class="btn" id="hallPhoto">${S.photos.hallmark ? "Retake" : "Photo"}</button></div>
      <p class="small faint" style="margin:6px 0 0">Tap Photo to keep a picture of the hallmark. A typed HUID is marked as typed.</p>${S.photos.hallmark ? `<div class="tags"><span class="pill ok">hallmark photo kept</span></div>` : ""}
    </div>
    <div class="card sec"><h2>Weight <button class="btn small" id="readW">${S.w ? "Read again" : "Photograph"}</button></h2>
      ${r(S.w, "w") || `<p class="muted small">Photograph the scale's display. This phone reads the digits itself, with no connection.</p>`}
      <p class="small muted alt">Or <button class="link" id="manualW">type the weight</button> as the scale shows it.</p>
      <label class="f" for="stones">Stones and non-gold parts (declared, grams)</label><input class="t tnum" id="stones" inputmode="decimal" value="${esc(S.stones)}">
    </div>
    <div class="card sec"><h2>Purity <button class="btn small" id="readP">${S.p ? "Read again" : "Photograph"}</button></h2>
      ${r(S.p, "p") || `<p class="muted small">Photograph the purity meter's screen. This phone reads it the same way.</p>`}
      <p class="small muted alt">Or <button class="link" id="manualP">type the reading</button>, photograph the shop's <button class="link" id="xrfP">XRF report</button>, or, with no meter, type the jeweller's <button class="link" id="stoneP">touchstone estimate</button>.</p>${xrfNote()}
      ${spotBlock(r)}
    </div>`;
  chips("#items", (b) => (S.desc = b.textContent));
  chips("#hall", (b) => (S.hallmark = b.dataset.v));
  $("#huid").oninput = (e) => (S.huid = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""));
  $("#stones").oninput = (e) => (S.stones = e.target.value);
  $("#readW").onclick = () => camera("w");
  $("#readP").onclick = () => camera("p");
  $("#xrfP").onclick = () => camera("xrf");
  $("#hallPhoto").onclick = () => camera("hallmark");
  $("#manualW").onclick = () => manual("w"); $("#manualP").onclick = () => manual("p"); $("#stoneP").onclick = () => manual("stone");
  if ($("#readP2")) $("#readP2").onclick = () => camera("p2");
  if ($("#manualP2")) $("#manualP2").onclick = () => manual("p2");
  bar.innerHTML = `<button class="btn" id="back">Cancel</button><button class="btn primary" id="next">${S.mode === "pledge" ? "See the loan terms" : "See the bill"}</button>`;
  $("#back").onclick = () => go("home");
  $("#next").onclick = () => {
    if (!S.w || !S.p) return toast("Read the weight and the purity first, or type them");
    if (spotReason() && !S.p2) return toast("Take a second purity reading at another spot on the piece (or type it)", 3500);
    if (S.huid && !/^[A-Z0-9]{6}$/.test(S.huid)) return toast("HUID has 6 letters or digits");
    const stones = (S.stones || "").trim() || "0";
    if (!GRAMS.test(stones)) return toast("Stones: type the weight in grams, like 0.50 (0 if none)");
    const g = K.toMg(S.w.text), st = K.toMg(stones);
    if (!(g > 0) || st >= g) return toast("Check the weights: stones must be less than the gross weight");
    S.stones = stones; go(S.mode === "pledge" ? "pledge" : "itemise");
  };
}
async function manual(kind) {
  // "stone": no meter in the shop, so the jeweller's touchstone estimate (7 Dec). A second reading is taken the same way
  // as the first, and the receipt names a touchstone estimate as one, never as a meter reading.
  const stone = kind === "stone" || (kind === "p2" && S.p?.src === "touchstone"), slot = kind === "stone" ? "p" : kind;
  const v = await ask(kind === "w"
    ? { title: "Type the weight", text: "The gross weight in grams, as the scale shows it. A typed reading is marked as typed on the receipt.", input: "Grams, for example 20.40", ok: "Use this weight" }
    : stone ? { title: kind === "p2" ? "Type the second estimate" : "Touchstone estimate", text: kind === "p2"
        ? "The jeweller's touchstone estimate for another spot on the piece, in %. The receipt calls it a touchstone estimate."
        : "Only when the shop has no purity meter: the jeweller's estimate from the touchstone, in %. The receipt calls it a touchstone estimate, typed by hand, never a meter reading.",
      input: "Percent, for example 91.60", ok: "Use this estimate" }
    : kind === "p2" ? { title: "Type the second reading", text: "The purity in %, as the meter shows it at another spot on the piece. A typed reading is marked as typed on the receipt.", input: "Percent, for example 91.40", ok: "Use this reading" }
    : { title: "Type the purity", text: "The purity in %, as the meter shows it. A typed reading is marked as typed on the receipt.", input: "Percent, for example 91.40", ok: "Use this purity" });
  if (!v) return;
  const ok = kind === "w" ? /^\d{1,4}(\.\d{1,3})?$/.test(v) : /^\d{2}(\.\d{1,2})?$/.test(v) && +v >= 30 && +v < 100;
  if (!ok) return toast("That doesn't look like a " + (kind === "w" ? "weight" : "purity"));
  // a weight keeps three decimals, as a camera reading does: (+"20.405").toFixed(2) gave 20.41, and 1.005 gave 1.00
  S[slot] = { text: (+v).toFixed(kind === "w" && /\.\d{3}$/.test(v) ? 3 : 2), conf: 1, src: stone ? "touchstone" : "manual", crop: placeholder(v) };
  if (slot === "p") { dropSpot(); if (stone && S.photos) delete S.photos.meter; }   // no meter in the shop: no meter photo
  else if (kind === "p2" && S.photos) delete S.photos.meter2;   // a typed reading has no photo
  render();
}
// ------------------------------------------------------------------ spot readings (7 Dec)
// A second purity reading at another spot on the piece, asked for only when the first needs checking: no hallmark, or a
// meter reading too far from the hallmark (K.secondReason). A clean piece the hallmark agrees with takes one reading,
// as before. Readings that disagree sign the receipt with "expert check before melting" (K.secondReading).
const agreeBp = () => cfg?.shop.policy.purity_agree_bp ?? 50;
const spotReason = () => S.p ? K.secondReason(K.hallmarkBp(S.hallmark), K.toBp(S.p.text), agreeBp(), S.p.src) : "";
const spotOutcome = () => S.p && S.p2 ? K.secondReading({ hallmark_bp: K.hallmarkBp(S.hallmark), meter_bp: K.toBp(S.p.text),
  spot2_bp: K.toBp(S.p2.text), agree_bp: agreeBp(), p_src: S.p.src }) : null;
function dropSpot() { S.p2 = null; if (S.photos) delete S.photos.meter2; }   // a new first reading starts the check again
function spotBlock(r) {
  const why = spotReason(), out = spotOutcome(), stone = S.p?.src === "touchstone";
  if (!why && !out) return "";
  return `<div class="spot" style="margin-top:14px;border-top:1px solid var(--line);padding-top:12px">
    <label class="f" style="margin-top:0">Second reading, at another spot</label>
    ${out ? r(S.p2, "p") + (out.check
        ? `<p class="note" style="margin-top:8px;border-color:var(--bad);background:var(--bad-tint)">The readings don't agree. The receipt will say <b>expert check before melting</b>, and the purity used is the lower reading. Keep the piece unmelted until it is checked.</p>`
        : `<div class="tags"><span class="pill ok">${out.basis.startsWith("hallmark") ? "agrees with the hallmark" : "the two agree"}</span><span class="small muted">The purity used is ${out.basis.startsWith("hallmark") ? "the hallmark's" : "their average,"} ${K.pct(out.used_bp)}%.</span></div>`)
      : `<p class="note" style="margin-top:4px">${esc(why)}. ${stone ? "Rub another spot of the piece on the touchstone, then type that estimate." : "Move the piece so the meter reads another spot, then read it again."}</p>`}
    <div class="row" style="margin-top:8px">${stone ? `<button class="btn small ${out ? "" : "gold"}" id="manualP2">${out ? "Type again" : "Type second estimate"}</button>`
      : `<button class="btn small ${out ? "" : "gold"}" id="readP2">${out ? "Read again" : "Photograph second reading"}</button><button class="btn small" id="manualP2">Type second reading</button>`}</div>
  </div>`;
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
const knownDp = (kind) => K.knownDecimals(dev?.dp?.[kind === "p2" ? "p" : kind]);   // the second reading is the same meter
const liveValid = (kind, t) => validReading(kind, t) && (knownDp(kind) === null || K.decimals(t) === knownDp(kind));
async function camera(kind) {
  camKind = kind; $("#cam").classList.add("show"); $("#simCanvas").hidden = true; $("#video").hidden = false;
  $("#cam").classList.toggle("hallmark", kind === "hallmark" || kind === "xrf");   // the frame takes the shape of what is kept (guideRect)
  $("#cam").classList.remove("sim"); $("#camSim").classList.remove("gold"); $("#camShot").disabled = false;
  $("#camHint").textContent = kind === "hallmark" ? "Fill the frame with the hallmark and HUID" : kind === "xrf" ? "Photograph the XRF report straight on and close: the red Gold Purity line and the table under it filling the frame, sharp" : "Fit the display's digits inside the frame. It reads live and locks when steady.";
  $("#camSim").hidden = kind === "hallmark" || kind === "xrf";
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1920 } }, audio: false });
    $("#video").srcObject = stream; startLive();
  } catch {   // no camera (a laptop, or permission refused): Capture can't work, so the way that does is the one to tap
    $("#camHint").textContent = $("#camSim").hidden ? "No camera found. Tap Gallery to choose a photo." : "No camera found. Tap Simulated to read a demo display on this screen, or Gallery to choose a photo.";
    $("#camShot").disabled = true; $("#camSim").classList.toggle("gold", !$("#camSim").hidden);
  }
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
  const gw = stage.width * 0.8, gh = gw / (camKind === "hallmark" || camKind === "xrf" ? 1.6 : 3.6), gx = stage.width * 0.1, gy = (stage.height - gh) / 2;
  return [(gx + offX) / scale, (gy + offY) / scale, gw / scale, gh / scale];
}
// Live reading: the model reads the guide about five times a second. Three identical, confident readings in a row,
// confirmed by a vote of nudged boxes, lock the value in, the way a person waits for a scale to settle. Capture still
// works at any time.
function startLive() {
  if (camKind === "hallmark" || camKind === "xrf") return;   // a report is photographed, not read live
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
          el.textContent = `${res.text} ${unit}, checking`;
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
        el.textContent = ok ? `${res.text} ${unit}, ${K.sure(res.conf)}% sure: ${locked ? "locked" : "hold steady"}`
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
  if (kind === "xrf") return readReport(full);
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
    if (kind === "xrf") return readReport(full);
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
// What the simulated display shows: any plausible piece at the counter; on the melt step, a bar a little lighter than
// the piece at about its purity; on a release, the pledged weight, as the same gold weighs the same again (11 Dec). It
// showed a random 3-48 g on every step, so a melted 6.77 g chain made a 47.07 g bar and a release never matched.
function simText(kind) {
  const jit = (a, b) => a + Math.random() * (b - a);
  if (step === "melt" && S.rec) {
    const p = S.rec.payload;
    return kind === "w" ? ((p.w.net_mg * (1 - jit(0.002, 0.008))) / 1000).toFixed(2) : Math.min(99.99, p.p.used_bp / 100 + jit(-0.15, 0.35)).toFixed(2);
  }
  if (step === "release" && S.simMg && kind === "w") return (S.simMg / 1000).toFixed(2);
  return kind === "w" ? (Math.random() * 45 + 3).toFixed(2) : (91.6 + (Math.random() - 0.6) * 0.8).toFixed(2);
}
$("#camSim").onclick = () => {   // a simulated instrument display, drawn here, read by the same model
  const c = $("#simCanvas"); c.hidden = false; $("#video").hidden = true; c.width = 1080; c.height = 1920;
  $("#cam").classList.add("sim");   // the live reading goes under the frame, off the label drawn above the display
  $("#camSim").classList.remove("gold"); $("#camShot").disabled = false;
  const kind = camKind, text = simText(kind);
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
// The XRF machine's report on the shop's computer, photographed whole (shared/xrf.js, 8 Dec): the purity is kept only
// with a karat that matches it, and the table of other metals only when it adds up to 99.99. A hidden metal on it
// (iridium, ruthenium, osmium, rhenium) suggests settling on the melted bar: the machine reads one spot on the surface.
async function readReport(full) {
  toast("Reading the XRF report on this phone...");
  try {
    const s = Math.min(1, 1600 / Math.max(full.width, full.height)), c = document.createElement("canvas");
    c.width = Math.round(full.width * s); c.height = Math.round(full.height * s); c.getContext("2d").drawImage(full, 0, 0, c.width, c.height);
    const r = await X.readXrf(c, K.readCrops), t = r?.table;
    if (!r) return toast("Couldn't read the red Gold Purity line with a karat that matches it. Photograph the report straight on, or type the purity.", 4500);
    // useReading refuses a purity under 30% (a plated piece, say) and keeps the reading it had: that one must not be
    // labelled as read from this report
    if (!validReading("p", r.purity)) return toast(`The report says gold ${r.purity}%. The counter takes a purity from 30% to 99.99%.`, 4500);
    useReading("p", r.crop, { text: r.purity, conf: 1, ms: 0 }, "capture");
    Object.assign(S.p, { src: "xrf", xrf: X.reportText(r.karat, t), hidden: t?.ok ? t.hidden : [] });   // fits the server's 200 characters
    render();
    toast(`XRF report: gold ${r.purity}%, karat ${r.karat} matches. ${t?.ok ? "The table adds up to 99.99." : "The table couldn't be read: photograph it again closer, or check it on the screen."}`, 4000);
  } catch (e) { toast("Reader failed: " + e.message); }
}
// A table the reader declined hides what it shows, so the staff check the screen themselves (11 Dec: of 39 WhatsApp
// photos of the jeweller's reports, 8 tables declined, 2 of them with ruthenium or iridium on the report).
const xrfUnread = () => S.p?.src === "xrf" && /; table not read$/.test(S.p.xrf || "");
const xrfNote = () => S.p?.src !== "xrf" ? "" : S.p.hidden?.length
  ? `<p class="note" style="margin-top:8px;border-color:var(--bad);background:var(--bad-tint)"><b>Hidden metal on the XRF report: ${esc(S.p.hidden.join(", "))}.</b> The machine reads one spot on the surface; melting finds the rest. Settle on the melted bar so the bar decides.</p>`
  : xrfUnread() ? `<p class="note" style="margin-top:8px;border-color:var(--warn);background:var(--warn-tint)"><b>The report's table of other metals couldn't be read from this photo.</b> Photograph the report again, close and sharp, or check the table on the shop's screen: if iridium, ruthenium, osmium or rhenium is above 0.00, settle on the melted bar.</p>`
  : `<p class="small muted" style="margin-top:8px">From the XRF report: ${esc(S.p.xrf)}.</p>`;

function useReading(kind, crop, res, how) {
  if (!validReading(kind, res.text) || res.conf < 0.6) {   // often a digit cut at the frame's edge, or too small to read
    toast(`Not sure ("${res.text || "nothing"}"). ${how === "gallery" ? "Try a sharp photo with the display large in it" : "Fit every digit inside the frame and retake"}, or type it.`, 4000);
    return render();
  }
  const thumb = shrink(crop, 360);
  S[kind] = { text: kind === "w" && /\.\d{3}$/.test(res.text) ? res.text : (+res.text).toFixed(2), conf: res.conf, src: "ai", crop: thumb, ms: Math.round(res.ms), dp: K.decimals(res.text) };
  S.photos[{ w: "scale", p: "meter", p2: "meter2" }[kind]] = thumb;
  if (kind === "p") dropSpot();   // a new first reading: any second reading belonged to the old one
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
    w_src: S.w.src, w_conf: Math.round(S.w.conf * 100), p_src: S.p.src, p_conf: Math.round(S.p.conf * 100), p_xrf: S.p.src === "xrf" ? S.p.xrf : undefined,
    rate_paise: rate.g24_paise, rate_src: rate.src, rate_at: rate.at, rate_stale: stale,
    cut_bp: S.cut_bp, policy_bp: pol.melting_loss_bp, approved: S.approved, settle: S.settle ? "melt" : null,
    conf_by: S.by, conf_at: IST(), phone: /^\d{10}$/.test(S.phone) ? "+91******" + S.phone.slice(-2) : "", lang: S.heard ? S.heardLang : S.lang, heard: S.heard, status: S.status, buy: S.buy,
    spot2_bp: S.p2 ? K.toBp(S.p2.text) : 0, spot2_src: S.p2?.src, spot2_conf: S.p2 ? Math.round(S.p2.conf * 100) : undefined,
    ph: await K.photoPrints(S.photos),   // the photos synced with the receipt, fingerprinted inside the signature (7 Dec)
    lm: await K.kv.get("scale"),   // the scale's Legal Metrology verification, as noted on this phone (7 Dec)
  };
  const p = K.buildPayload(base);
  if (!S.pay) return { p, rate, pol, stale };
  const pay = await payRecord(p);
  return { p: K.buildPayload({ ...base, pay: pay.pay }), rate, pol, stale, pay };
}
// ---- how the money moves (7 Dec): optional, chosen on the confirm screen; the warnings are signed with it
const dealPaise = (p) => Math.max(p.payout_paise, p.buy?.total_paise || 0);   // each of the two is one purchase or sale
async function cashToday(pays) {   // cash this phone already recorded with the same mobile number today, the same way
  if (!/^\d{10}$/.test(S.phone || "")) return 0;
  const day = IST().slice(0, 10);
  return ((await K.local.all()) || []).filter((r) => r.phone === S.phone && r.payload.ts.slice(0, 10) === day &&
    r.payload.status === "confirmed" && r.payload.pay?.mode === "cash" && K.settlement(r.payload).pays === pays)
    .reduce((a, r) => a + K.settlement(r.payload).paise, 0);
}
async function payRecord(p) {
  const s = K.settlement(p), mode = S.pay?.mode || "", pan = S.pay?.pan || "";
  const today = mode === "cash" ? await cashToday(s.pays) : 0;
  const warn = K.payWarnings({ mode, pays: s.pays, paise: s.paise, today_paise: today, deal_paise: dealPaise(p), pan });
  return { pay: mode || pan ? { mode, warn: warn.join(","), pan } : null, warn, today, s };
}
function payBlock(p, r) {
  const mode = S.pay?.mode || "", pan = S.pay?.pan || "", modes = r.s.paise === 0 ? ["set_off"] : ["upi", "bank", "cash"];
  const chip = (k, v, t, on) => `<button class="chip ${on ? "on" : ""}" data-${k}="${v}" aria-pressed="${on}">${t}</button>`;
  return `<label class="f">How it is paid <span class="faint">(optional; tap again to clear)</span></label>
    <div class="chips" id="payMode" role="group" aria-label="How it is paid">${modes.map((m) => chip("mode", m, K.PAY_NAME[m], mode === m)).join("")}</div>
    ${r.today ? `<p class="small faint" style="margin:6px 0 0">Counted with Rs ${K.rupees(r.today)} in cash already recorded with this mobile number today.</p>` : ""}
    ${dealPaise(p) > K.PAN_ABOVE ? `<label class="f">The family's PAN</label>
      <div class="chips" id="payPan" role="group" aria-label="The family's PAN">${chip("pan", "pan", K.PAN_NAME.pan, pan === "pan")}${chip("pan", "form97", K.PAN_NAME.form97, pan === "form97")}</div>` : ""}
    ${r.warn.map((c) => `<p class="note" ${c === "pan" ? "" : `style="border-color:var(--bad);background:var(--bad-tint)"`}>${K.PAY_WARN[c]}</p>`).join("")}
    ${mode || pan || r.warn.length ? `<p class="small faint" style="margin:6px 0 0">This goes on the receipt as a record, not tax advice.</p>` : ""}`;
}
// What the family heard, by its words in English: a reading taken again, the cut, the settlement, a new piece or the
// day's rate changed after the read-aloud, and they heard other figures, so the bill is read aloud again before they
// can agree in person, and the receipt never signs "heard" for figures they didn't hear (11 Dec). The gold loan's
// terms and the melted bar work the same way; the release already did (S.heardR.mg).
const stillHeard = (on, said, now) => !!on && said === now;
async function itemise() {
  const { p, rate, pol, stale } = await quote();
  const said = V.explain("en", p, rate, pol);
  if (!stillHeard(S.heard, S.heardSaid, said)) S.heard = false;
  const cut = p.cuts[0], over = cut.bp > pol.owner_approval_above_bp;
  view.innerHTML = `${stepsBar(2)}
    <div class="card sec"><h2>The bill <span class="pill sim">Simulated readings</span></h2>
    <table class="bill">
      <tr><td>Gross weight<span class="sub">${p.w.src === "ai" ? "read by AI from the scale photo" : "typed by hand"}</span></td><td>${K.grams(p.w.gross_mg)} g</td></tr>
      <tr><td>Stones and non-gold<span class="sub">declared</span></td><td>- ${K.grams(p.w.stones_mg)} g</td></tr>
      <tr><td>Net gold</td><td>${K.grams(p.w.net_mg)} g</td></tr>
      <tr><td>Purity used<span class="sub">${esc(K.purityLine(p.p))}</span></td><td>${K.pct(p.p.used_bp)}%</td></tr>
      <tr><td>Day's rate, 24K<span class="sub">${esc(rate.src)}, as of ${esc(K.when(rate.at))}${stale ? ". Stale: confirm it with the family" : ""}</span></td><td>Rs ${K.rateText(p.rate.g24_paise)}/g</td></tr>
      <tr><td>Gold value<span class="sub">net × purity × rate</span></td><td>Rs ${K.rupees(p.value_paise)}</td></tr>
      ${p.settle ? `<tr><td>Melting loss<span class="sub">none: settled on the melted bar</span></td><td>Rs 0</td></tr>`
        : `<tr><td>Melting loss ${K.pct(cut.bp)}%<span class="sub">posted policy ${K.pct(pol.melting_loss_bp)}%${over ? (S.approved ? ", approved by the owner" : ", so the owner must approve") : ""}</span></td><td>- Rs ${K.rupees(cut.amt)}</td></tr>`}
      ${p.buy ? `<tr><td>Old gold credited<span class="sub">${p.settle ? "estimated, until the bar is weighed" : "gold value minus the melting loss"}</span></td><td>Rs ${K.rupees(p.payout_paise)}</td></tr>` : ""}
      ${p.buy ? `<tr><td>New ${esc(p.buy.desc)}<span class="sub">${K.grams(p.buy.net_mg)} g at ${K.pct(p.buy.fine_bp)}% + making ${K.pct(p.buy.making_bp)}% (Rs ${K.rupees(p.buy.making_paise)})</span></td><td>Rs ${K.rupees(p.buy.total_paise)}</td></tr>` : ""}
      <tr class="total"><td>${K.settlement(p).label}</td><td>Rs ${K.rupees(K.settlement(p).paise)}</td></tr>
    </table>
    ${p.settle ? `<p class="note" style="margin-top:10px"><b>Settled on the melted bar.</b> Nothing is cut for melting loss. The piece is melted alone, in front of the family, and the amount becomes what the bar gives at this rate. The figure above is an estimate until then.</p>` : ""}
    ${p.p.check === "expert" ? `<p class="note" style="margin-top:10px;border-color:var(--bad);background:var(--bad-tint)"><b>Expert check before melting.</b> The two ${p.p.src === "touchstone" ? "touchstone estimates" : "meter readings"} disagree, so the purity used is the lower one. Keep the piece unmelted until it is checked, or settle on the melted bar: melting it alone, in front of the family, settles the purity.</p>` : ""}
    ${S.p?.src === "xrf" && !p.settle && (S.p.hidden?.length || xrfUnread()) ? (S.p.hidden?.length
      ? `<p class="note" style="margin-top:10px;border-color:var(--bad);background:var(--bad-tint)"><b>Hidden metal on the XRF report: ${esc(S.p.hidden.join(", "))}.</b> The machine reads one spot on the surface. To let the melted bar decide, tap Settle on the melted bar under Change the deal.</p>`
      : `<p class="note" style="margin-top:10px;border-color:var(--warn);background:var(--warn-tint)"><b>The XRF report's table of other metals wasn't read.</b> Check it on the shop's screen before the family agrees: iridium, ruthenium, osmium or rhenium above 0.00 means settling on the melted bar.</p>`) : ""}
    <details class="more deal"${p.settle || S.buy || S.cut_bp !== pol.melting_loss_bp || (S.p?.src === "xrf" && S.p.hidden?.length) ? " open" : ""}><summary>Change the deal<span class="small faint">melting loss, melt first, a new piece</span></summary>
      ${p.settle ? "" : `<div class="row" style="margin-top:12px"><label class="small muted" for="cut">Melting loss %</label>
      <input class="t tnum" id="cut" style="width:90px" value="${K.pct(S.cut_bp)}" inputmode="decimal"></div>
      <p class="small faint opt">Above the posted ${K.pct(pol.owner_approval_above_bp)}%, the owner approves it with the PIN.</p>`}
      <div class="row" style="margin-top:12px"><button class="btn small" id="settleBtn">${p.settle ? "Use the posted melting loss" : "Settle on the melted bar"}</button></div>
      <p class="small faint opt">${p.settle ? "Back to paying now, with the posted melting loss." : "No melting-loss cut: the piece is melted alone in front of the family, and they are paid what the bar gives."}</p>
      <div class="row" style="margin-top:12px"><button class="btn small" id="buyBtn">${S.buy ? "Edit new purchase" : "Also buying new jewellery"}</button></div>
      <p class="small faint opt">The old gold is set against a new piece the family buys.</p>
    </details>
    </div>
    <div class="card sec"><h2>Explain it aloud</h2>
      <p class="small muted" style="margin:0 0 10px">Read the bill to the family in their language. They can confirm in person only once they have heard it.</p>
      <div class="chips" id="lang" role="group" aria-label="Language to read aloud in">${V.ORDER.map((l) => `<button class="chip ${S.lang === l ? "on" : ""}" data-l="${l}" lang="${V.LANGS[l].tag}">${V.LANGS[l].name}</button>`).join("")}</div>
      <div class="row" style="margin-top:10px"><button class="btn gold" id="speak">Read the breakdown aloud</button>${V.canListen ? `<button class="btn" id="ask">Ask by voice</button>` : ""}<button class="btn ghost" id="stop">Stop</button></div>
      <label class="f">If the family asks</label><div class="qa">${V.questions(S.lang).map((q, i) => `<button class="chip" data-q="${i}" lang="${V.LANGS[S.lang].tag}">${esc(q)}</button>`).join("")}</div>
      <div class="caption" id="caption" aria-live="polite" lang="${V.LANGS[S.lang].tag}" hidden></div>
      <p class="small faint" style="margin-top:8px">Uses this phone's own voice, so it works offline once the language is installed. Asking by voice may need data; tapping a question always works.</p>
    </div>`;
  chips("#lang", (b) => { S.lang = b.dataset.l; V.stop(); render(); });
  const speak = (text, heading) => {
    const cap = $("#caption"); cap.hidden = false;
    const spoke = V.say(S.lang, text);
    cap.innerHTML = `${heading ? `<b>${esc(heading)}</b>` : ""}<p>${esc(text)}</p>${spoke === "ok" ? "" : `<p class="small faint" lang="en">${spoke === "fallback" ? `No ${esc(V.LANGS[S.lang].name)} voice on this phone, so the Hindi voice is reading it.` : `No ${esc(V.LANGS[S.lang].name)} voice is installed on this phone, so the text is shown instead.`} Add the language in the phone's text-to-speech settings.</p>`}`;
  };
  // the language it was read in is the one signed, not whichever chip is on when the family agrees (11 Dec)
  $("#speak").onclick = () => { speak(V.explain(S.lang, p, rate, pol)); S.heard = true; S.heardSaid = said; S.heardLang = S.lang; };
  $("#stop").onclick = () => V.stop();
  view.querySelectorAll("[data-q]").forEach((b) => b.onclick = () => speak(V.answer(S.lang, +b.dataset.q, p, rate, pol), V.questions(S.lang)[+b.dataset.q]));
  if ($("#ask")) $("#ask").onclick = () => {
    const btn = $("#ask"); btn.textContent = "Listening..."; btn.disabled = true; V.stop();
    const reset = () => { btn.textContent = "Ask by voice"; btn.disabled = false; };
    V.listen(S.lang, {
      onheard: (heard, i) => { reset(); if (i < 0) return toast(`Heard "${heard}". Ask about the cut, the rate, purity or a re-test.`, 4000); speak(V.answer(S.lang, i, p, rate, pol), `"${heard}": ${V.questions(S.lang)[i]}`); },
      onfail: (msg) => { reset(); toast(msg, 3500); },
    });
  };
  // Settle on the melted bar (7 Dec): the family's choice, read aloud with the breakdown. No cut, so no approval either.
  $("#settleBtn").onclick = () => { S.settle = !S.settle; if (S.settle) S.approved = null; V.stop(); render(); };
  if ($("#cut")) $("#cut").onchange = async (e) => {
    const typed = e.target.value.trim(), bp = PERCENT.test(typed) ? K.toBp(typed) : NaN;
    if (!(bp >= 0 && bp <= 1000)) { toast("Enter a percentage between 0 and 10"); return render(); }   // the field shows the cut in use again
    if (bp > pol.owner_approval_above_bp) {
      const pin = await ask({ title: "Owner approval", text: `${K.pct(bp)}% is above the posted ${K.pct(pol.owner_approval_above_bp)}%. The owner types the PIN to approve it (demo PIN ${cfg?.demo_pin || "2468"}).`, input: "Owner PIN", mode: "numeric", secret: true, ok: "Approve" });
      if (pin !== (cfg?.demo_pin || "2468")) { toast(`Not approved: the melting loss stays at ${K.pct(S.cut_bp)}%`); return render(); }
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
// An OTP shows the family holds the number it went to. Typed over after sending, the receipt would have named a number
// the OTP never reached, so the OTP stops counting until it is sent to the new one (11 Dec).
const OTP_MOVED = "The number has changed since the OTP was sent. Send a new OTP to this number.";
// What the OTP's SMS tells the family they get. The family shares the OTP to agree to those figures, so an OTP counts
// only while the bill still says them: a cut changed after it was sent needs a new OTP (11 Dec).
const otpSays = (p) => `${p.settle ? `settled on the melted bar, no melting-loss cut, estimate Rs ${K.rupees(p.payout_paise)}${p.buy ? ` against the new piece Rs ${K.rupees(p.buy.total_paise)}` : ""}` : p.buy ? `old gold Rs ${K.rupees(p.payout_paise)} against the new piece Rs ${K.rupees(p.buy.total_paise)}, so you ${K.settlement(p).pays ? "pay" : "receive"} Rs ${K.rupees(K.settlement(p).paise)}` : `you receive Rs ${K.rupees(p.payout_paise)}`}`;
const OTP_OLD = "The bill has changed since the OTP was sent. Send a new OTP with these figures.";
async function confirm() {
  S.pay = S.pay || { mode: "", pan: "" };
  const { p, pay, rate, pol } = await quote();
  if (!stillHeard(S.heard, S.heardSaid, V.explain("en", p, rate, pol))) S.heard = false;
  const oldBill = !!S.otp && S.otpSays !== otpSays(p), otpOk = () => S.phone === S.otpTo && !oldBill;
  view.innerHTML = `${stepsBar(3)}
    <div class="card sec"><h2>${K.settlement(p).label} Rs ${K.rupees(K.settlement(p).paise)}</h2>${p.buy ? `<p class="small">Old gold Rs ${K.rupees(p.payout_paise)}${p.settle ? " (estimate)" : ""}, set against the new piece at Rs ${K.rupees(p.buy.total_paise)}.</p>` : ""}
      ${p.settle ? `<p class="small">Settled on the melted bar: the family agrees to these readings and to settling on the bar. The amount is final at the melt, with no melting-loss cut, and is paid then.</p>` : payBlock(p, pay)}
    </div>
    <p class="muted small lead">Nothing is signed until the family agrees. They confirm in one of three ways.</p>
    <div class="card sec"><h2>By OTP on their phone</h2>
      <label class="f" for="phone" style="margin-top:0">Family's mobile number (the receipt code goes there too)</label>
      <div class="row"><span class="tnum">+91</span><input class="t tnum" id="phone" inputmode="numeric" maxlength="10" value="${esc(S.phone)}" placeholder="98xxxxxx12" style="flex:1"></div>
      <div class="row" style="margin-top:10px"><button class="btn gold" id="sendOtp">${S.otp ? "Send OTP again" : "Send OTP by SMS"}</button></div>
      ${S.otp ? `<label class="f" for="otpIn">OTP the family reads out</label><input class="t otp" id="otpIn" inputmode="numeric" maxlength="6" ${otpOk() ? "" : "disabled"}>
        <p class="small" id="otpMsg" role="status" style="color:var(--bad);margin:6px 0 0">${oldBill ? OTP_OLD : otpOk() ? "" : OTP_MOVED}</p>
        <p class="small faint">Prototype: the OTP is ${S.otp} (shown here because the demo has no SMS gateway; the SMS opens from this phone's own messages app).</p>` : ""}
    </div>
    <div class="card sec"><h2>In person</h2>
      <p class="small muted">${S.heard ? "The bill has been read aloud to them. If they agree, tap below." : S.heardSaid ? "The bill changed after it was read aloud: go Back and tap <b>Read the breakdown aloud</b> again." : "Read them the bill first: go Back and tap <b>Read the breakdown aloud</b>."}</p>
      <button class="btn" id="inPerson" ${S.heard ? "" : "disabled"}>Family agrees in person</button>
    </div>
    <div class="card sec" style="border-color:#F0CFCA"><h2>They disagree</h2>
      <p class="small muted">The receipt is signed with their disagreement, and the piece stays unmelted for a re-test at a BIS-recognised hallmarking centre. If that doesn't settle it, the receipt is their evidence for the National Consumer Helpline (1915) or edaakhil.nic.in.</p>
      <button class="btn danger" id="dispute">Hold for re-test</button></div>`;
  $("#phone").oninput = (e) => {
    S.phone = e.target.value.replace(/\D/g, "");
    if (S.otp) { $("#otpIn").disabled = !otpOk(); $("#otpMsg").textContent = oldBill ? OTP_OLD : otpOk() ? "" : OTP_MOVED; }
  };
  $("#phone").onchange = () => { if (S.pay.mode === "cash") render(); };   // today's cash is counted by this number
  view.querySelectorAll("[data-mode]").forEach((b) => b.onclick = () => { S.pay.mode = S.pay.mode === b.dataset.mode ? "" : b.dataset.mode; render(); });
  view.querySelectorAll("[data-pan]").forEach((b) => b.onclick = () => { S.pay.pan = S.pay.pan === b.dataset.pan ? "" : b.dataset.pan; render(); });
  $("#sendOtp").onclick = () => {
    if (!/^\d{10}$/.test(S.phone)) return toast("Enter the family's 10-digit number");
    S.otp = String(Math.floor(100000 + Math.random() * 900000)); S.otpTo = S.phone; S.otpSays = otpSays(p);
    const body = `Raseed OTP ${S.otp} to confirm your old-gold exchange at ${cfg?.shop.name || "the shop"}: ${S.otpSays}. Share it only if you agree.`;
    location.href = `sms:+91${S.phone}?body=${encodeURIComponent(body)}`;
    setTimeout(render, 400);
  };
  // a wrong OTP used to do nothing at all: six digits typed, no word (11 Dec)
  if (S.otp) $("#otpIn").oninput = (e) => {
    const v = e.target.value.replace(/\D/g, "");
    if (v === S.otp && otpOk()) return finish("otp", "confirmed");
    $("#otpMsg").textContent = v.length === 6 ? "That isn't the OTP sent to their phone. Ask them to read it again, or send a new one." : "";
  };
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
  const rec = S.done, p = rec.payload, m = rec.melt?.payload, waits = p.settle === "melt" && !m && p.status === "confirmed";
  view.innerHTML = `${stepsBar(4)}
    ${waits ? `<div class="card sec" style="border-color:var(--brand)"><h2>Melt and settle</h2>
      <p class="small muted">The family chose to settle on the melted bar. Melt the piece alone, in front of them, then weigh the bar and test it: the amount becomes what the bar gives at this receipt's rate, with no melting-loss cut.</p>
      <button class="btn primary" id="meltNow">Melt and settle</button></div>` : ""}
    ${m ? `<div class="card sec"><h2>${m.status === "disputed" ? "Bar held for a re-test" : `Settled on the bar: Rs ${K.rupees(K.settlement(p, m).paise)}`} <span class="pill ${rec.melt.synced ? "ok" : rec.melt.refused ? "bad" : "gold"}" id="mpill">${rec.melt.synced ? "synced" : rec.melt.refused ? "refused" : "queued"}</span></h2>
      <p class="small muted">Melted alone ${K.when(m.ts)}: bar ${K.grams(m.bar.mg)} g at ${K.pct(m.bar.bp)}%, ${K.grams(m.fine.got_mg)} g fine gold (counted ${K.grams(m.fine.counted_mg)} g)${m.bar.grains_mg ? `, ${K.grams(m.bar.grains_mg)} g of grains taken out` : ""}. Melt record <span class="mono">${esc(m.id)}</span>, signed on this phone.</p>
      <div id="mflags">${(rec.melt.flags || []).map((f) => `<p class="note">${esc(flagText(f))}</p>`).join("")}</div></div>` : ""}
    <div class="card sec"><h2>${p.status === "disputed" ? "Signed: held for re-test" : p.p.check === "expert" && !p.settle ? "Signed: expert check before melting" : p.settle && !m ? "Signed: settles on the melted bar" : "Signed receipt"} <span class="pill ${rec.synced ? "ok" : rec.refused ? "bad" : "gold"}">${rec.synced ? "synced" : rec.refused ? "refused" : "queued"}</span></h2>
      <div id="printArea"><canvas id="rc" width="1200" height="1260"></canvas></div>
      <p class="small muted" style="margin-top:8px">Receipt code <b class="mono" style="white-space:nowrap">${rec.code}</b>, signed on this phone (key <span class="mono">${p.kid}</span>) on ${K.when(p.ts)}.</p>
      <p class="small muted" style="margin-top:6px">Print it for the family, or send it to their phone: SMS code texts the receipt code, and Share sends the receipt as a picture. They can check it any time on the <a href="/verify/#c=${encodeURIComponent(rec.code)}" target="_blank" rel="noopener">checker</a>.</p>
      ${p.status === "disputed" ? `<p class="note">${K.HELPLINE}</p>` : ""}
      <div id="rflags">${(rec.flags || []).map((f) => `<p class="note">${esc(flagText(f))}</p>`).join("")}</div>
    </div>`;
  await drawReceipt($("#rc"), rec);
  if ($("#meltNow")) $("#meltNow").onclick = () => {
    if (revokedAt()) return toast("This phone's key was revoked: it can't sign the melt", 3500);
    S = { mode: "melt", rec, w: null, p: null, photos: {}, grains: "", lang: p.conf.lang || "hi", heard: false }; go("melt");
  };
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
    location.href = `sms:${ph ? "+91" + ph : ""}?body=${encodeURIComponent(`Raseed receipt ${rec.code} from ${cfg?.shop.name || "the shop"}: ${p.settle ? (m ? `settled on the melted bar, Rs ${K.rupees(m.value_paise)}` : `settles on the melted bar, estimate Rs ${K.rupees(p.payout_paise)}`) : `Rs ${K.rupees(p.payout_paise)}`} for ${K.grams(p.w.net_mg)} g${p.buy ? `, set against your new piece: you ${K.settlement(p).pays ? "paid" : "received"} Rs ${K.rupees(K.settlement(p).paise)}` : ""}. Check it any time: ${checkLink}`)}`;
  };
}
// ------------------------------------------------------------------ melt and settle (7 Dec)
// A piece the family chose to settle on the melted bar: melted alone, in front of them; the bar is weighed and tested
// the way the piece was (camera or typed), read aloud, and the family agrees in person or disputes the bar. The phone
// signs a melt record (K.buildMelt) pointing at the receipt; the amount is the bar's gold at the receipt's own rate.
function meltPreview() {
  const rec = S.rec;
  return K.buildMelt({ kid: dev.kid, shop: dev.shop, seq: (dev.mseq || 0) + 1, prev: dev.mprev || K.ZERO, ts: IST(), staff: dev.staff,
    receipt: rec.payload, receipt_hash: "", receipt_code: rec.code, bar_mg: K.toMg(S.w.text), bar_bp: K.toBp(S.p.text),
    grains_mg: K.toMg((S.grains || "0").trim() || "0"), bar_src: S.w.src === "ai" && (S.p.src === "ai" || S.p.src === "xrf") ? "ai" : "manual",
    lang: S.heard ? S.heardLang : S.lang, heard: S.heard, status: "confirmed" });
}
function meltStep() {
  const rec = S.rec, p = rec.payload, counted = Math.round((p.w.net_mg * p.p.used_bp) / 10_000);
  const r = (x, kind) => x ? `<div class="reading"><img src="${x.crop}" alt="display crop">
      <div><div class="val">${esc(x.text)}${kind === "w" ? " " : ""}<span class="small faint">${kind === "w" ? "g" : "%"}</span></div>
      <div class="tags">${x.src === "ai" ? `<span class="pill info">Read by AI, ${K.sure(x.conf)}% sure</span>` : x.src === "xrf" ? `<span class="pill info">Read from the XRF report</span>` : `<span class="pill gold">Typed by hand</span>`}
      <span class="pill sim">Simulated</span></div></div></div>` : "";
  const ready = S.w && S.p && GRAMS.test((S.grains || "0").trim() || "0"), m = ready ? meltPreview() : null, st = m ? K.settlement(p, m) : null;
  const off = m && counted ? Math.round(((counted - m.fine.got_mg) * 10_000) / counted) : 0;
  const said = m ? V.meltText("en", m, p) : "";
  if (!stillHeard(S.heard, S.heardSaid, said)) S.heard = false;
  view.innerHTML = `
    <div class="card sec"><h2>Melt and settle</h2>
      <p class="small muted">${esc(p.item.desc)}, ${K.grams(p.w.net_mg)} g net at ${K.pct(p.p.used_bp)}%: ${K.grams(counted)} g fine gold counted at the counter. Estimate Rs ${K.rupees(K.settlement(p).paise)}. Receipt <span class="mono">${esc(rec.code)}</span>.</p>
      <p class="note">Melt the piece alone, in front of the family. Then weigh the bar and test it on the meter, the same way the piece was.</p></div>
    <div class="card sec"><h2>The bar on the scale <button class="btn small" id="readW">${S.w ? "Read again" : "Photograph"}</button></h2>
      ${r(S.w, "w") || `<p class="muted small">Photograph the scale's display with the bar on it.</p>`}
      <p class="small muted alt">Or <button class="link" id="manualW">type the weight</button> as the scale shows it.</p>
      <label class="f" for="grains">Hard grains taken out of the melt, grams (0 if none)</label><input class="t tnum" id="grains" inputmode="decimal" placeholder="0" value="${esc(S.grains)}">
      <p class="small faint" style="margin:6px 0 0">Grains of metal that would not melt into the gold, such as iridium, weighed apart. They are recorded, not paid for.</p></div>
    <div class="card sec"><h2>The bar on the purity meter <button class="btn small" id="readP">${S.p ? "Read again" : "Photograph"}</button></h2>
      ${r(S.p, "p") || `<p class="muted small">Photograph the meter's screen with the bar on it.</p>`}
      <p class="small muted alt">Or <button class="link" id="manualP">type the purity</button> as the meter shows it.</p></div>
    ${m ? `<div class="card sec"><h2>What the bar gives <span class="pill sim">Simulated readings</span></h2><table class="bill">
      <tr><td>Bar weight</td><td>${K.grams(m.bar.mg)} g</td></tr>
      <tr><td>Bar purity</td><td>${K.pct(m.bar.bp)}%</td></tr>
      <tr><td>Fine gold in the bar<span class="sub">counted at the counter: ${K.grams(counted)} g (${off === 0 ? "the same" : `${K.pct(Math.abs(off))}% ${off > 0 ? "less" : "more"} in the bar`})</span></td><td>${K.grams(m.fine.got_mg)} g</td></tr>
      <tr><td>Rate, 24K<span class="sub">the receipt's own</span></td><td>Rs ${K.rateText(p.rate.g24_paise)}/g</td></tr>
      <tr><td>Bar's gold value</td><td>Rs ${K.rupees(m.value_paise)}</td></tr>
      <tr><td>Melting loss</td><td>Rs 0</td></tr>
      ${p.buy ? `<tr><td>New ${esc(p.buy.desc)}</td><td>Rs ${K.rupees(p.buy.total_paise)}</td></tr>` : ""}
      <tr class="total"><td>${st.label}</td><td>Rs ${K.rupees(st.paise)}</td></tr></table>
      ${m.bar.mg > p.w.net_mg ? `<p class="note" style="margin-top:10px;border-color:var(--bad);background:var(--bad-tint)">The bar weighs more than the piece's net gold did. Check the scale reading before going on.</p>` : ""}
      <div class="chips" id="mlang" role="group" aria-label="Language to read aloud in" style="margin-top:12px">${V.ORDER.map((l) => `<button class="chip ${S.lang === l ? "on" : ""}" data-l="${l}" lang="${V.LANGS[l].tag}">${V.LANGS[l].name}</button>`).join("")}</div>
      <div class="row" style="margin-top:10px"><button class="btn gold" id="mspeak">Read it aloud</button><button class="btn ghost" id="mstop">Stop</button></div>
      <div class="caption" id="mcaption" aria-live="polite" lang="${V.LANGS[S.lang].tag}" hidden></div></div>
    <p class="small muted sec" id="mheard">Settle after the bar's figures have been read aloud to the family. ${heardPill(S.heard)}</p>` : ""}`;
  $("#readW").onclick = () => camera("w"); $("#readP").onclick = () => camera("p");
  $("#manualW").onclick = () => manual("w"); $("#manualP").onclick = () => manual("p");
  $("#grains").onchange = (e) => {   // empty means none: the field starts empty, so typing 0.02 doesn't give 00.02
    const t = e.target.value.trim();
    if (!GRAMS.test(t || "0")) { toast("Grains: grams, like 0.12 (0 if none)"); e.target.value = S.grains; return; }
    S.grains = t; render();
  };
  if (m) {
    chips("#mlang", (b) => { S.lang = b.dataset.l; V.stop(); render(); });
    $("#mspeak").onclick = () => {
      const text = V.meltText(S.lang, m, p), cap = $("#mcaption"), spoke = V.say(S.lang, text);
      cap.hidden = false; cap.innerHTML = `<p>${esc(text)}</p>${spoke === "ok" ? "" : `<p class="small faint" lang="en">No ${esc(V.LANGS[S.lang].name)} voice on this phone${spoke === "fallback" ? ", so the Hindi voice is reading it" : ", so the text is shown instead"}.</p>`}`;
      S.heard = true; S.heardSaid = said; S.heardLang = S.lang;
      $("#mheard").innerHTML = `Settle after the bar's figures have been read aloud to the family. ${heardPill(true)}`; $("#magree").disabled = false;
    };
    $("#mstop").onclick = () => V.stop();
  }
  bar.innerHTML = `<button class="btn" id="back">Back</button><button class="btn danger" id="mdispute" ${m ? "" : "disabled"}>Family disputes</button><button class="btn primary" id="magree" ${m && S.heard ? "" : "disabled"}>Family agrees</button>`;
  $("#back").onclick = () => { V.stop(); S = { done: rec }; go("receipt"); };
  $("#magree").onclick = () => {
    if (!m) return;
    if (m.bar.mg > p.w.net_mg) return toast("The bar can't weigh more than the piece's net gold: check the weight", 3500);
    if (!S.heard) return toast("Read the bar's figures aloud to the family first");
    finishMelt("confirmed");
  };
  $("#mdispute").onclick = async () => {
    if (!m) return;
    if (!(await ask({ title: "The family disputes the bar?", text: "The melt is signed as disputed, the bar is kept for a re-test at a BIS-recognised centre, and nothing is paid until then.", ok: "Sign as disputed", danger: true }))) return;
    finishMelt("disputed");
  };
}
let melting = false;   // one melt record per piece: a second tap while it signs does nothing
async function finishMelt(status) {
  if (melting || S.rec?.melt) return;
  melting = true;
  try {
    const rec = S.rec, m0 = meltPreview();
    const m = { ...m0, of: { ...m0.of, hash: await K.digest(rec.payload) }, status, conf: { ...m0.conf, at: m0.ts } };
    const sig = await K.sign(dev.pair.privateKey, m);
    rec.melt = { payload: m, sig, synced: false, flags: [] };
    await K.local.put(rec);
    dev.mseq = m.seq; dev.mprev = await K.digest(m);
    await K.kv.set("device", dev);
    V.stop(); S = { done: rec };
    toast(status === "disputed" ? "Signed as disputed: keep the bar for a re-test" : "Settled on the bar: the melt is signed on this phone", 3500);
    go("receipt"); syncNow(true);
  } finally { melting = false; }
}
// The receipt's lines: the bill it always had, then the expert check, how the money moved, the scale's verification
// (7 Dec) and, for a piece settled after melting, the melted bar (7 Dec). The canvas is as tall as its lines.
// The lines of a drawn receipt or certificate: the label at the left, the value at the right, in 30px type. A value
// too long for the room its label leaves is set smaller, down to 22px, and only then cut short: a sample rate's source
// ran into "Rate 24K" ("Rate 24KRs 12,529.20/g  Sample rate: ...", 11 Dec). Returns where the next line goes.
function drawRows(x, lines, y, W) {
  for (const [a, b] of lines) {
    x.font = "30px IBM Plex Mono, monospace"; x.fillText(a, 60, y);
    const room = W - 120 - x.measureText(a).width - 36;
    let size = 30, t = b;
    while (size > 22 && x.measureText(t).width > room) x.font = `${--size}px IBM Plex Mono, monospace`;
    while (t.length > 1 && x.measureText(t).width > room) t = t.slice(0, -2) + "…";
    x.fillText(t, W - 60 - x.measureText(t).width, y + Math.round((30 - size) * 0.8));   // on the label's baseline
    y += 50;
  }
  x.font = "30px IBM Plex Mono, monospace";
  return y;
}
export async function drawReceipt(c, rec) {
  const p = rec.payload, m = rec.melt?.payload;
  const lines = [
    [`${p.item.desc}${p.item.hallmark ? " " + p.item.hallmark : ""}`, p.item.huid ? `HUID ${p.item.huid} (typed)` : "no HUID"],
    ["Gross weight", `${K.grams(p.w.gross_mg)} g  ${p.w.src === "ai" ? "AI-read" : "typed"}`], ["Stones (declared)", `-${K.grams(p.w.stones_mg)} g`],
    ["Purity used", `${K.pct(p.p.used_bp)}%  (${K.purityFigures(p.p, true)})`], ["Rate 24K", `Rs ${K.rateText(p.rate.g24_paise)}/g  ${p.rate.src.split(" (")[0]}`],
    ["Gold value", `Rs ${K.rupees(p.value_paise)}`],
    p.settle ? ["Melting loss", "none: settled on the melted bar"] : [`Melting loss ${K.pct(p.cuts[0].bp)}% (policy ${K.pct(p.cuts[0].policy_bp)}%)`, `-Rs ${K.rupees(p.cuts[0].amt)}`],
    ...(m ? [["Melted alone", `bar ${K.grams(m.bar.mg)} g at ${K.pct(m.bar.bp)}%`], ["Fine gold in the bar", `${K.grams(m.fine.got_mg)} g (counted ${K.grams(m.fine.counted_mg)} g)`],
      ["Bar's gold value", `Rs ${K.rupees(m.value_paise)}`]] : []),
    ...(p.buy ? [["Old gold credited", `Rs ${K.rupees(m ? m.value_paise : p.payout_paise)}`], [`New piece ${K.grams(p.buy.net_mg)} g + making ${K.pct(p.buy.making_bp)}%`, `-Rs ${K.rupees(p.buy.total_paise)}`],
      [K.settlement(p, m).label, `Rs ${K.rupees(K.settlement(p, m).paise)}`]] : [[K.settlement(p, m).label, `Rs ${K.rupees(K.settlement(p, m).paise)}`]]),
    ...(m ? [["Melt record", m.status === "disputed" ? `${m.id}, bar disputed` : m.id]] : []),
    ...(p.p.check === "expert" ? [["Expert check", "before melting: readings disagree"]] : []),
    ...(p.pay ? [["Paid by", K.payText(p.pay)]] : []),
    ...(p.lm ? [["Scale verified", K.lmText(p, 14)]] : []),
    ["Confirmed", p.status === "disputed" ? "Disputed: re-test before melting" : p.conf.by === "otp" ? `by OTP ${p.conf.phone ? "to ..." + p.conf.phone.slice(-2) : ""}` : "in person, after read-aloud"],
    ...(p.status === "disputed" ? [["If unresolved", "Consumer Helpline 1915, edaakhil.nic.in"]] : []),
  ];
  c.height = 810 + 50 * lines.length;   // 9 bill lines made 1260, 11 with a new piece 1360, as before 7 Dec
  const x = c.getContext("2d"), W = c.width;
  x.fillStyle = "#fff"; x.fillRect(0, 0, W, c.height); x.fillStyle = "#111"; x.textBaseline = "top";
  x.font = "600 54px Newsreader, Georgia, serif"; x.fillText(cfg?.shop.name || "Demo Jewellers", 60, 50);
  x.font = "28px Inter, sans-serif"; x.fillStyle = "#555"; x.fillText(`${cfg?.shop.town ? cfg.shop.town + ". " : ""}Old-gold exchange receipt, ${p.ts.slice(0, 16).replace("T", " ")}`, 60, 120);
  x.fillStyle = "#B42318"; x.font = "600 26px Inter, sans-serif"; x.fillText("Prototype: the readings are simulated", 60, 162);
  x.fillStyle = "#111"; x.font = "30px IBM Plex Mono, monospace";
  let y = drawRows(x, lines, 230, W);
  const url = await K.packQR(p, rec.sig);
  const qr = qrcode(0, "L"); qr.addData(url); qr.make();
  const S0 = 330, oy = y + 50;
  K.drawVerifyBlock(x, qr, K.printedFigures(p), S0, 60, oy);
  x.fillStyle = "#111"; x.font = "28px IBM Plex Mono, monospace";
  x.fillText(`Code ${rec.code}, receipt ${p.id}`, 60, oy + S0 + 40);
  x.fillStyle = "#555"; x.font = "24px Inter, sans-serif";
  x.fillText("Scan the QR at /verify: the app compares these printed figures with the signed original.", 60, oy + S0 + 90);
  x.fillText("Changing any digit shows 'Altered'.", 60, oy + S0 + 124);
  x.fillText("Raseed records the instruments' readings; it does not certify purity.", 60, oy + S0 + 158);
}

// ------------------------------------------------------------------ gold loans: pledge and release (7 Dec)
// For a lender's branch (RBI Lending Against Gold and Silver Collateral Directions, 2025): the gold is weighed and
// tested with the borrower present (para 23), the phone signs a pledge certificate the borrower keeps (para 27), and at
// release the gold is weighed again and checked against it (para 36). Pledges stay on this phone in this prototype;
// they are numbered and chained on their own ("PL-"), so exchange receipts and the owner's checks are unchanged.
const RELEASE_TOL_MG = 10;   // one step of a 0.01 g scale: two weighings of the same gold on it can differ by that much
const pledges = async () => (await K.kv.get("pledges")) || [];
async function loanCard() {
  const all = await pledges(), open = all.filter((r) => !r.released).length;
  const ex = all.filter((r) => r.released && (r.checks || []).some((c) => c.payload.key?.by === "manager")).length;
  return `<div class="card sec" style="margin-top:14px"><h2>Gold loan counter</h2>
    <p class="small muted" style="margin:0 0 10px">For a lender's branch. The borrower gets a signed certificate with a release code only
    they hold, and the gold goes back after it is weighed again against the certificate. ${all.length ? `${open || "None"} open, ${all.length - open} released on this phone.` : "No pledges on this phone yet, so none to release."}
    ${ex ? `<b>${ex} released without the borrower's code</b>, with the manager's approval.` : ""}</p>
    <div class="row"><button class="btn" id="pledgeNew">New pledge</button><button class="btn" id="pledgeRelease" ${open ? "" : "disabled"}>Release a pledge</button></div></div>`;
}
// ---- the scale's Legal Metrology verification (7 Dec): noted once, carried by every receipt and pledge this phone signs
async function scaleCard() {
  scaleRec = (await K.kv.get("scale")) || null;
  const lapsed = scaleRec && scaleRec.until < IST().slice(0, 10);
  if (scaleEdit) return `<div class="card sec" style="margin-top:14px"><h2>The scale's verification</h2>
    <label class="f" for="lmCert">Legal Metrology verification certificate number</label>
    <input class="t mono" id="lmCert" maxlength="40" value="${esc(scaleRec?.cert || "")}" placeholder="as printed on the certificate">
    <label class="f" for="lmUntil">Valid until</label><input class="t tnum" id="lmUntil" type="date" value="${esc(scaleRec?.until || "")}">
    <div class="row" style="margin-top:10px;align-items:center"><label class="btn">${scaleRec?.photo ? "Retake the stamp photo" : "Photo of the stamp"}<input type="file" accept="image/*" capture="environment" id="lmPhoto" hidden></label>
      ${scaleRec?.photo ? `<img src="${scaleRec.photo}" alt="the scale's verification stamp" style="height:48px;border-radius:6px">` : ""}</div>
    <p class="small faint">Kept on this phone. Receipts carry the number and the date, marked as declared by the shop.</p>
    <div class="row"><button class="btn primary" id="lmSave">Save</button><button class="btn" id="lmCancel">Cancel</button></div></div>`;
  return `<div class="card sec" style="margin-top:14px"><h2>The scale's verification ${scaleRec ? `<span class="pill ${lapsed ? "bad" : "ok"}">${lapsed ? "lapsed" : "valid"}</span>` : ""}</h2>
    <p class="small muted" style="margin:0 0 10px">${scaleRec ? `Legal Metrology certificate <span class="mono">${esc(scaleRec.cert)}</span>, valid to ${K.dateText(scaleRec.until)}. Every receipt carries it, as declared by the shop.${lapsed ? " It has lapsed: get the scale re-verified, then update it here." : ""}`
      : "Scales used in trade are verified and stamped by the state Legal Metrology department. Note its certificate once, and every receipt carries it."}</p>
    <button class="btn" id="lmEdit">${scaleRec ? "Update" : "Note the certificate"}</button></div>`;
}
function wireScale() {
  if ($("#lmEdit")) $("#lmEdit").onclick = () => { scaleEdit = true; render(); };
  if (!$("#lmSave")) return;
  let photo = scaleRec?.photo || null;
  $("#lmPhoto").onchange = (e) => {
    const file = e.target.files[0]; if (!file) return;
    const img = new Image();
    img.onload = () => { const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight;
      c.getContext("2d").drawImage(img, 0, 0); photo = shrink(c, 640); URL.revokeObjectURL(img.src); toast("Stamp photo kept on this phone"); };
    img.src = URL.createObjectURL(file);
  };
  $("#lmCancel").onclick = () => { scaleEdit = false; render(); };
  $("#lmSave").onclick = async () => {
    const cert = $("#lmCert").value.trim(), until = $("#lmUntil").value;
    if (!cert) return toast("Type the certificate number as printed on it");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(until)) return toast("Pick the date it is valid until");
    await K.kv.set("scale", { cert, until, photo }); scaleEdit = false;
    toast("Saved: every receipt now carries it"); render();
  };
}
const tierText = (loan) => `${K.pct(K.ltvFor(loan))}% of the value for a loan ${loan <= 25_000_000 ? "up to Rs 2.5 lakh" : loan <= 50_000_000 ? "up to Rs 5 lakh" : "above Rs 5 lakh"}`;
async function pledgeTerms() {
  const { p: x, rate, stale } = await quote(), max = K.maxLoan(x.value_paise), expert = x.p.check === "expert";
  if (S.loan == null || S.loan > max) S.loan = max;
  const terms = () => V.pledgeText("en", { ...x, loan: { paise: S.loan, max_paise: max } });
  if (!stillHeard(S.heardP, S.heardSaidP, terms())) S.heardP = null;
  view.innerHTML = `${stepsBar(2)}
    <div class="card sec"><h2>The loan terms <span class="pill sim">Simulated readings</span></h2>
    <table class="bill">
      <tr><td>Gross weight<span class="sub">${x.w.src === "ai" ? "read by AI from the scale photo" : "typed by hand"}</span></td><td>${K.grams(x.w.gross_mg)} g</td></tr>
      <tr><td>Stones and non-gold<span class="sub">deducted: only the gold counts (para 18)</span></td><td>- ${K.grams(x.w.stones_mg)} g</td></tr>
      <tr><td>Net gold</td><td>${K.grams(x.w.net_mg)} g</td></tr>
      <tr><td>Purity used<span class="sub">${esc(K.purityLine(x.p))}</span></td><td>${K.pct(x.p.used_bp)}%</td></tr>
      <tr><td>Day's rate, 24K<span class="sub">${esc(rate.src)}${stale ? ", stale" : ""}</span></td><td>Rs ${K.rateText(x.rate.g24_paise)}/g</td></tr>
      <tr><td>Value at sanction<span class="sub">net × purity × rate</span></td><td>Rs ${K.rupees(x.value_paise)}</td></tr>
      <tr><td>The most the RBI allows<span class="sub">${tierText(max)}</span></td><td>Rs ${K.rupees(max)}</td></tr>
      <tr class="total"><td>Loan</td><td>Rs ${K.rupees(S.loan)}</td></tr>
    </table>
    <div class="row" style="margin-top:10px"><label class="small muted" for="loan">Loan, in rupees</label>
      <input class="t tnum" id="loan" style="width:140px" inputmode="numeric" value="${Math.round(S.loan / 100)}"></div>
    <details class="more"><summary>How the loan limit is set<span class="small faint">RBI Directions 2025</span></summary>
    <p class="small faint" style="margin-top:8px">Loan to value (para 19): up to Rs 2.5 lakh, 85% of the gold's value; up to
      Rs 5 lakh, 80%; above that, 75%. For a loan repaid in one bullet payment, the limit applies to the whole amount due at
      maturity, interest included. A lender values gold at the lower of the 30-day average and the previous day's price
      for its purity (para 17); this prototype uses the day's rate.</p></details>
    ${expert ? `<p class="note" style="border-color:var(--bad);background:var(--bad-tint)"><b>Expert check first.</b> The two ${x.p.src === "touchstone" ? "touchstone estimates" : "meter readings"} disagree. Don't lend against this piece until an expert has checked it.</p>` : ""}
    </div>
    <div class="card sec"><h2>The borrower</h2>
      <label class="f" for="phone">Borrower's mobile (for the certificate code, optional)</label>
      <div class="row"><span class="tnum">+91</span><input class="t tnum" id="phone" inputmode="numeric" maxlength="10" value="${esc(S.phone)}" placeholder="98xxxxxx12" style="flex:1"></div>
      <p class="small muted" style="margin-top:8px">Sign only with the borrower at the counter: they saw the gold weighed and tested.</p></div>
    ${sayCard("Read the terms aloud")}
    <p class="small muted sec" id="heard">Sign after the terms have been read aloud to the borrower. ${heardPill(S.heardP)}</p>`;
  $("#phone").oninput = (e) => (S.phone = e.target.value.replace(/\D/g, ""));
  wireSay(() => V.pledgeText(S.lang, { ...x, loan: { paise: S.loan, max_paise: max } }), () => {
    S.heardP = S.lang; S.heardSaidP = terms(); $("#heard").innerHTML = `Sign after the terms have been read aloud to the borrower. ${heardPill(true)}`;
    if (!expert) $("#signP").disabled = false;
  });
  $("#loan").onchange = (e) => {
    const t = e.target.value.trim(), paise = /^\d{1,9}$/.test(t) ? +t * 100 : NaN;
    if (!(paise > 0)) toast("The loan: whole rupees, like 150000");
    else if (paise > max) toast(`Above the RBI limit for this gold: at most Rs ${K.rupees(max)}`, 3500);
    else { if (paise !== S.loan) S.heardP = null; S.loan = paise; }   // a new amount is read aloud again
    render();
  };
  bar.innerHTML = `<button class="btn" id="back">Back</button><button class="btn primary" id="signP" ${expert || !S.heardP ? "disabled" : ""}>Borrower agrees: sign</button>`;
  $("#back").onclick = () => go("capture");
  $("#signP").onclick = () => signPledge();
}
async function signPledge() {
  if (signing || S?.done) return;
  if (S.phone && !/^\d{10}$/.test(S.phone)) return toast("The borrower's number has 10 digits (or leave it empty)");
  if (!S.heardP) return toast("Read the terms aloud to the borrower first");
  signing = true;
  try {
    const { p: x } = await quote(), seq = (dev.pseq || 0) + 1, rcode = K.newReleaseCode();
    const p = K.buildPledge(x, { seq, prev: dev.pprev || K.ZERO, loan_paise: S.loan, conf_by: "in_person",
      conf_at: IST(), phone: /^\d{10}$/.test(S.phone) ? "+91******" + S.phone.slice(-2) : "", rk: await K.releaseKey(K.pledgeId(x.kid, seq), rcode),
      heard: S.heardP });
    const sig = await K.sign(dev.pair.privateKey, p), code = await K.receiptCode(p, sig);
    const rec = { payload: p, sig, code, photos: S.photos, phone: S.phone, released: null };
    await K.kv.set("pledges", [...await pledges(), rec]);
    dev.pseq = p.seq; dev.pprev = await K.digest(p); await K.kv.set("device", dev);
    S = { done: rec, mode: "pledge", rcode };   // the release code: printed on the certificate, and kept nowhere on this phone
    toast("Pledge certificate signed on this phone"); go("pledgeDone");
  } finally { signing = false; }
}
async function pledgeDone() {
  const rec = S.done, p = rec.payload;
  view.innerHTML = `${stepsBar(3)}
    <div class="card sec"><h2>Pledge certificate <span class="pill ok">signed</span></h2>
      <div id="printArea"><canvas id="rc" width="1200" height="1100"></canvas></div>
      <p class="small muted" style="margin-top:8px">Certificate code <b class="mono" style="white-space:nowrap">${rec.code}</b> for pledge <span style="white-space:nowrap">${p.id}</span>, signed on this phone (key <span class="mono">${p.kid}</span>) on ${K.when(p.ts)}.</p>
      <p class="small faint">Kept on this phone. At release the gold is weighed again and checked against this certificate.</p>
      ${S.rcode ? `<p class="note" style="margin-top:8px"><b>Release code <span class="mono">${S.rcode}</span></b>, printed on the borrower's certificate. This phone keeps only
        its fingerprint, so this is the only time the code shows: print or share the certificate now. At release the borrower hands over the
        paper; without it, the branch manager has to approve the release, and it is signed as an exception.</p>` : ""}</div>`;
  await drawCert($("#rc"), rec, S.rcode);
  bar.innerHTML = `<button class="btn" id="home">Done</button><button class="btn" id="share">Share</button><button class="btn primary" id="print">Print</button>`;
  $("#home").onclick = async () => {
    if (S.rcode && !(await ask({ title: "Has the borrower got the certificate?", text: "The release code shows only on this screen. Leave once the certificate is printed or shared.", ok: "Yes, done" }))) return;
    go("home");
  };
  $("#print").onclick = () => window.print();
  $("#share").onclick = async () => {
    const blob = await new Promise((ok) => $("#rc").toBlob(ok, "image/png")), file = new File([blob], `raseed-pledge-${rec.code}.png`, { type: "image/png" });
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], text: `Raseed pledge certificate ${rec.code}` }); } catch { /* closed */ } return; }
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast("Certificate image saved: send it from the phone's gallery");
  };
}
async function drawCert(c, rec, rcode) {
  const p = rec.payload, lines = [
    [`${p.item.desc}${p.item.hallmark ? " " + p.item.hallmark : ""}`, p.item.huid ? `HUID ${p.item.huid} (typed)` : "no HUID"],
    ["Gross weight", `${K.grams(p.w.gross_mg)} g  ${p.w.src === "ai" ? "AI-read" : "typed"}`], ["Stones (deducted)", `-${K.grams(p.w.stones_mg)} g`],
    ["Net gold", `${K.grams(p.w.net_mg)} g`],
    ["Purity", `${K.pct(p.p.used_bp)}%  (${K.purityFigures(p.p, true)})`],
    ["Rate 24K", `Rs ${K.rateText(p.rate.g24_paise)}/g  ${p.rate.src.split(" (")[0]}`], ["Value at sanction", `Rs ${K.rupees(p.value_paise)}`],
    [`Loan (${K.pct(p.loan.ltv_bp)}% tier)`, `Rs ${K.rupees(p.loan.paise)}`], ["The most the RBI allows", `Rs ${K.rupees(p.loan.max_paise)}`],
    ...(p.lm ? [["Scale verified", K.lmText(p, 14)]] : []),
    ["Borrower", p.heard ? `present; terms read aloud in ${LANG_EN[p.heard] || p.heard}` : "present at the counter"],
    ["Photos", p.ph ? `${Object.keys(p.ph).length} fingerprinted in the signature` : "none"],
    ...(p.rk ? [["Release", "needs the borrower's code below"]] : []),
  ];
  c.height = 240 + lines.length * 50 + 200 + (rcode ? 380 : 0);
  const x = c.getContext("2d"), W = c.width;
  x.fillStyle = "#fff"; x.fillRect(0, 0, W, c.height); x.fillStyle = "#111"; x.textBaseline = "top";
  x.font = "600 54px Newsreader, Georgia, serif"; x.fillText(cfg?.shop.name || "Demo Jewellers", 60, 50);
  x.font = "28px Inter, sans-serif"; x.fillStyle = "#555"; x.fillText(`${cfg?.shop.town ? cfg.shop.town + ". " : ""}Gold loan pledge certificate, ${p.ts.slice(0, 16).replace("T", " ")}`, 60, 120);
  x.fillStyle = "#B42318"; x.font = "600 26px Inter, sans-serif"; x.fillText("Prototype: the readings are simulated", 60, 162);
  x.fillStyle = "#111"; x.font = "30px IBM Plex Mono, monospace";
  let y = drawRows(x, lines, 230, W);
  x.font = "28px IBM Plex Mono, monospace"; x.fillText(`Code ${rec.code}, pledge ${p.id}`, 60, y + 40);
  x.fillStyle = "#555"; x.font = "24px Inter, sans-serif";
  x.fillText(`Signed on the branch phone (key ${p.kid}). At release the gold is weighed again and`, 60, y + 90);
  x.fillText("checked against this certificate before it goes back (RBI Directions 2025, para 36).", 60, y + 124);
  if (!rcode) return;
  // the borrower's half: a QR and the code in print, inside a dashed box
  const top = y + 190, qr = qrcode(0, "M"); qr.addData(K.releaseQR(p.id, rcode)); qr.make();
  const n = qr.getModuleCount(), cell = Math.floor(250 / n), side = n * cell, tx = 70 + side + 40;
  x.setLineDash([12, 10]); x.strokeStyle = "#888"; x.lineWidth = 2; x.strokeRect(40, top - 30, W - 80, side + 70); x.setLineDash([]);
  x.fillStyle = "#111";
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (qr.isDark(r, k)) x.fillRect(70 + k * cell, top + 5 + r * cell, cell, cell);
  x.fillStyle = "#B42318"; x.font = "600 24px Inter, sans-serif"; x.fillText("Borrower's release code: keep this paper", tx, top + 10);
  x.fillStyle = "#111"; x.font = "600 56px IBM Plex Mono, monospace"; x.fillText(rcode, tx, top + 52);
  x.fillStyle = "#555"; x.font = "24px Inter, sans-serif";
  ["The gold goes back when this code is scanned or typed at", "the branch. The branch phone keeps only a fingerprint of", "it; without it, the manager must approve the release."]
    .forEach((t, i) => x.fillText(t, tx, top + 136 + i * 32));
}
// ---- read aloud to the borrower (7 Dec): the pledge terms before signing, the check at release and its result
const LANG_EN = { hi: "Hindi", en: "English", kn: "Kannada", ta: "Tamil", te: "Telugu", mr: "Marathi", bn: "Bengali" };
const heardPill = (on) => on ? `<span class="pill ok">read aloud</span>` : `<span class="pill gold">not read aloud yet</span>`;
// the heading as on the exchange's bill, the button saying what it reads (both said "Read the terms aloud", 11 Dec)
function sayCard(title) {
  return `<div class="card sec"><h2>Explain it aloud</h2>
    <div class="chips" id="lang" role="group" aria-label="Language to read aloud in">${V.ORDER.map((l) => `<button class="chip ${S.lang === l ? "on" : ""}" data-l="${l}" lang="${V.LANGS[l].tag}">${V.LANGS[l].name}</button>`).join("")}</div>
    <div class="row" style="margin-top:10px"><button class="btn gold" id="speak">${esc(title)}</button><button class="btn ghost" id="stop">Stop</button></div>
    <div class="caption" id="caption" aria-live="polite" lang="${V.LANGS[S.lang].tag}" hidden></div></div>`;
}
function wireSay(textOf, onSaid) {
  chips("#lang", (b) => { S.lang = b.dataset.l; V.stop(); render(); });
  $("#stop").onclick = () => V.stop();
  $("#speak").onclick = () => {
    const text = textOf(S.lang), spoke = V.say(S.lang, text), cap = $("#caption"), name = esc(V.LANGS[S.lang].name);
    cap.hidden = false;
    cap.innerHTML = `<p>${esc(text)}</p>${spoke === "ok" ? "" : `<p class="small faint" lang="en">${spoke === "fallback" ? `No ${name} voice on this phone, so the Hindi voice is reading it.` : `No ${name} voice is installed on this phone, so the text is shown instead.`} Add the language in the phone's text-to-speech settings.</p>`}`;
    onSaid && onSaid();
  };
}
async function imageData(file) {   // a photo, at most 1600 px on its longer side, for the QR reader
  const bmp = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(bmp, 0, 0, c.width, c.height);
  return x.getImageData(0, 0, c.width, c.height);
}
const WHY = { lost: "the borrower lost the paper", heir: "a legal heir collects: the borrower has died" };
async function releaseCheck() {
  const all = await pledges();
  if (!S.pick) {
    const open = all.filter((r) => !r.released).sort((a, b) => b.payload.ts.localeCompare(a.payload.ts));
    view.innerHTML = `${stepsBar(1)}<div class="sec"><h1 style="font-size:26px">Release a pledge</h1>
      <p class="muted small">Pick the pledge. The gold is weighed again and checked against its signed certificate before it goes back.</p></div>
      <div class="card sec">${open.length ? open.map((r) => `<div class="rec" data-id="${r.payload.id}" role="button" tabindex="0">
        <div><div><b>${esc(r.payload.item.desc)}</b>, <span class="tnum">${K.grams(r.payload.w.gross_mg)} g</span></div>
        <div class="small faint">${K.when(r.payload.ts)}, code <span class="mono" style="white-space:nowrap">${r.code}</span></div></div>
        <div style="text-align:right"><div class="tnum" style="white-space:nowrap">Rs ${K.rupees(r.payload.loan.paise)}</div>${r.disputed ? `<span class="pill bad">disputed</span>` : `<span class="pill gold">open</span>`}</div></div>`).join("")
        : `<p class="muted">No open pledges on this phone.</p>`}</div>`;
    view.querySelectorAll(".rec").forEach((el) => {
      el.onclick = () => { S.pick = el.dataset.id; render(); };
      el.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); el.onclick(); } };
    });
    bar.innerHTML = `<button class="btn" id="back">Back</button>`;
    $("#back").onclick = () => go("home");
    return;
  }
  const rec = all.find((r) => r.payload.id === S.pick), p = rec.payload;
  S.lang ||= "hi"; S.simMg = p.w.gross_mg;   // the simulated scale shows the pledged gold again
  const sigOk = await K.verifySig(await K.publicJwk(dev.pair), p, rec.sig);
  const prints = await K.photoPrints(rec.photos || {}), kinds = Object.keys(p.ph || {});
  const phBad = kinds.filter((k) => prints[k] !== p.ph[k]);
  const now = S.w ? K.toMg(S.w.text) : null, diff = now === null ? null : now - p.w.gross_mg, match = diff !== null && Math.abs(diff) <= RELEASE_TOL_MG;
  const photos = Object.entries(rec.photos || {});
  const heard = !!S.heardR && S.heardR.mg === now, ready = match && (!p.rk || !!S.key) && heard;
  const keyCard = !p.rk ? `<div class="card sec"><h2>The borrower's release code</h2><p class="small muted">Pledged before release codes were added: this release rests on the branch's signature alone.</p></div>`
    : `<div class="card sec"><h2>The borrower's release code ${S.key ? `<span class="pill ${S.key.by === "code" ? "ok" : "gold"}">${S.key.by === "code" ? "matches" : "manager approved"}</span>` : ""}</h2>
    ${S.key?.by === "code" ? `<p class="small muted">The code on the borrower's certificate matches this pledge: <b class="mono">${S.key.code}</b>.</p>`
      : S.key?.by === "manager" ? `<p class="note" style="border-color:var(--warn);background:var(--warn-tint)"><b>No code: ${esc(WHY[S.key.why])}.</b> The branch manager approved it, and the release is signed as an exception.</p>`
      : S.noKey ? `<p class="small muted">Why is there no code? The release is signed as an exception, and the branch manager approves it with the PIN.</p>
        <div class="chips" id="why" role="group" aria-label="Why there is no code"><button class="chip" data-w="lost">Borrower lost the paper</button><button class="chip" data-w="heir">Legal heir: the borrower has died</button></div>
        <div class="row" style="margin-top:8px"><button class="btn small ghost" id="keyBack">Back to the code</button></div>`
      : `<p class="small muted">The borrower hands over their pledge certificate: nobody has to read it out. Scan the QR in its release block, or type the 10-character code printed beside it.</p>
        <div class="row" style="margin-top:8px"><button class="btn small" id="keyScan">Scan the certificate</button><input type="file" id="keyPhoto" accept="image/*" capture="environment" hidden></div>
        <div class="row" style="margin-top:8px"><input class="t mono" id="keyIn" maxlength="13" placeholder="ABCDE-FGH23" autocomplete="off" autocapitalize="characters" spellcheck="false" style="width:170px" aria-label="Release code"><button class="btn small" id="keyCheck">Check code</button></div>
        <div class="row" style="margin-top:10px"><span class="small faint">No paper and no code?</span><button class="btn small ghost" id="noKey">Ask the manager</button></div>`}
    </div>`;
  view.innerHTML = `${stepsBar(2)}
    <div class="card sec"><h2>${esc(p.item.desc)}, pledged ${K.when(p.ts)}</h2>
      <table class="bill">
        <tr><td>Gross weight at pledge</td><td>${K.grams(p.w.gross_mg)} g</td></tr>
        <tr><td>Net gold and purity</td><td>${K.grams(p.w.net_mg)} g at ${K.pct(p.p.used_bp)}%</td></tr>
        <tr><td>Hallmark and HUID</td><td>${esc(p.item.hallmark || "no hallmark")}, ${esc(p.item.huid ? `HUID ${p.item.huid}` : "no HUID")}</td></tr>
        <tr><td>Loan</td><td>Rs ${K.rupees(p.loan.paise)}</td></tr>
      </table>
      <div class="tags" style="margin-top:10px">${sigOk ? `<span class="pill ok">certificate signature valid</span>` : `<span class="pill bad">certificate signature not valid</span>`}
        ${kinds.length ? (phBad.length ? `<span class="pill bad">${esc(phBad.join(", "))} photo changed</span>` : `<span class="pill ok">photos match the certificate</span>`) : ""}</div>
      ${photos.length ? `<div class="row" style="margin-top:10px;flex-wrap:wrap">${photos.map(([k, v]) => `<figure style="margin:0"><img src="${esc(v)}" alt="${esc(k)} photo at pledge" style="max-width:150px;border-radius:6px;display:block"><figcaption class="small faint">${esc(k)} at pledge</figcaption></figure>`).join("")}</div>` : ""}
    </div>
    ${keyCard}
    <div class="card sec"><h2>Weigh it again <button class="btn small" id="readW">${S.w ? "Read again" : "Photograph"}</button></h2>
      ${S.w ? `<div class="reading"><img src="${S.w.crop}" alt="scale display"><div><div class="val">${esc(S.w.text)} <span class="small faint">g</span></div>
        <div class="tags">${S.w.src === "ai" ? `<span class="pill info">Read by AI, ${K.sure(S.w.conf)}% sure</span>` : `<span class="pill gold">Typed by hand</span>`}<span class="pill sim">Simulated</span></div></div></div>`
        : `<p class="muted small">Photograph the scale's display with the borrower watching.</p>`}
      <p class="small muted alt">Or <button class="link" id="manualW">type the weight</button> as the scale shows it.</p>
      ${diff === null ? "" : match
        ? `<p class="note" style="margin-top:10px;border-color:var(--ok);background:var(--ok-tint)"><b>Matches the certificate.</b> ${K.grams(now)} g now, ${K.grams(p.w.gross_mg)} g at pledge (allowed difference ${K.grams(RELEASE_TOL_MG)} g).</p>`
        : `<p class="note" style="margin-top:10px;border-color:var(--bad);background:var(--bad-tint)"><b>Differs by ${K.grams(Math.abs(diff))} g</b> from the certificate (${K.grams(now)} g now, ${K.grams(p.w.gross_mg)} g at pledge). Don't release yet: weigh again, and the branch manager checks the piece with the borrower.</p>`}
    </div>
    ${diff === null ? "" : sayCard("Read the check aloud")}
    ${match ? `<p class="small muted sec" id="heard">Release after the check has been read aloud to the borrower${p.rk ? " and their code checked" : ""}. ${heardPill(heard)}</p>` : ""}`;
  $("#readW").onclick = () => camera("w");
  $("#manualW").onclick = () => manual("w");
  if (diff !== null) wireSay(() => V.releaseText(S.lang, { now_mg: now, then_mg: p.w.gross_mg, tol_mg: RELEASE_TOL_MG }), () => {
    S.heardR = { lang: S.lang, mg: now };   // heard for this weight: a new reading is read aloud again
    if (match) { $("#heard").innerHTML = `Release after the check has been read aloud to the borrower${p.rk ? " and their code checked" : ""}. ${heardPill(true)}`; if (!p.rk || S.key) $("#rel").disabled = false; }
  });
  const tryCode = async (t) => {
    const code = K.releaseCodeOf(t);
    if (!code) return toast("The release code has 10 letters and numbers, like ABCDE-FGH23");
    if (await K.releaseKey(p.id, code) !== p.rk) return toast("That code doesn't match this pledge. Check the paper is for this pledge, and type it again.", 3500);
    S.key = { by: "code", code }; toast("The borrower's code matches"); render();
  };
  if ($("#keyCheck")) {
    $("#keyCheck").onclick = () => tryCode($("#keyIn").value);
    $("#keyIn").onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); tryCode(e.target.value); } };
    $("#keyScan").onclick = () => $("#keyPhoto").click();
    $("#keyPhoto").onchange = async (e) => {
      const f = e.target.files[0]; e.target.value = ""; if (!f) return;
      try {
        const got = await K.readReleaseQR(await imageData(f));
        if (!got || got.other) return toast(got ? "That QR isn't a Raseed release code." : "No release code found: photograph the release block flat and in focus, or type the code.", 3500);
        if (got.id !== p.id) return toast(`This certificate is for another pledge (${got.id.slice(-6)}).`, 3500);
        await tryCode(got.code);
      } catch (err) { toast(err.message || "Couldn't read that photo"); }
    };
    $("#noKey").onclick = () => { S.noKey = true; render(); };
  }
  if ($("#keyBack")) $("#keyBack").onclick = () => { S.noKey = false; render(); };
  view.querySelectorAll("#why .chip").forEach((b) => b.onclick = async () => {
    const pin = await ask({ title: "Branch manager approval", text: `Release without the borrower's code: ${WHY[b.dataset.w]}. It is signed as an exception. The branch manager types the PIN (demo PIN ${cfg?.demo_pin || "2468"}).`, input: "Manager PIN", mode: "numeric", secret: true, ok: "Approve", danger: true });
    if (pin == null) return render();
    if (pin !== (cfg?.demo_pin || "2468")) { toast("Wrong PIN: not approved"); return render(); }
    S.key = { by: "manager", why: b.dataset.w }; S.noKey = false; render();
  });
  bar.innerHTML = `<button class="btn" id="back">Back</button>${diff === null ? "" : match
    ? `<button class="btn primary" id="rel" ${ready ? "" : "disabled"}>Borrower agrees: release</button>` : `<button class="btn danger" id="rel">Borrower disputes: record it</button>`}`;
  $("#back").onclick = () => { S = { mode: "release", pick: null, w: null, photos: {}, lang: S.lang }; render(); };
  if ($("#rel")) $("#rel").onclick = () => signRelease(match ? "confirmed" : "disputed");
}
async function signRelease(status) {
  if (signing || S?.done) return;
  const rk = (await pledges()).find((r) => r.payload.id === S.pick)?.payload.rk;
  if (status === "confirmed" && rk && !S.key) return toast("The borrower's release code first, or the manager's approval");
  signing = true;
  try {
    const all = await pledges(), rec = all.find((r) => r.payload.id === S.pick);
    const p = K.buildRelease({ kid: dev.kid, shop: dev.shop, seq: (dev.pseq || 0) + 1, prev: dev.pprev || K.ZERO, ts: IST(), staff: dev.staff,
      pledge_id: rec.payload.id, pledge_hash: await K.digest(rec.payload), gross_mg: K.toMg(S.w.text), pledged_mg: rec.payload.w.gross_mg,
      tol_mg: RELEASE_TOL_MG, w_src: S.w.src, w_conf: Math.round(S.w.conf * 100), conf_by: "in_person", conf_at: IST(), phone: "", status,
      ph: await K.photoPrints(S.photos), lm: await K.kv.get("scale"), key: status === "confirmed" ? S.key || null : null,
      heard: S.heardR?.lang });
    const sig = await K.sign(dev.pair.privateKey, p), code = await K.receiptCode(p, sig), out = { payload: p, sig, code, photos: S.photos };
    rec.checks = [...(rec.checks || []), out];
    if (status === "confirmed") rec.released = { id: p.id, ts: p.ts, code }; else rec.disputed = { id: p.id, ts: p.ts, code };
    await K.kv.set("pledges", all);
    dev.pseq = p.seq; dev.pprev = await K.digest(p); await K.kv.set("device", dev);
    S = { done: out, mode: "release", pledge: rec, lang: S.lang };
    go("releaseDone");
  } finally { signing = false; }
}
function releaseDone() {
  const { payload: p, code } = S.done, ok = p.status === "confirmed";
  view.innerHTML = `${stepsBar(3)}
    <div class="card sec"><h2>${ok ? "Released: matches the certificate" : "Recorded: the weight differs"} <span class="pill ${ok ? "ok" : "bad"}">signed</span></h2>
      <table class="bill">
        <tr><td>Pledge</td><td class="mono">${esc(p.pledge)}</td></tr>
        <tr><td>Weight now</td><td>${K.grams(p.w.gross_mg)} g</td></tr>
        <tr><td>At pledge</td><td>${K.grams(p.w.pledged_mg)} g</td></tr>
        <tr><td>Difference<span class="sub">allowed ${K.grams(p.w.tol_mg)} g</span></td><td>${p.w.diff_mg < 0 ? "-" : ""}${K.grams(Math.abs(p.w.diff_mg))} g</td></tr>
        ${p.key ? `<tr><td>Borrower's code</td><td>${p.key.by === "code" ? "matched" : "none: manager approved"}</td></tr>` : ""}
      </table>
      ${p.key?.by === "manager" ? `<p class="note" style="margin-top:8px;border-color:var(--warn);background:var(--warn-tint)">Released without the borrower's code (${esc(WHY[p.key.why] || p.key.why)}), with the branch manager's approval: signed as an exception.</p>` : ""}
      <p class="small muted" style="margin-top:8px">Record code <b class="mono">${code}</b>, signed on this phone on ${K.when(p.ts)}. ${ok ? (p.key?.why === "heir" ? "The gold went to the borrower's legal heir." : "The gold went back to the borrower.") : "The pledge stays open until the branch manager has checked the piece with the borrower."}</p>
      ${ok ? "" : `<p class="small" style="border-left:3px solid #B42318;padding:6px 10px;margin:10px 0">If the lender doesn't settle it, the borrower can complain to the RBI Ombudsman at cms.rbi.org.in; the RBI's toll-free line 14448 explains how.</p>`}</div>
    ${sayCard("Read the result aloud")}`;
  wireSay(() => V.releaseText(S.lang, { now_mg: p.w.gross_mg, then_mg: p.w.pledged_mg, tol_mg: p.w.tol_mg, status: p.status, key: p.key }));
  bar.innerHTML = `<button class="btn primary" id="home">Done</button>`;
  $("#home").onclick = () => go("home");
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
  for (const rec of (await K.local.all()) || []) {
    if (rec.payload.kid === dev.kid) rec.synced = false;
    if (rec.melt?.payload.kid === dev.kid) { rec.melt.synced = false; rec.melt.refused = false; }   // its melt too (7 Dec)
    await K.local.put(rec);
  }
}
// A sync that fails (no signal, a busy or restarting server) tries again by itself while the app is open: after 20 s,
// then 40 s, 80 s ... up to 5 minutes. A connection that comes back without dropping out fires no "online" event.
let retryTimer = 0, retryDelay = 20e3;
function retrySoon() { clearTimeout(retryTimer); retryTimer = setTimeout(() => syncNow(true), retryDelay); retryDelay = Math.min(retryDelay * 2, 300e3); }
async function syncNow(quiet) {
  if (!dev) return;
  if (syncing) { syncAgain = true; if (!quiet) toast("Syncing..."); return; }
  syncing = true;
  let failed = false, count = 0, mcount = 0;
  try {
    for (let attempt = 0, round = 0; attempt < 2 && round < 50; attempt++, round++) {
      // a receipt the server refused (revoked key, bad signature) would be refused again: it isn't sent any more
      const all = (await K.local.all()) || [], waiting = all.filter((r) => !r.synced && !r.refused).sort((a, b) => a.payload.seq - b.payload.seq);
      // melt records of pieces settled after melting (7 Dec), sent after their receipts in the same request
      const melts = all.filter((r) => r.melt && !r.melt.synced && !r.melt.refused).sort((a, b) => a.melt.payload.seq - b.melt.payload.seq).slice(0, 50);
      if (!waiting.length && !melts.length) { if (!quiet) toast("Nothing to sync"); return; }
      // 100 at a time: the server reads 200 receipts a request and 25 MB at most, and a phone back after days offline
      // sent every receipt in one request, refused as too large at every retry (4 Dec and before)
      const q = waiting.slice(0, 100);
      const r = await fetch("/api/sync", { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ receipts: q.map((x) => ({ payload: x.payload, sig: x.sig, photos: x.photos })),
          melts: melts.map((x) => ({ payload: x.melt.payload, sig: x.melt.sig })) }) });
      if (!r.ok) {   // 429 when the demo server is busy, 5xx while it restarts: keep everything queued and retry
        failed = true;
        if (!quiet) toast(r.status === 429 ? "The server is busy: receipts stay queued and go again in a minute"
          : r.status === 507 ? "The demo is full: receipts stay queued on this phone until it is reset on the dashboard's Settings page"
          : "The server didn't answer properly: receipts stay queued and go again soon", 3500);
        return;
      }
      const out = await r.json(); unreachable = false;
      // "unknown key" for this phone's own key: the server forgot it (a restart, a deploy), so enrol it again
      const forgot = (x) => (x.errors || []).some((e) => /unknown key/.test(e)) && q.find((y) => y.payload.id === x.id)?.payload.kid === dev.kid;
      const mforgot = (x) => (x.errors || []).some((e) => /unknown key/.test(e)) && melts.find((y) => y.melt.payload.id === x.id)?.melt.payload.kid === dev.kid;
      if (attempt === 0 && (out.results.some(forgot) || (out.melts || []).some(mforgot))) {
        await reEnrol(); toast("The server had restarted: this phone set itself up again and is resending its receipts", 3500);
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
      for (const res of out.melts || []) {
        const rec = melts.find((x) => x.melt.payload.id === res.id); if (!rec) continue;
        // its receipt not on the server yet: it goes again with the next sync; any other refusal is for good
        const later = !res.ok && (res.errors || []).some((e) => /has not reached the server|unknown key/.test(e));
        rec.melt.synced = !!res.ok; rec.melt.flags = res.flags || res.errors || []; rec.melt.refused = !res.ok && !later;
        await K.local.put(rec);
        if (step === "receipt" && S?.done?.payload.id === rec.payload.id) {
          S.done.melt = rec.melt; const pill = $("#mpill");
          if (pill) { pill.className = `pill ${rec.melt.synced ? "ok" : rec.melt.refused ? "bad" : "gold"}`; pill.textContent = rec.melt.synced ? "synced" : rec.melt.refused ? "refused" : "queued"; }
          if ($("#mflags")) $("#mflags").innerHTML = rec.melt.flags.map((f) => `<p class="note">${esc(flagText(f))}</p>`).join("");
        }
      }
      mcount += (out.melts || []).filter((x) => x.ok).length;
      if (out.keys) { keys = { keys: out.keys }; await K.kv.set("keys", keys); }   // in memory too: a revocation shows at once
      if (out.rate) await K.kv.set("rate", out.rate);
      count += out.results.filter((x) => x.ok).length;
      if (waiting.length > q.length && q.some((x) => x.synced || x.refused)) { attempt = -1; continue; }   // the next 100
      const n = (k, one) => `${k} ${one}${k === 1 ? "" : "s"}`;   // in words, and melts apart from receipts (11 Dec)
      if (!quiet) toast(`Synced ${count || !mcount ? n(count, "receipt") : ""}${count && mcount ? " and " : ""}${mcount ? n(mcount, "melt") : ""}`);
      if (step === "home") render();
      if (step === "receipt" && S?.done) {
        const res = out.results.find((x) => x.id === S.done.payload.id);
        if (res) {
          S.done.synced = !!res.ok; S.done.flags = res.flags || res.errors || [];
          const pill = view.querySelector("h2 .pill");
          if (pill) { pill.className = `pill ${S.done.synced ? "ok" : "bad"}`; pill.textContent = S.done.synced ? "synced" : "refused"; }
          $("#rflags").innerHTML = S.done.flags.map((f) => `<p class="note">${esc(flagText(f))}</p>`).join("");
        }
      }
      return;
    }
  } catch { failed = true; unreachable = true; if (!quiet) toast("Offline: receipts stay queued on this phone and go when it can"); }
  finally {
    syncing = false; netState(); rateLine();
    if (failed) retrySoon(); else { clearTimeout(retryTimer); retryDelay = 20e3; }
    if (syncAgain) { syncAgain = false; if (!failed) syncNow(true); }   // after a failure, the retry takes it
  }
}

boot();
