"""What the counter app accepts as typed input before anything is itemised or signed (checks found 4 Dec)."""
import json
import re
import shutil
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
APP = (ROOT / "raseed/ui/app/app.js").read_text(encoding="utf-8")


def rule(name: str) -> re.Pattern:
    found = re.search(rf"const {name} = /(.+)/;", APP)
    assert found, f"no {name} pattern in app.js"
    return re.compile(found.group(1))


def test_a_typed_weight_must_be_a_weight():
    """Stones typed as "." or "-" (both on a phone's decimal keypad) or "abc" passed the check at Itemise: parseFloat
    gives NaN, and NaN < 0 and NaN >= gross are both false. The bill showed Rs NaN, the read-aloud said "NaN grams",
    and 'Family agrees in person' did nothing: canonical() refuses a non-integer, and no message said why (sw v36 and
    before). "1.2.3" was taken as 1.2 g and "0,5" as 0 g without a word. The new piece's weight has the same rule."""
    grams = rule("GRAMS")
    for fine in ["0", "0.5", "0.50", ".5", "12.345", "1234"]:
        assert grams.search(fine), fine
    for wrong in [".", "-", "-1", "abc", "1.2.3", "0,5", "5.", "0.5g", "12345", "1.2345"]:
        assert not grams.search(wrong), wrong


def test_a_typed_percentage_must_be_a_percentage():
    """The melting loss and the making charge went through parseFloat too: "2,5" became 2% and "12,5" 12%, "1.2.3" 1.2%,
    without a word (sw v38 and before). A making charge had no upper limit at all."""
    percent = rule("PERCENT")
    for fine in ["0", "2", "2.5", "2.50", ".5", "12.00", "99.99"]:
        assert percent.search(fine), fine
    for wrong in [".", "-", "-2", "abc", "1.2.3", "2,5", "12,5", "2.", "100", "120", "2.505", "2%"]:
        assert not percent.search(wrong), wrong


def test_empty_stones_mean_none_and_itemise_checks_them():
    assert '(S.stones || "").trim() || "0"' in APP
    assert "if (!GRAMS.test(stones)) return toast(" in APP
    assert "K.toMg(stones)" in APP and "S.stones = stones" in APP


def test_the_melting_loss_and_the_new_piece_use_the_rules():
    assert "bp = PERCENT.test(typed) ? K.toBp(typed) : NaN;" in APP
    buy = APP[APP.index('$("#buyBtn").onclick'):APP.index('bar.innerHTML = `<button class="btn" id="back">Back</button><button class="btn primary" id="next">Family confirms')]
    # the weight is checked before the making charge is asked for, so a wrong weight isn't found out two dialogs later
    assert buy.index("GRAMS.test(w)") < buy.index('title: "Making charge"') < buy.index("PERCENT.test(m)")


def test_a_refused_melting_loss_leaves_the_field_showing_the_cut_in_use():
    """An out-of-range melting loss (11%) was refused with a notice, but the field kept showing 11 while the bill, the
    read-aloud and the receipt used the previous cut (sw v36 and before). A refused owner PIN already re-rendered."""
    refused = re.search(r'if \(!\(bp >= 0 && bp <= 1000\)\) \{ toast\("[^"]+"\); return render\(\); \}', APP)
    assert refused


def test_a_gallery_photo_the_phone_cannot_open_says_so():
    """A photo the browser can't decode (HEIC, a damaged file) fired only img.onerror, which nothing handled: no
    message, and the camera sheet stayed up as if the tap had missed (sw v38 and before)."""
    gallery = APP[APP.index('$("#camFile").onchange'):APP.index('$("#camSim").onclick')]
    assert re.search(r"img\.onerror = \(\) => \{[^}]*toast\(", gallery)


