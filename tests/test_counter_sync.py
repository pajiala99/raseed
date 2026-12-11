"""How the counter app signs and syncs receipts: a double tap, a revoked key, the receipts the server refuses (checks
found 4 Dec)."""
import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest

APP = (Path(__file__).resolve().parent.parent / "raseed/ui/app/app.js").read_text(encoding="utf-8")

# finish() from app.js, run under Node with everything it calls stubbed: signing takes 20 ms, as on a phone
FINISH_HARNESS = """
let S = { photos: [], phone: "9845012345" }, dev = { pair: { privateKey: "key" }, seq: 3, prev: "p3", dp: {} };
let fail = 1;
const stored = [], toasts = [], went = [];
const K = {
  sign: async () => { await new Promise((r) => setTimeout(r, 20)); if (fail-- > 0) throw new Error("no key"); return "sig"; },
  receiptCode: async () => `CODE-${stored.length + 1}`,
  local: { put: async (rec) => { stored.push({ seq: rec.payload.seq, by: rec.payload.by, status: rec.payload.status, code: rec.code }); } },
  digest: async (p) => `d${p.seq}`,
  kv: { set: async () => {} },
};
const quote = async () => ({ p: { seq: dev.seq + 1, by: S.by, status: S.status } });
const toast = (t) => toasts.push(t), go = (s) => went.push(s), syncNow = () => {};
/*FINISH*/
(async () => {
  const failed = await finish("in_person", "confirmed").then(() => false, () => true);   // the key wasn't there
  await Promise.all([finish("in_person", "confirmed"), finish("in_person", "confirmed")]);   // two taps, 1 ms apart
  await finish("otp", "confirmed");   // the OTP typed in after the receipt was signed
  await finish("in_person", "disputed");   // "Hold for re-test" confirmed after it was signed
  process.stdout.write(JSON.stringify({ failed, stored, toasts, went, seq: dev.seq, prev: dev.prev, shown: S.done?.code }));
})();
"""


@pytest.mark.skipif(shutil.which("node") is None, reason="needs Node 20+")
def test_a_double_tap_signs_one_receipt():
    """Two taps on "Family agrees in person" before the first had signed (a fraction of a second on a phone) signed two
    receipts with the same number, the second stored over the first; if the first reached the server, the family could
    be sent the code of a receipt the server never kept (4 Dec and before). Now a tap while one is signing, or once it
    is signed, does nothing, and a signing that failed can be tapped again."""
    src = APP[APP.index("let signing = false;"):APP.index("async function receipt()")]
    js = FINISH_HARNESS.replace("/*FINISH*/", src)
    out = json.loads(subprocess.run(["node", "-e", js], capture_output=True, text=True, encoding="utf-8", check=True,
                                    timeout=30).stdout)
    assert out["failed"] is True
    assert out["stored"] == [{"seq": 4, "by": "in_person", "status": "confirmed", "code": "CODE-1"}]
    assert out["toasts"] == ["Signed on this phone"] and out["went"] == ["receipt"]
    assert (out["seq"], out["prev"], out["shown"]) == (4, "d4", "CODE-1")
    # each way of confirming says how, through finish(), so a second tap can't change the first one's record
    confirm = APP[APP.index("async function confirm()"):APP.index("// ------------------------------------------------------------------ sign, store, receipt")]
    assert "S.by =" not in confirm and "S.status =" not in confirm
    assert confirm.count("finish(") == 3


def test_a_revoked_phone_says_so_and_offers_a_new_key():
    """A revoked phone got no word of it: staff could make a whole exchange with a family, and only the signed receipt
    said "refused" (sw v39 and before). Its home screen now says so, and offers a new key instead of New exchange."""
    assert "const revokedAt = () => (dev && keys?.keys?.find((x) => x.kid === dev.kid)?.revoked_at) || null;" in APP
    home = APP[APP.index("async function home()"):APP.index("function fresh()")]
    assert "This phone can't sign receipts" in home
    assert home.index('id="rekey"') < home.index("return;") < home.index('id="new"')
    assert 'await K.kv.set("device", null); go("setup");' in home
    # a sync's answer carries the keys: kept in memory too, so a revocation shows without a reload
    assert 'if (out.keys) { keys = { keys: out.keys }; await K.kv.set("keys", keys); }' in APP


