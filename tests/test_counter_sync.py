"""How the counter app treats a revoked key and the receipts the server refuses (checks found 4 Dec)."""
import re
from pathlib import Path

APP = (Path(__file__).resolve().parent.parent / "raseed/ui/app/app.js").read_text(encoding="utf-8")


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


def test_a_refused_enrolment_says_the_servers_reason():
    """A refused or rate-limited enrolment showed 'Enrolment needs a connection once: {"detail":"too many requests:
    wait a minute"}', raw JSON after a sentence about the connection (sw v40 and before)."""
    setup = APP[APP.index('$("#enrol").onclick'):APP.index("// ------------------------------------------------------------------ home")]
    assert "throw new Error(await r.text())" not in setup
    assert 'toast(`Couldn\'t enrol: ${typeof why === "string" ? why : "the server said " + r.status}`' in setup
    assert 'catch { toast("Enrolment needs a connection once: try again when this phone is online"' in setup