def test_a_wrong_otp_says_so_and_a_refused_pin_says_what_stays():
    """Six wrong OTP digits did nothing at all; a wrong owner PIN said "keeping the posted rate" about the melting loss
    (11 Dec). The second reading says what it agrees with and which purity is used."""
    assert '<p class="small" id="otpMsg" role="status"' in APP
    otp = APP[APP.index('if (S.otp) $("#otpIn").oninput'):]
    otp = otp[:otp.index('$("#inPerson").onclick')]
    assert 'if (v === S.otp && otpOk()) return finish("otp", "confirmed");' in otp
    assert "v.length === 6 ? \"That isn't the OTP sent to their phone." in otp
    assert "keeping the posted rate" not in APP and "Not approved: the melting loss stays at ${K.pct(S.cut_bp)}%" in APP
    assert 'toast("Wrong PIN: not approved")' in APP
    assert '"agrees with the hallmark" : "the two agree"' in APP and ">readings agree<" not in APP
    assert ">Manual entry<" not in APP and APP.count(">Typed by hand<") == 3
    assert "The gold went to the borrower's legal heir." in APP


def test_the_home_fold_stays_open_and_a_new_phone_is_named_like_the_demos():
    """Saving the scale's certificate closed the fold it was saved in; a phone set up here was "Counter phone (Counter
    1)" beside the demo's "Counter phone 1" (11 Dec)."""
    assert 'const more = view.querySelector("details.more"); if (more) more.ontoggle = () => (moreOpen = more.open);' in APP
    assert 'scaleEdit || lapsed || moreOpen ? " open" : ""' in APP
    assert "label: /^Counter \\d+$/.test(staffName) ? `Counter phone ${staffName.slice(8)}` : `${staffName} phone`" in APP
    assert "label: `Counter phone (${staffName})`" not in APP


def test_the_gold_loan_read_aloud_cards_head_like_the_bill():
    """The pledge, check and release cards said "Read the terms aloud" twice, as heading and as button (11 Dec)."""
    card = APP[APP.index("function sayCard(title) {"):APP.index("function wireSay(")]
    assert "<h2>Explain it aloud</h2>" in card and "<h2>${esc(title)}</h2>" not in card
    assert '<button class="btn gold" id="speak">${esc(title)}</button>' in card
    assert '${esc(p.item.huid ? `HUID ${p.item.huid}` : "no HUID")}' in APP and '${esc(p.item.huid || "none")}' not in APP


def test_a_purity_reading_is_written_without_a_space_before_the_percent():
    """A reading showed "91.50 %" while the bill, the receipt and the checker write "91.50%" (11 Dec); grams keep the
    space ("35.90 g")."""
    val = '<div><div class="val">${esc(x.text)}${kind === "w" ? " " : ""}<span class="small faint">${kind === "w" ? "g" : "%"}</span></div>'
    assert APP.count(val) == 2
    assert '<div class="val">${esc(x.text)} <span' not in APP
    # nor in the pictures the phone draws: the receipt image sent to the family and the gold loan's certificate
    assert re.findall(r"\$\{K\.pct\([^)]*\)\} %", APP) == []
    assert APP.count('`${K.pct(p.p.used_bp)}%  (${K.purityFigures(p.p, true)})`') == 2


def test_only_a_whole_number_is_kept_masked_on_the_receipt():
    """11 Dec: one digit typed and then "Family agrees in person" signed "+91******9". The public checker masks the
    number again before it checks the signature, made it "+91*******9" and said Not valid. A number only begun is left
    out; a whole one keeps its last two digits."""
    kept = 'phone: /^\\d{10}$/.test(S.phone) ? "+91******" + S.phone.slice(-2) : ""'
    assert APP.count(kept) == 2   # the exchange receipt and the gold loan's certificate
    assert 'phone: S.phone ? "+91******"' not in APP


