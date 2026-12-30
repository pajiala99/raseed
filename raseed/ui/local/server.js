// Raseed's server, running in the visitor's own browser: GitHub Pages serves files and can't run Python, so the copy of
// the demo there answers its own /api/ calls. Same routes, answers and messages as raseed/server.py (its list of them is
// the reference), over the same ledger checks (store.js) and demo shop (seed.js). tests/test_local_server.py plays the
// same requests to both and compares every answer.
//
// What changes without a shared server: each browser keeps a demo shop of its own. Pages open in the same browser share
// it; a receipt made on one phone can't be looked up from another device.
import * as K from "../shared/core.js";
import * as R from "./receipts.js";
import * as Seed from "./seed.js";
import { emptyState, Refused, Store } from "./store.js";

const DEMO_PIN = "2468", TOP_UP_EVERY = 600_000;
// Shown, and named as a sample, only until a published rate has been read once (raseed/rates.py)
const SAMPLE_RATE = { g24_paise: 1252920, src: "Sample rate: IBJA 999 AM, 30 Nov 2026 (not live)", at: "2026-11-30T12:00:00+05:30", live: false };
const NOT_HERE = "No receipt with that code in this browser. This copy of the demo has no shared server, so a receipt can only be looked up in the browser that made it.";
const need = (ok, status, detail) => { if (!ok) throw new Refused(status, detail); };

/** io: { get(key), set(key, value), clearPhotos() }, where the demo shop is kept. lock(fn): runs one request at a time across
 *  the pages open in this browser. published(): the gold rate published with the site, or null when it can't be read. */