def test_a_refused_receipt_is_not_queued_for_good():
    """A receipt the server refused (revoked key, bad signature) stayed "1 to sync" and "queued", and went again on
    every sync only to be refused again (sw v39 and before). "unknown key" for this phone's own key is not a refusal:
    the server forgot the phone, which re-enrols and sends again."""
    assert APP.count("all.filter((r) => !r.synced && !r.refused)") == 2   # what is sent, and the "to sync" count
    assert "rec.refused = !res.ok && !forgot(res);" in APP
    assert "/unknown key/.test(e)) && q.find((y) => y.payload.id === x.id)?.payload.kid === dev.kid;" in APP
    assert 'r.refused ? `<span class="pill bad">refused</span>`' in APP   # the home list
    assert 'rec.refused ? "refused" : "queued"' in APP                     # the receipt itself


def test_queued_receipts_go_100_at_a_time():
    """The phone sent every queued receipt in one request, but the server reads 200 a request and refuses a body over
    25 MB: a phone back after days offline was refused as too large at every retry, and receipts past the 200th waited
    for another sync (4 Dec and before). It now sends 100 at a time, the next 100 once a batch has gone through."""
    sync = APP[APP.index("async function syncNow(quiet)"):APP.index("boot();")]
    assert "const q = waiting.slice(0, 100);" in sync
    assert sync.index("const q = waiting.slice(0, 100);") < sync.index('fetch("/api/sync"')
    assert "receipts: q.map((x) =>" in sync   # only the batch is sent
    # the next batch only after this one made progress, so a server that keeps refusing can't loop it
    assert "if (waiting.length > q.length && q.some((x) => x.synced || x.refused)) { attempt = -1; continue; }" in sync
    assert "attempt < 2 && round < 50" in sync
    # receipts and melts counted apart and named in words: "Synced 1 receipt(s)" counted melts as receipts (11 Dec)
    assert 'const n = (k, one) => `${k} ${one}${k === 1 ? "" : "s"}`;' in sync
    assert 'toast(`Synced ${count || !mcount ? n(count, "receipt") : ""}${count && mcount ? " and " : ""}${mcount ? n(mcount, "melt") : ""}`)' in sync
    assert "receipt(s)" not in sync


# syncNow() and what it calls, from app.js, run under Node: the phone's receipts in memory, a connection taking 30 ms
SYNC_HARNESS = """
const db = new Map(), sent = [], toasts = [];
const rec = (seq) => ({ payload: { id: `RS-T-${String(seq).padStart(6, "0")}`, seq }, sig: "s", photos: [], synced: false, flags: [] });
const K = {
  local: { all: async () => [...db.values()].map((r) => structuredClone(r)), put: async (r) => { db.set(r.payload.id, structuredClone(r)); } },
  kv: { set: async () => {} },
  publicJwk: async () => ({}),
};
const fetch = async (url, opts) => {
  const body = JSON.parse(opts.body); sent.push(body.receipts.map((r) => r.payload.seq));
  await new Promise((r) => setTimeout(r, 30));
  return { ok: true, json: async () => ({ results: body.receipts.map((r) => ({ id: r.payload.id, ok: true, flags: [] })) }) };
};
let dev = { kid: "T" }, keys = null, S = null, step = "home";
const toast = (t) => toasts.push(t), queueLine = () => {}, rateLine = () => {}, render = () => {}, view = null, $ = () => null, esc = (s) => s, netState = () => {};
let unreachable = false;
/*SYNC*/
const tick = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  await K.local.put(rec(1));
  const first = syncNow(true);    // sending a receipt queued earlier
  await tick(10);
  await K.local.put(rec(2));      // a receipt signed while it is on its way
  await syncNow(true);            // what signing asks for
  await syncNow(false);           // and "Sync now" tapped
  await first;
  // the sync that follows, however slow the machine (a fixed 150 ms wait here was the likely flake of CI run 149)
  for (let i = 0; i < 500 && (syncing || [...db.values()].some((r) => !r.synced)); i++) await tick(10);
  process.stdout.write(JSON.stringify({ sent, toasts, synced: [...db.values()].map((r) => [r.payload.seq, r.synced]) }),
                       () => process.exit(0));
})();
"""