def test_an_otp_counts_only_for_the_number_it_was_sent_to():
    """11 Dec: the number could be typed over after the OTP was sent, and the right OTP then signed "confirmed by OTP"
    with a number it never reached (staff could send it to their own phone, then type the family's). Now the OTP box
    is disabled and says why until the OTP is sent to the number shown; sent again, the new one counts."""
    send = APP[APP.index('$("#sendOtp").onclick'):]
    assert "S.otpTo = S.phone;" in send[:send.index("location.href")]
    typed = APP[APP.index('$("#phone").oninput = (e) => {'):]
    typed = typed[:typed.index('$("#phone").onchange')]
    assert "otpOk = () => S.phone === S.otpTo && !oldBill" in APP
    assert '$("#otpIn").disabled = !otpOk();' in typed
    assert '$("#otpMsg").textContent = oldBill ? OTP_OLD : otpOk() ? "" : OTP_MOVED;' in typed
    assert 'maxlength="6" ${otpOk() ? "" : "disabled"}>' in APP   # and so when the step is drawn again
    assert 'const OTP_MOVED = "The number has changed since the OTP was sent. Send a new OTP to this number.";' in APP


@pytest.mark.skipif(shutil.which("node") is None, reason="needs Node 20+")
def test_a_reading_is_never_shown_as_100_percent_sure():
    """11 Dec: rounded, nearly every reading of a clean simulated display said "Read by AI, 100% sure". Every screen
    now shows at most 99% (core.js sure); the signed record keeps the reader's own figure."""
    import subprocess

    core = (ROOT / "raseed/ui/shared/core.js").as_uri()
    js = f"import {{ sure }} from {json.dumps(core)}; console.log(JSON.stringify([1, 0.9999, 0.995, 0.994, 0.8, 0.6].map(sure)));"
    out = subprocess.run(["node", "--input-type=module", "-e", js], capture_output=True, text=True, encoding="utf-8",
                         check=True, timeout=30).stdout
    assert json.loads(out) == [99, 99, 99, 99, 80, 60]
    pages = [APP] + [(ROOT / f"raseed/ui/{p}/index.html").read_text(encoding="utf-8") for p in ("dashboard", "verify")]
    assert all("conf * 100)}%" not in page and "conf}% sure" not in page for page in pages)
    assert APP.count("Read by AI, ${K.sure(") == 3 and "w_conf: Math.round(S.w.conf * 100)" in APP   # signed as read


