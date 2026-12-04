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
    every sync only to be refused again (sw v39 and before). "unknown key" is not a refusal: the server forgot the
    phone, which re-enrols and sends again."""
    assert APP.count("all.filter((r) => !r.synced && !r.refused)") == 2   # what is sent, and the "to sync" count
    assert re.search(r"rec\.refused = !res\.ok && !rec\.flags\.some\(\(e\) => /unknown key/\.test\(e\)\)", APP)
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
    assert 'toast(`Synced ${count} receipt(s)`)' in sync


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
const toast = (t) => toasts.push(t), queueLine = () => {}, rateLine = () => {}, render = () => {}, view = null, $ = () => null, esc = (s) => s;
/*SYNC*/
const tick = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  await K.local.put(rec(1));
  const first = syncNow(true);    // sending a receipt queued earlier
  await tick(10);
  await K.local.put(rec(2));      // a receipt signed while it is on its way
  await syncNow(true);            // what signing asks for
  await syncNow(false);           // and "Sync now" tapped
  await first; await tick(150);
  process.stdout.write(JSON.stringify({ sent, toasts, synced: [...db.values()].map((r) => [r.payload.seq, r.synced]) }));
  process.exit(0);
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
    assert 'toast(`Couldn\'t enrol: ${typeof why === "string" ? why : "the server said " + r.status}`' in setup
    assert 'catch { toast("Enrolment needs a connection once: try again when this phone is online"' in setup