@pytest.mark.skipif(shutil.which("node") is None, reason="needs Node 20+")
def test_a_sync_asked_for_during_a_sync_runs_after_it():
    """A sync asked for while another was on its way was dropped. A receipt signed then (back from the SMS app with the
    OTP, older receipts still going on a slow connection) stayed queued once the first sync went through, until
    something else started a sync, while the family left with its code (4 Dec and before). It now goes as soon as the
    sync on its way ends; "Sync now" tapped meanwhile says it is syncing."""
    src = APP[APP.index("let syncing = false"):APP.index("boot();")]
    js = SYNC_HARNESS.replace("/*SYNC*/", src)
    out = json.loads(subprocess.run(["node", "-e", js], capture_output=True, text=True, encoding="utf-8", check=True,
                                    timeout=30).stdout)
    assert out["sent"] == [[1], [2]]
    assert out["synced"] == [[1, True], [2, True]]
    assert out["toasts"] == ["Syncing..."]


# syncNow() against a server that was reset: it knows no key until the phone enrols its own again
RESET_HARNESS = """
const db = new Map(), posts = [], toasts = [], enrolled = new Set();
const rec = (kid, seq, synced) => ({ payload: { id: `RS-${kid}-${String(seq).padStart(6, "0")}`, kid, seq }, sig: "s",
                                     photos: [], synced, flags: [] });
const K = {
  local: { all: async () => [...db.values()].map((r) => structuredClone(r)), put: async (r) => { db.set(r.payload.id, structuredClone(r)); } },
  kv: { set: async () => {} },
  publicJwk: async () => ({}),
};
const fetch = async (url, opts) => {
  const body = JSON.parse(opts.body);
  posts.push(url === "/api/sync" ? `sync ${body.receipts.map((r) => r.payload.id.slice(3)).join(" ")}` : url);
  if (url === "/api/devices") { enrolled.add(dev.kid); return { ok: true, json: async () => ({}) }; }
  return { ok: true, json: async () => ({ results: body.receipts.map((r) => enrolled.has(r.payload.kid)
    ? { id: r.payload.id, ok: true, flags: [] } : { id: r.payload.id, ok: false, errors: ["unknown key: this phone is not enrolled"] }) }) };
};
let dev = { kid: "NEW", shop: "S", label: "Counter phone", staff: "Counter 1", pair: {} }, keys = null, S = null, step = "home";
const toast = (t) => toasts.push(t), queueLine = () => {}, rateLine = () => {}, render = () => {}, view = null, $ = () => null, esc = (s) => s, netState = () => {};
let unreachable = false;
/*SYNC*/
(async () => {
  for (const seq of [1, 2]) await K.local.put(rec("OLD", seq, true));   // synced under the key it had before a new setup
  await K.local.put(rec("OLD", 3, false));   // one of those left queued
  await K.local.put(rec("NEW", 1, false));   // signed after the server was reset
  await syncNow(true);
  const first = posts.splice(0);
  await syncNow(true);
  process.stdout.write(JSON.stringify({ first, second: posts, toasts, note: db.get("RS-OLD-000003").flags,
    state: Object.fromEntries([...db.values()].map((r) => [r.payload.id.slice(3), r.synced ? "synced" : r.refused ? "refused" : "queued"])) }),
    () => process.exit(0));
})();
"""


@pytest.mark.skipif(shutil.which("node") is None, reason="needs Node 20+")
def test_after_a_reset_a_phone_set_up_again_syncs_once():
    """A phone set up again with a new key (its old one revoked) still holds the receipts its old key signed. After the
    server was reset or redeployed, re-enrolling marked every receipt unsent; the old key's came back "unknown key",
    taken for the server forgetting this phone, so every sync after that re-enrolled, said "The server had restarted",
    and sent every receipt again, while "N to sync" never cleared (4 Dec and before). Now only this key's receipts go
    again, and a receipt whose earlier key the server doesn't know is refused: that key went with the old setup."""
    src = APP[APP.index("let syncing = false"):APP.index("boot();")]
    out = json.loads(subprocess.run(["node", "-e", RESET_HARNESS.replace("/*SYNC*/", src)], capture_output=True, text=True,
                                    encoding="utf-8", check=True, timeout=30).stdout)
    assert out["first"] == ["sync NEW-000001 OLD-000003", "/api/devices", "sync NEW-000001 OLD-000003"]
    assert out["second"] == []   # nothing left to send, nothing enrolled again
    assert out["toasts"] == ["The server had restarted: this phone set itself up again and is resending its receipts"]
    assert out["state"] == {"OLD-000001": "synced", "OLD-000002": "synced", "OLD-000003": "refused", "NEW-000001": "synced"}
    assert out["note"] == ["Signed with this phone's earlier key, which the server no longer has (it was reset): it can't "
                           "be sent again."]