@pytest.mark.skipif(shutil.which("node") is None, reason="needs Node 20+")
def test_the_family_agrees_only_to_the_figures_they_were_told():
    """11 Dec: the bill read aloud, then Back, the cut raised or a reading taken again, and "Family agrees in person"
    still signed "heard" for figures nobody read out; an OTP sent with one amount confirmed another. Now the words read
    (in English, whatever the language) and the figures in the OTP's SMS are kept, and a change to either needs them
    again. The melted bar and the gold loan's terms work the same way; drawing a step again changes nothing."""
    import subprocess

    says = APP[APP.index("const otpSays = (p) => `"):]
    says = says[:says.index("`;\n") + 2]
    core, voice = ((ROOT / f"raseed/ui/{f}").as_uri() for f in ("shared/core.js", "app/voice.js"))
    js = f"""import * as K from {json.dumps(core)}; import * as V from {json.dumps(voice)};
{says}
const rate = {{ g24_paise: 1421400, src: "IBJA 999 AM (ibjarates.com)", at: "2026-12-11T11:30:00+05:30" }}, pol = {{ melting_loss_bp: 200 }};
const p = {{ ts: "2026-12-11T14:00:00+05:30", seq: 4, item: {{ desc: "Chain" }}, rate,
  w: {{ gross_mg: 20400, stones_mg: 400, net_mg: 20000, src: "ai" }}, p: {{ used_bp: 9160, src: "ai" }},
  cuts: [{{ k: "melting_loss", bp: 200, amt: 520801, approved: null }}], value_paise: 26040048, payout_paise: 25519247 }};
const later = {{ ...p, ts: "2026-12-11T14:07:00+05:30", seq: 5 }};   // the same bill drawn again
const raised = {{ ...p, cuts: [{{ ...p.cuts[0], bp: 300, amt: 781201 }}], payout_paise: 25258847 }};
const reread = {{ ...p, w: {{ ...p.w, gross_mg: 20390, net_mg: 19990 }} }};
const settled = {{ ...p, settle: "melt", cuts: [{{ ...p.cuts[0], bp: 0, amt: 0 }}], payout_paise: 26040048 }};
const m = {{ bar: {{ mg: 19900, bp: 9171, grains_mg: 0 }}, fine: {{ counted_mg: 18320, got_mg: 18250 }}, value_paise: 25940000, status: "confirmed" }};
const loan = (x, paise) => V.pledgeText("en", {{ ...x, loan: {{ paise, max_paise: 19530000 }} }});
const said = (x) => V.explain("en", x, rate, pol);
console.log(JSON.stringify({{
  drawnAgain: [said(p) === said(later), otpSays(p) === otpSays(later), loan(p, 15000000) === loan(later, 15000000)],
  changed: [said(p) !== said(raised), said(p) !== said(reread), otpSays(p) !== otpSays(raised),
            V.meltText("en", m, settled) !== V.meltText("en", {{ ...m, bar: {{ ...m.bar, mg: 19850 }} }}, settled),
            V.meltText("en", m, settled) !== V.meltText("en", {{ ...m, bar: {{ ...m.bar, grains_mg: 20 }} }}, settled),
            loan(p, 15000000) !== loan(reread, 15000000)],
  otp: otpSays(p) }}));"""
    out = json.loads(subprocess.run(["node", "--input-type=module", "-e", js], capture_output=True, text=True,
                                    encoding="utf-8", check=True, timeout=30).stdout)
    assert out["drawnAgain"] == [True, True, True] and out["changed"] == [True] * 6
    assert out["otp"] == "you receive Rs 2,55,192"
    # where the app keeps and checks them
    bill = APP[APP.index("async function itemise() {"):APP.index("async function confirm() {")]
    assert 'const said = V.explain("en", p, rate, pol);' in bill and "if (!stillHeard(S.heard, S.heardSaid, said)) S.heard = false;" in bill
    assert "S.heard = true; S.heardSaid = said; S.heardLang = S.lang;" in bill
    agree = APP[APP.index("async function confirm() {"):]
    agree = agree[:agree.index('$("#inPerson").onclick')]
    assert agree.index('if (!stillHeard(S.heard, S.heardSaid, V.explain("en", p, rate, pol))) S.heard = false;') < agree.index("view.innerHTML")
    assert '<button class="btn" id="inPerson" ${S.heard ? "" : "disabled"}>' in agree
    assert "The bill changed after it was read aloud" in agree
    assert "const oldBill = !!S.otp && S.otpSays !== otpSays(p)" in agree and "S.otpSays = otpSays(p);" in agree
    assert ": ${S.otpSays}. Share it only if you agree." in agree
    melt = APP[APP.index("function meltStep() {"):APP.index("async function finishMelt(")]
    assert 'const said = m ? V.meltText("en", m, p) : "";' in melt and "if (!stillHeard(S.heard, S.heardSaid, said)) S.heard = false;" in melt
    assert 'id="magree" ${m && S.heard ? "" : "disabled"}>' in melt and "S.heard = true; S.heardSaid = said; S.heardLang = S.lang;" in melt
    # the language signed is the one it was read in, not the chip that is on when the family agrees
    assert APP.count("lang: S.heard ? S.heardLang : S.lang, heard: S.heard") == 2 and "lang: S.lang, heard: S.heard" not in APP
    assert "if (!stillHeard(S.heardP, S.heardSaidP, terms())) S.heardP = null;" in APP and "S.heardSaidP = terms();" in APP