export function createServer({ io, lock, published, clock = Date.now, pairs = Seed.newDemoPairs }) {
  const photos = { get: (id) => io.get("photos:" + id), put: (id, p) => io.set("photos:" + id, p), clear: () => io.clearPhotos() };

  async function rate() {   // the last one read stays, with its own time, when a new one can't be
    const now = await published(), last = await io.get("rate");
    if (now && now.at !== last?.at) await io.set("rate", now);
    return now || last || SAMPLE_RATE;
  }
  async function phones() {
    let kept = await io.get("keys"); if (!kept) { kept = await pairs(); await io.set("keys", kept); }
    return Seed.demoPhones(kept);
  }
  async function meltFor(db, id) {   // the signed melt record that settled a receipt, checked against its phone's key
    const m = db.pieceMelt(id); if (!m) return null;
    const d = db.device(m.kid);
    return { payload: m.payload, sig: m.sig, status: m.status, flags: m.flags, signature_valid: await K.verifySig(d.jwk, m.payload, m.sig), key: { kid: d.kid, label: d.label, revoked_at: d.revoked_at } };
  }
  const without = ({ sig, payload, ...rest }) => rest;

  const ROUTES = [
    ["GET", /^config$/, async (c) => ({ shop: c.shop(), rate: await rate(), server_time: c.db.now(), demo_pin: DEMO_PIN, staff: ["Counter 1", "Counter 2", "Counter 3"] })],
    ["GET", /^rate$/, () => rate()],
    ["GET", /^health$/, () => ({ ok: true })],
    ["GET", /^keys$/, (c) => ({ keys: c.db.publicKeys(), at: c.db.now() })],
    ["POST", /^devices$/, (c) => { need("jwk" in c.body, 400, "bad key: no key sent"); return c.db.enrol(c.body.shop ?? Seed.SHOP, c.body.label ?? "Counter phone", c.body.staff ?? "Counter 1", c.body.jwk); }],
    ["POST", /^devices\/([^/]+)\/revoke$/, (c, kid) => { c.pin(); need(c.db.device(kid), 404, "no such phone"); return c.db.revoke(kid); }],
    ["POST", /^sync$/, async (c) => {
      const { receipts = [], melts = [] } = c.body, out = [], melted = [];
      need(Array.isArray(receipts), 400, "receipts must be a list"); need(Array.isArray(melts), 400, "melts must be a list");
      const each = async (list, fn, to) => { for (const r of list) { try { to.push(await fn(r)); } catch (e) { to.push({ ok: false, id: R.isObj(r?.payload) ? r.payload.id ?? null : null, errors: [`could not read: ${e.message}`] }); } } };
      await each(receipts.slice(0, 200), (r) => c.db.ingest(r.payload, r.sig, r.photos), out);   // one bad receipt never blocks the rest
      await each(melts.slice(0, 50), (r) => c.db.ingestMelt(r.payload, r.sig), melted);   // after the receipts, so a melt can settle one sent with it
      return { results: out, melts: melted, keys: c.db.publicKeys(), rate: await rate() };
    }],
    ["GET", /^receipt\/([^/]+)$/, async (c, ref) => {
      const r = await c.db.receipt(ref); need(r, 404, NOT_HERE); const d = c.db.device(r.kid);
      return { payload: R.masked(r.payload), sig: r.sig, code: r.code, synced_at: r.synced_at, signature_valid: await K.verifySig(d.jwk, r.payload, r.sig),
        key: { kid: d.kid, label: d.label, enrolled_at: d.enrolled_at, revoked_at: d.revoked_at }, shop: c.db.shop(r.shop), status: r.status, melt: await meltFor(c.db, r.id) };
    }],
    ["GET", /^sample$/, async (c) => {   // for the jury test: the newest clean receipt the demo shop's own phones signed
      const r = c.db.receiptsSignedBy(Object.values(await c.phones()).map((p) => p.kid)).find((x) => x.shop === Seed.SHOP && x.status === "confirmed" && !x.flags.length);
      need(r, 404, "no receipts yet"); return { payload: r.payload, sig: r.sig, code: r.code };
    }],
    ["GET", /^dashboard$/, async (c) => ({ shop: c.shop(), summary: c.db.summary(Seed.SHOP), alerts: c.db.alerts(Seed.SHOP), reviewed: c.db.reviewedAlerts(Seed.SHOP),
      receipts: c.db.receipts(Seed.SHOP, 300).map(({ sig, ...r }) => r), huid_register: c.db.huidRegister(Seed.SHOP), devices: c.db.devices(Seed.SHOP), rate: await rate(),
      melt: c.db.meltMatch(Seed.SHOP), demo_changes: Seed.demoChanges(c.db, await c.phones()) })],
    ["GET", /^receipts\/([^/]+)\/full$/, async (c, ref) => {
      const r = await c.db.receipt(ref); need(r, 404, "no such receipt"); const d = c.db.device(r.kid), into = c.db.meltedIn(r.id);
      return { ...r, signature_valid: await K.verifySig(d.jwk, r.payload, r.sig), key: { kid: d.kid, label: d.label, revoked_at: d.revoked_at }, melt: await meltFor(c.db, r.id), melted_in: into && without(into) };
    }],
    ["POST", /^alerts\/(\d+)\/resolve$/, (c, id) => { c.pin(); need(c.db.resolveAlert(+id, c.body.note ?? ""), 404, "That alert was already marked reviewed, or doesn't exist"); return { ok: true }; }],
    ["POST", /^policy$/, (c) => { c.pin(); return c.db.setPolicy(c.body.shop ?? Seed.SHOP, c.body); }],
    ["GET", /^melts$/, (c) => c.db.meltMatch(Seed.SHOP)],
    ["POST", /^melts$/, (c) => {
      c.pin(); const { bar_mg, bar_bp, src = "xrf", note = "", staff, sure, shop = Seed.SHOP } = c.body;
      return { melt: c.db.recordBatch(shop, bar_mg, bar_bp, { src, note, staff: staff || null, sure: sure === true }), match: c.db.meltMatch(shop) };
    }],
    ["POST", /^melts\/([^/]+)\/undo$/, (c, id) => { c.pin(); need(c.db.undoBatch(id), 404, "No melt recorded on the dashboard has that number"); return { ok: true }; }],
    ["POST", /^demo\/reset$/, async (c) => { c.pin(); const made = await Seed.seed(c.db, await c.phones()); c.db.s.topped = 0; return made; }],
  ];

  /** Answer one request: { status, body }. `path` is what follows /api/. */
  return (method, path, body = {}) => lock(async () => {
    const state = await io.get("state") || emptyState(), db = new Store(state, photos, clock); let kept = null;
    const c = { db, body: R.isObj(body) ? body : {}, phones: async () => kept ??= await phones(), shop: () => { const s = db.shop(Seed.SHOP); need(s, 404, "no such shop"); return s; },
      pin: () => need(String(c.body.pin ?? "") === DEMO_PIN, 403, "owner PIN needed") };
    let answer;
    try {
      if (!state.shops.length) await Seed.seed(db, await c.phones());   // the first visit in this browser
      if (Math.abs(clock() - state.topped) >= TOP_UP_EVERY) { await Seed.topUp(db, await c.phones(), await rate()); state.topped = clock(); db.touch(); }
      const [, , run, args] = ROUTES.map(([m, re, fn]) => [m, re, fn, m === method && re.exec(path)]).find((r) => r[3]) || []; need(run, 404, "Not Found");
      answer = { status: 200, body: await run(c, ...args.slice(1).map(decodeURIComponent)) };
    } catch (e) {
      if (!(e instanceof Refused)) throw e;
      answer = { status: e.status, body: { detail: e.message } };
    }
    if (db.dirty) await io.set("state", state);
    return answer;
  });
}