@pytest.mark.skipif(shutil.which("node") is None, reason="needs Node 20+")
def test_a_typed_weight_keeps_its_three_decimals():
    """A weight typed from a scale showing three decimals was rounded to two, either way as the binary number fell:
    20.405 became 20.41 and 1.005 became 1.00, up to 5 mg on the family's gold (about Rs 55 at Rs 12,500 a gram),
    while a camera reading of the same display kept all three (4 Dec and before)."""
    src = APP[APP.index("async function manual(kind)"):APP.index("function placeholder(")]
    typed = ["20.405", "20.4", "7", "020.405", "1.005", "9999.999", "91.4", "91.42"]
    js = (
        "let S = {}, answer = ''; const ask = async () => answer, toast = (t) => (S.toast = t), render = () => {},"
        " placeholder = (v) => v;\n" + src +
        f"\n(async () => {{ const out = []; for (const [i, v] of {json.dumps(typed)}.entries()) {{"
        " answer = v; S = {}; await manual(i < 6 ? 'w' : 'p'); out.push(S.w?.text ?? S.p?.text ?? S.toast); }"
        " process.stdout.write(JSON.stringify(out)); })();"
    )
    out = json.loads(subprocess.run(["node", "-e", js], capture_output=True, text=True, encoding="utf-8", check=True,
                                    timeout=30).stdout)
    assert out == ["20.405", "20.40", "7.00", "20.405", "1.005", "9999.999", "91.40", "91.42"]


def test_a_double_tap_on_enrol_makes_one_key():
    """Two taps on "Make key and enrol" (nothing showed while the first was on its way) made two keys and enrolled
    both: the owner's view listed two phones for one counter (4 Dec and before). The button is off while it enrols."""
    setup = APP[APP.index('$("#enrol").onclick'):APP.index("// ------------------------------------------------------------------ home")]
    assert "const btn = e.currentTarget, label = btn.textContent;" in setup and "if (btn.disabled) return;" in setup
    assert setup.index("btn.disabled = true") < setup.index("await K.newKeyPair()")
    assert "finally { btn.disabled = false; btn.textContent = label; }" in setup


def test_a_refused_enrolment_says_the_servers_reason():
    """A refused or rate-limited enrolment showed 'Enrolment needs a connection once: {"detail":"too many requests:
    wait a minute"}', raw JSON after a sentence about the connection (sw v40 and before)."""
    setup = APP[APP.index('$("#enrol").onclick'):APP.index("// ------------------------------------------------------------------ home")]
    assert "throw new Error(await r.text())" not in setup
    assert 'toast(`Couldn\'t set up this phone: ${typeof why === "string" ? why : "the server said " + r.status}`' in setup
    assert 'catch { toast("Setting up needs a connection once: try again when this phone is online"' in setup


def test_the_top_bar_says_offline_when_a_sync_cant_reach_the_server():
    """With the server down (or shop Wi-Fi with no internet) the bar said "online" while Sync said "Offline: receipts
    stay queued" (11 Dec). A sync that can't reach the server now turns the bar to offline, and the next answer back."""
    net = APP[APP.index("function netState() {"):APP.index("async function queueLine()")]
    assert "const on = navigator.onLine && !unreachable;" in net
    assert "} catch { failed = true; unreachable = true;" in APP
    assert "const out = await r.json(); unreachable = false;" in APP
    assert "syncing = false; netState(); rateLine();" in APP
    assert "re-enrolled" not in APP
