// Raseed deck for the prototype round: 8 slides. Rebuilt on 13 Dec 2026 (the Mac) after a jury-style review of the
// 12 Dec deck (that version is in git, 32030c8):
//   - the review's order: cover and problem, evidence, the family's side, what the record proves with what runs
//     where, the melt check, the prototype tests, business, and the live tamper test as the close, with the pilot ask;
//   - narrower claims: a key the app can't export; what works offline and what needs the network, said separately;
//     the OTP is not a legal signature; a repeated HUID and a short counter are flags for the owner to review, with
//     the melt check's real thresholds; every figure a defined prototype test;
//   - privacy as built (masked number, no photos or names on the public check) and what a pilot still needs;
//   - every claim checked against the app and the live demo on 13 Dec. Two were corrected: the HUID check is not
//     simulated (it is the shop's own register; the official check is BIS CARE), and the OTP also shows on screen,
//     since the demo has no SMS gateway yet.
// Every figure is from results/, docs/MODEL_CARD.md or the round-1 plan (the pilot pass marks), except one
// illustrative sum on slide 7, worked out in its footnote from figures on slide 1.
// Slide 1 keeps the round-1 page (photo, logo, top line) and covers the text below the logo, on its flat 1B1714
// panel, to add the one-line wedge. Slide 2 is the round-1 page as submitted.
// Run: NODE_PATH=<a node_modules with pptxgenjs> node deck/round2/build_deck.js
// With DECK_FONTS=arial it writes a look-alike copy in Arial Narrow and Arial (Arial has Helvetica's widths) to
// DECK_OUT, for a machine without the Mac fonts; the deck itself is always written in the Mac fonts.
// Keynote's import: whole-point sizes only, no highlights, no native charts, one text box per point (it drops the
// space after a paragraph). Export the PDF from Keynote, at Best image quality.
const path = require("path");
const fs = require("fs");
const pptxgen = require("pptxgenjs");

const A = (f) => path.join(__dirname, "assets", f);
const size = (p) => { const b = fs.readFileSync(p); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) }; };   // a PNG's size
const X = { dark: "1A1714", page1: "1B1714", panel: "2A2520", gold: "E3AD3F", goldDeep: "B8862B", paper: "F6F3EE",
  tan: "F6ECD8", ink: "1A1714", grey: "6E6A64", line: "E7E2DA", white: "FFFFFF", red: "B3261E", green: "21774E",
  soft: "D8D2C8", warm: "F2EEE8", dim: "9A948B", redSoft: "EB8574" };
const ARIAL = process.env.DECK_FONTS === "arial";   // the look-alike copy, to look at on a machine without the Mac fonts
const HEAD = ARIAL ? "Arial Narrow" : "Avenir Next Condensed", BODY = ARIAL ? "Arial" : "Helvetica Neue", W = 13.333, H = 7.5;
const OUT = ARIAL ? process.env.DECK_OUT || path.join(require("os").tmpdir(), "raseed_deck_arial.pptx")
  : path.join(__dirname, "Raseed_Lightfos_Tech4Bharat2026_round2.pptx");
const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE";
pres.author = "Team Lightfos";
pres.title = "Raseed, Team Lightfos, Tech4Bharat 2026, prototype round";

// Avenir Next Condensed has no rupee sign, so in a heading every "₹" is set in Helvetica Neue.
const rs = (text, o = {}) => text.split(/(₹)/).filter((t) => t.length)
  .map((t) => ({ text: t, options: t === "₹" ? { ...o, fontFace: BODY } : { ...o } }));
const tb = (s, text, o) => s.addText(text, { fontFace: BODY, fontSize: 12, color: X.ink, margin: 0, valign: "top", isTextBox: true, ...o });
const title = (s, text, o) => tb(s, rs(text), { fontFace: HEAD, bold: true, fontSize: 30, ...o });
const box = (s, o) => s.addShape(pres.ShapeType.rect, { line: { color: o.fill, width: 0.5 }, ...o, fill: { color: o.fill } });
function shot(s, file, x, y, w, h, frame = X.line) {   // a screenshot of the working demo, with a thin frame
  s.addShape(pres.ShapeType.rect, { x: x - 0.04, y: y - 0.04, w: w + 0.08, h: h + 0.08, fill: { color: X.white }, line: { color: frame, width: 1 } });
  s.addImage({ path: file, x, y, w, h });
}
// One text box per point; each point's height is guessed from its length (about 0.55 em a character in Helvetica
// Neue), so a long point pushes the next one down, or given as a third item where Keynote's render showed the line
// count (the guess runs a line long near a line's end). Returns where the next thing can start.
function stack(s, items, { x, y, w, size = 12, gap = 0.16, color = X.ink, lead = X.ink }) {
  const per = (size * 0.55) / 72, lh = (size * 1.22) / 72;
  for (const [l, rest, lines] of items) {
    const n = lines || Math.max(1, Math.ceil(((l + rest).length * per) / w));
    tb(s, [{ text: l, options: { bold: true, color: lead } }, { text: rest, options: { color } }], { x, y, w, h: n * lh + 0.04, fontSize: size });
    y += n * lh + gap;
  }
  return y;
}
const sub = (s, text) => tb(s, text, { x: 0.6, y: 1.08, w: 12.1, h: 0.35, fontSize: 13, color: X.grey });
const head = (s, text, x, y, w, o = {}) => tb(s, rs(text), { x, y, w, h: 0.34, fontFace: HEAD, bold: true, fontSize: 17, ...o });
const note = (s, text, x, y, w, h = 0.2) => tb(s, text, { x, y, w, h, fontSize: 8, color: X.grey });

// 1: the round-1 cover and problem, with the wedge under the name
{
  const s = pres.addSlide();
  s.background = { color: X.page1 };
  s.addImage({ path: A("orig-1.jpg"), x: 0, y: 0, w: W, h: H });
  s.addShape(pres.ShapeType.rect, { x: 0, y: 1.64, w: 7.13, h: H - 1.64, fill: { color: X.page1 }, line: { color: X.page1, width: 0.5 } });
  tb(s, "A family-confirmed, tamper-evident record of what the counter showed, made before the gold is melted.",
    { x: 0.6, y: 1.84, w: 6.3, h: 0.5, fontSize: 14, color: X.warm });
  tb(s, [...rs("A 5% cut on one wedding chain is ₹13,000."), { text: "", options: { breakLine: true } }, ...rs("The family can't check the numbers later.")],
    { x: 0.6, y: 2.52, w: 6.4, h: 0.95, fontFace: HEAD, bold: true, fontSize: 26, color: X.gold });
  tb(s, "Where it breaks", { x: 0.6, y: 3.8, w: 3, h: 0.24, fontSize: 12, bold: true, color: X.gold });
  [["Not itemised", "Deductions are often explained out loud."], ["Nothing to re-check", "The family can't reconstruct what was measured."],
   ["No proof either way", "An honest jeweller can't show a fair quote was fair."]].forEach(([h, t], i) => {
    const x = [0.6, 2.85, 4.95][i], w = [2.15, 2.0, 2.1][i];
    tb(s, h, { x, y: 4.06, w, h: 0.32, fontFace: HEAD, bold: true, fontSize: 17, color: X.redSoft });
    tb(s, t, { x, y: 4.42, w: w - 0.05, h: 0.45, fontSize: 11, color: X.soft });
  });
  tb(s, "Why it matters", { x: 0.6, y: 5.14, w: 3, h: 0.24, fontSize: 12, bold: true, color: X.gold });
  [["~₹1.6–2 lakh cr", ["of old gold recycled a year*"]], ["2–5%", ["typical “melting loss”", "deduction"]], [">50%", ["of Tanishq's sales", "involve old gold"]]].forEach(([n, l], i) => {
    const x = [0.6, 2.95, 4.95][i], w = [2.3, 1.95, 2.1][i];
    tb(s, rs(n), { x, y: 5.4, w, h: 0.38, fontFace: HEAD, bold: true, fontSize: 21, color: X.gold });
    tb(s, l.map((t, j) => ({ text: t, options: { breakLine: j < l.length - 1 } })), { x, y: 5.82, w: w - 0.05, h: 0.42, fontSize: 11, color: X.soft });
  });
  tb(s, "The headline is illustrative: 5% × 20 g × ₹13,020 per g (22K, ClearTax, 29 Oct 2026) = ₹13,020. *125–150 t (Deccan Herald) × ₹13,020 per g ≈ ₹1.63–1.95 lakh cr. 2–5%: IIFL Finance. >50%: BusinessLine, Apr 2026.",
    { x: 0.6, y: 6.43, w: 6.35, h: 0.5, fontSize: 9, color: X.dim });
  s.addNotes("Raseed, Team Lightfos, problem 2.1. In one line: Raseed creates a family-confirmed, tamper-evident record of what the counter showed before the gold is melted, so a dispute can be checked with evidence, not memory. The problem: in an old-gold exchange the weight, purity, rate and deductions are explained aloud, and the readings behind them aren't kept; once the gold is melted, nothing is left to re-check. The 13,000 rupees is illustrative: 5% of a 20-gram 22K chain at 13,020 rupees a gram. Photo: juggadery, Wikimedia Commons, CC BY-SA 2.0.");
}

// 2: the evidence, the round-1 page as submitted
{
  const s = pres.addSlide();
  s.addImage({ path: A("orig-2.jpg"), x: 0, y: 0, w: W, h: H });
  s.addNotes("The brief's six questions and what the evidence shows, as in round 1. LocalCircles' survey of 30 Apr 2025 had 62,000+ responses from 336 districts: 24% of recent buyers couldn't tell whether their piece was hallmarked, and only 18% knew a hallmark needs a 6-digit HUID; for balance, 73% in the same survey said hallmarking raised their trust. The 48% who said a jeweller had cheated them is LocalCircles' 2019 survey. The pilot question at the bottom is what the 10-shop pilot on slide 8 measures.");
}

// 3: the family's side, one exchange from the working demo, each step headed by what it produced
{
  const s = pres.addSlide();
  s.background = { color: X.paper };
  s.addImage({ path: A("photo_bangles.jpg"), x: 0, y: 0, w: 4.45, h: H, sizing: { type: "cover", w: 4.45, h: H } });
  s.addShape(pres.ShapeType.rect, { x: 0, y: 0, w: 4.45, h: H, fill: { color: X.dark, transparency: 22 }, line: { color: X.dark, transparency: 100 } });
  title(s, "A receipt nobody can quietly change.", { x: 0.45, y: 0.42, w: 3.75, h: 1.1, color: X.white, fontSize: 28 });
  // each step's text is kept to two lines at this width: Keynote sets about 50 characters a line here
  [["35.09 g, read on the phone", "The phone's own model reads the scale, offline, and locks once three frames agree."],
   ["91.60% used", "The meter read 91.27%, within 0.50% of the 916 hallmark, so the hallmark's figure is used."],
   ["₹3,94,202, every cut shown", "At the day's IBJA rate, less the posted 2% melting loss, read aloud in seven languages."],
   ["Confirmed by OTP", "The SMS carries these figures; the family shares its code only if they agree."],
   ["Receipt C93D-CQ5P", "Signed with the counter phone's own key, so any later change to it shows."],
  ].forEach(([h, t], i) => {
    const y = 1.72 + i * 0.88;
    tb(s, rs(h), { x: 0.45, y, w: 3.6, h: 0.3, fontFace: HEAD, bold: true, fontSize: 16, color: X.gold });
    tb(s, t, { x: 0.45, y: y + 0.31, w: 3.6, h: 0.4, fontSize: 11, color: X.white });
  });
  tb(s, [{ text: "Our AI reads the instruments,", options: { breakLine: true } }, { text: "never the gold." }], { x: 0.45, y: 6.16, w: 3.8, h: 0.62, fontFace: HEAD, bold: true, fontSize: 17, color: X.gold });
  tb(s, "Photo: Sri Veerabadra Jewellers, Wikimedia Commons, CC0", { x: 0.45, y: 7.1, w: 3.8, h: 0.2, fontSize: 8, color: X.soft });

  const c = size(A("counter.png")), cw = 2.6, ch = cw * c.h / c.w;
  shot(s, A("counter.png"), 4.8, 0.55, cw, ch);
  tb(s, "The bill, read from the scale's photo", { x: 4.8, y: 0.55 + ch + 0.14, w: 3.0, h: 0.24, bold: true, fontSize: 11 });

  const rx = 7.85, rw = 4.88;
  head(s, "What the family gets", rx, 0.55, rw);
  [["A receipt on their phone, ", "by SMS or WhatsApp, with a link that opens the check, or an 8-character code any phone can check."],
   ["A printout with a QR: ", "the checker reads the printed figures back and compares them with what was signed."],
   ["A say before melting: ", "if they disagree, the receipt records it and the piece stays unmelted until a BIS-recognised centre re-tests it."],
  ].forEach(([l, t], i) => tb(s, [{ text: l, options: { bold: true } }, { text: t }], { x: rx, y: 0.97 + i * 0.58, w: rw, h: 0.42, fontSize: 12 }));
  head(s, "What it proves", rx, 3.05, rw);
  tb(s, [{ text: "Proves: ", options: { bold: true, color: X.green } }, { text: "the record hasn't changed since the family confirmed it." }], { x: rx, y: 3.47, w: rw, h: 0.24, fontSize: 12 });
  tb(s, [{ text: "Doesn't prove: ", options: { bold: true, color: X.red } }, { text: "that the scale or meter showed the truth. Display photos, the melt check and a re-test help check that." }],
    { x: rx, y: 3.85, w: rw, h: 0.42, fontSize: 12 });
  head(s, "Why not just a bill?", rx, 4.8, rw, { fontSize: 15 });
  box(s, { x: rx, y: 5.18, w: 2.36, h: 0.8, fill: X.white });
  tb(s, [{ text: "Bill: ", options: { bold: true } }, { text: "records the sale, not the readings or how the old gold was valued." }], { x: rx + 0.12, y: 5.27, w: 2.14, h: 0.62, fontSize: 10 });
  box(s, { x: rx + 2.52, y: 5.18, w: 2.36, h: 0.8, fill: X.tan });
  tb(s, [{ text: "Raseed: ", options: { bold: true } }, { text: "the readings and every cut, confirmed by the family, then signed." }], { x: rx + 2.64, y: 5.27, w: 2.14, h: 0.62, fontSize: 10 });
  tb(s, "Every instrument reading in the demo shop is simulated and labelled so. The screen is from the working demo.", { x: rx, y: 6.32, w: rw, h: 0.4, fontSize: 10, color: X.grey });
  s.addNotes("The family's side, as built, with one exchange from the working demo: a 22K chain. The model on the phone read 35.09 g from the scale's photo. The meter read 91.27%, within 0.50% of the 916 hallmark, so 91.60% is used. At the day's IBJA rate of 12,514.50 rupees a gram for 24K, that is 4,02,247 rupees, less the posted 2% melting loss of 8,045, so the family receives 3,94,202. The figures are read aloud in six Indian languages and English. The family confirms by OTP, whose SMS carries these figures and counts only while the bill still says them, or in person after the read-aloud. If they disagree, the receipt is signed as disputed and the piece stays unmelted until a BIS-recognised centre re-tests it. A typed figure is labelled typed on the receipt, and a jeweller's touchstone estimate is named as one. The receipt goes by SMS or WhatsApp with a link, and its 8-character code can be checked from any phone. The demo's instrument readings are simulated and labelled.");
}

// 4: what the record proves, and what runs where (the architecture moved here from the closing slide)
{
  const s = pres.addSlide();
  s.background = { color: X.paper };
  title(s, "We show what we can prove, and what we can't.", { x: 0.6, y: 0.42, w: 12.2, h: 0.6 });
  sub(s, "A signed receipt shows the record wasn't changed after the family confirmed it. It doesn't show the readings were true.");
  const hd = (t) => ({ text: t, options: { bold: true, color: X.white, fill: { color: X.dark } } });
  const row = (a, b, c) => [{ text: a, options: { bold: true } }, { text: b }, { text: c, options: { color: X.red } }];
  s.addTable([
    [hd("Evidence"), hd("✓ Raseed keeps"), hd("✗ Needs independent checking")],
    row("Hallmark photo", "The mark seen at intake", "Genuine purity, and the HUID's record on BIS CARE"),
    row("Scale reading", "The weight shown, its photo, and the scale's Legal Metrology certificate", "That it was this shop's scale, and accurate on the day"),
    row("Meter reading", "The surface purity shown, and its photo", "Purity deep inside the piece"),
    row("Family's OTP", "That the family's phone got these figures and the code came back", "A legal signature"),
    row("Signed receipt", "That nothing changed after signing", "Whether a reading was false"),
  ], { x: 0.6, y: 1.62, w: 7.3, colW: [1.5, 3.0, 2.8], rowH: [0.36, 0.5, 0.5, 0.5, 0.5, 0.5], fontFace: BODY, fontSize: 11, color: X.ink,
    fill: { color: X.white }, border: { type: "solid", pt: 0.75, color: X.line }, margin: [0.05, 0.1, 0.05, 0.1], valign: "middle" });
  stack(s, [
    ["Hallmark grade: ", "used only when the meter agrees within 0.5%. A disputed piece is held for a re-test at a BIS-recognised centre before melting.", 2],
    ["What the record can't show: ", "that the photos are of this shop's instruments at that moment. They are kept for the owner, and readings that run high come up short at the melt (next slide).", 2],
    ["Privacy: ", "the record keeps only the last two digits of the family's number, and the public check shows no photos or names. A pilot also needs owner sign-in, a retention period and deletion on request.", 3],
  ], { x: 0.6, y: 4.86, w: 7.3, size: 12, gap: 0.18 });

  const bx = 8.3, bw = 4.43;
  head(s, "What runs where", bx, 1.62, bw);
  [["On the counter phone, offline", "Reads the displays with the 1.6 MB model, builds the bill and signs the receipt with a P-256 key the phone made, which the app can't export. Receipts queue until there is signal. The read-aloud uses the phone's own voices, offline once a language is installed."],
   ["Needs the network", "The OTP and the receipt by SMS or WhatsApp, the day's IBJA rate, revoking a lost phone's key, and the public check."],
   ["On the server, when the phone syncs", "Checks each signature, number and chain against the phone's enrolled key. Gaps, a HUID seen on two different pieces and cuts above policy go to the owner to review."],
  ].forEach(([h, t], i) => {
    const y = [2.02, 3.66, 4.92][i], hh = [1.5, 1.12, 1.2][i];
    box(s, { x: bx, y, w: bw, h: hh, fill: X.white });
    tb(s, h, { x: bx + 0.16, y: y + 0.12, w: bw - 0.32, h: 0.3, fontFace: HEAD, bold: true, fontSize: 15 });
    tb(s, t, { x: bx + 0.16, y: y + 0.46, w: bw - 0.32, h: hh - 0.54, fontSize: 11 });
  });
  note(s, "The web app keeps its key in the browser's key store; an Android build would keep it in the phone's Keystore.", bx, 6.3, bw, 0.36);
  s.addNotes("What the record proves, and what runs where. A valid signature proves the record hasn't changed since the family confirmed it, and that a counter phone the shop set up signed it; it doesn't prove the scale or meter was accurate, or the gold's true purity. On the phone, offline: the 1.6 MB reader, the bill, the read-aloud (in the phone's own voices, once a language is installed), and signing with an ECDSA P-256 key the phone made, which the app can't export; receipts queue on the phone until the server can be reached. Each receipt is numbered and chained to the phone's previous one, carries its time, and holds the SHA-256 fingerprint of each display photo, so a swapped photo shows. The OTP shows the family's phone got these figures and the code came back, once an SMS gateway sends it (the demo also shows the code on screen); it isn't a legal signature. On the server, every synced receipt gets 8 checks: signature, numbering, chain, HUID, cut against policy, photos, family and melt. A numbering gap or a broken chain raises an alert, a deterrent rather than a guarantee. A lost phone's key is revoked for new receipts, and the receipts it signed before still verify. A HUID on two different pieces is an alert to review: resale or repair can explain it, and official HUID checks stay with BIS CARE. A touchstone-only shop's figure is labelled the jeweller's estimate. Privacy: the signed record keeps the family's number masked to its last two digits, its photos are of the displays and the hallmark, and the public check shows no photos or names. The demo's owner view opens without sign-in so judges can look; a pilot needs owner sign-in, a retention period and deletion on request.");
}

// 5: the jeweller's side: every melt is matched to the counters, and a flag is for the owner to review
{
  const s = pres.addSlide();
  s.background = { color: X.paper };
  title(s, "Know every gram that came in, at every counter.", { x: 0.6, y: 0.42, w: 12, h: 0.6 });
  sub(s, "When the shop melts what it bought, the bar shows what was really in the pieces. Raseed matches it to the gold each counter paid for.");
  stack(s, [
    ["Patterns, not one melt: ", "a counter is flagged only when its pieces come up short beyond the shop's 0.5% tolerance with 95% confidence, which takes several melts.", 4],
    ["The meter before the staff: ", "when every counter comes up short alike, the meter or the melting is flagged instead.", 3],
    ["It catches what a photo can't: ", "a counter that photographs another display, or whose readings run high, still comes up short at the melt.", 3],
    ["A flag starts a review: ", "the owner checks the receipts and their photos, or asks for a re-test. Cuts above the posted policy need the owner's PIN.", 3],
  ], { x: 0.6, y: 1.8, w: 4.25, size: 13, gap: 0.34 });
  const m = size(A("melt.png"));
  shot(s, A("melt.png"), 5.25, 1.6, 7.3, 7.3 * m.h / m.w);
  note(s, "The owner's melt page in the demo. Its readings and melts are simulated, with Counter 1 set to come up about 1.5% short.", 5.25, 7.05, 7.3, 0.3);
  s.addNotes("The jeweller's side, as built. When the shop melts what it bought, the bar's weight and purity are matched to the fine gold each counter counted in. The split is a least-squares fit over the melts, with a 95% band that stays wide while the melts are few; it says nothing until there are at least two more melts than counters. A counter is flagged short only when its band clears the shop's tolerance (0.5% in the demo). When every counter is off alike, the meter or the melting is flagged instead. Otherwise each counter reads within, or unclear. A flag asks the owner to look at the receipts and their display photos, or to have a piece re-tested; nothing is decided automatically. On simulated shops (next slide), after 14 melts a counter 1.5% short was flagged in 91% of 300 two-counter shops, and with every counter honest for 90 days a counter was wrongly flagged in 1 of 600 shops. Also on this side: a second purity reading when the meter and the hallmark differ by more than 0.5%, or there is no hallmark, and an expert check before melting if the two disagree; a hidden metal on the shop's XRF report (iridium, ruthenium, osmium or rhenium) puts a warning on the bill and offers to settle on the melted bar; a HUID register; cash and PAN warnings; the CSV export. Government checks are leaned on without claiming any approval: the BIS hallmark and HUID, the scale's Legal Metrology certificate as the shop declares it, and the National Consumer Helpline (1915) after a dispute.");
}

// 6: the prototype evaluation, each figure defined
{
  const s = pres.addSlide();
  s.background = { color: X.paper };
  title(s, "Prototype tests: 99.8% exact, 1 wrong lock in 1,800.", { x: 0.6, y: 0.42, w: 12.2, h: 0.6 });
  sub(s, "On displays the model never saw in training: synthetic, simulated, and 39 real photos of one jeweller's XRF reports.");
  [["99.8%", "of 3,600 synthetic scale, meter and printout displays read exactly: every digit and the decimal point."],
   ["97.3%", "of 1,800 simulated tries, a phone filming a laptop's test screen, locked a reading within 3 seconds. 1 lock was wrong."],
   ["199 of 200", "pen-edited printouts caught at normal and moderate angles; the other asked for a retake. No clean one was called altered."],
   ["9 in 7,200", "still photos read wrong once nine nearby framings must agree, down from 88. 81 asked for a retake."],
  ].forEach(([big, txt], i) => {
    const x = 0.6 + i * 3.08;
    s.addShape(pres.ShapeType.line, { x, y: 1.72, w: 2.85, h: 0, line: { color: X.goldDeep, width: 1.5 } });
    tb(s, big, { x, y: 1.85, w: 2.85, h: 0.75, fontFace: HEAD, bold: true, fontSize: 40, color: X.goldDeep });
    tb(s, txt, { x, y: 2.68, w: 2.8, h: 1.3, fontSize: 12 });
  });
  head(s, "Real photos: one jeweller's XRF reports", 0.6, 4.18, 5.93);
  stack(s, [
    ["39 of 39 purities and karats right ", "from WhatsApp photos of the shop's report screen; 18 were new to the reader."],
    ["Other metals: ", "31 tables read, 8 declined, none wrong. A hidden metal was flagged on 10 of the 12 reports with one, and never on a report without."],
  ], { x: 0.6, y: 4.6, w: 5.93, size: 12, gap: 0.12 });
  head(s, "The melt check, on simulated shops", 6.76, 4.18, 5.93);
  stack(s, [
    ["After 14 melts, ", "a counter whose pieces came up 1.5% short was flagged in 91% of 300 two-counter shops."],
    ["With every counter honest ", "for 90 days, a counter was wrongly flagged in 1 of 600 shops."],
  ], { x: 6.76, y: 4.6, w: 5.93, size: 12, gap: 0.12 });
  box(s, { x: 0.6, y: 6.1, w: 12.09, h: 0.66, fill: X.tan });
  tb(s, [
    { text: "Speed: ", options: { bold: true } },
    { text: "about 19 ms a read in Chrome on a laptop, and about 105 ms with the laptop slowed six times to stand in for a cheap phone. " },
    { text: "Not yet measured: ", options: { bold: true } },
    { text: "photos of real shop scales and meters, a real shop's melts, real disputes, and how long an exchange takes." },
  ], { x: 0.75, y: 6.19, w: 11.8, h: 0.5, fontSize: 11 });
  note(s, "Sources: results/ in github.com/pajiala99/raseed (model_metrics, screen_test, capture_test, tamper_check, xrf_whatsapp, melt_match) and docs/MODEL_CARD.md, each with the script that made it.", 0.6, 6.92, 12.1);
  s.addNotes("Problem 2.1 is judged on measured performance, so every figure here is a prototype test, in the repository's results folder with the script that made it. Exact means every digit and the decimal point right. The reader: 99.8% exact on 3,600 held-out synthetic displays (LCD and LED scales and meters, and printouts); the 8-bit model is 1.6 MB, 1,553,132 parameters. A lock is the live camera settling on a value: three matching frames in a row at confidence 0.75 or more, then nine nudged framings that agree. 97.3% of 1,800 simulated tries locked within 3 seconds, 1 wrongly; a second set gave 96.7%, 2 wrong. Capture is one press on a still photo: 9 wrong readings in 7,200 once the nine framings must agree, down from 88 without, and 81 asked for a retake. The tamper check: 199 of 200 pen-edited printouts caught at normal and moderate angles, the other asked for a retake, no clean printout called altered in 450 photos; on new printouts, 400 of 400. The real photos: 39 WhatsApp photos of one jeweller's XRF report screen, 39 different tests. The same model, not retrained, read the purity and karat right in all 39, the table of other metals in 31 (8 declined, none wrong), and warned about a hidden metal on 10 of the 12 reports that show one, never on one without. The reader's rules were set on 21 of these photos, so 18 are new to it. Made harder (turned, shrunk, blurred, saved again as JPEG), the purity was right in 34 to 39 of 39 for each change, the rest declined. The melt check is measured on simulated shops with the server's own split (model/melt_sim.py, 300 shops a setting, one melt a day). The read-aloud was checked with native speakers of each of its seven languages. Where it goes wrong: a display cut at the frame's edge is read as what is left (25.68 as 5.68), which the nine-framing check catches; a faint LCD segment can make a 1 look like a 7, so a value needs three matching frames, and staff and family check it. The speed on a cheap phone is a laptop slowed six times, not a phone. Not yet measured: real shop scales and meters, real melts, real disputes, and the time an exchange takes.");
}

// 7: who pays, and why a jeweller would
{
  const s = pres.addSlide();
  s.background = { color: X.paper };
  title(s, "₹999 a month from the jeweller. Free for the family.", { x: 0.6, y: 0.42, w: 12.2, h: 0.6 });
  sub(s, "The family uses it free. The owner pays to know what each counter paid for, and to have a record that stands up later.");
  head(s, "Who pays", 0.6, 1.6, 6);
  [["Families", "Free: every receipt, the SMS or WhatsApp link, and the check.", X.white],
   ["Jewellers", "₹999 a month a shop: the owner's view and alerts, the melt check, the HUID register and the CSV.", X.tan],
  ].forEach(([who, what, fill], i) => {
    const y = 2.0 + i * 0.7;
    box(s, { x: 0.6, y, w: 6.1, h: 0.62, fill });
    tb(s, who, { x: 0.75, y: y + 0.19, w: 1.5, h: 0.3, bold: true, fontSize: 12, color: X.goldDeep });
    tb(s, what, { x: 2.2, y: y + 0.08, w: 4.4, h: 0.48, fontSize: 12, valign: "middle" });
  });
  tb(s, "Lenders are outside this plan: a later option, only with the family's consent.", { x: 0.6, y: 3.44, w: 6.1, h: 0.22, fontSize: 11, color: X.grey });
  [["Revenue TAM", "₹249 cr a year, an upper bound"], ["SAM", "shops that buy old gold with a meter or XRF, first counted in the pilot district"], ["SOM, year 1", "100 retained shops ≈ ₹12 lakh a year"]].forEach(([k, v], i) => {
    const x = 0.6 + i * 2.07;
    box(s, { x, y: 3.82, w: 1.96, h: 1.06, fill: X.white });
    tb(s, k, { x: x + 0.12, y: 3.89, w: 1.76, h: 0.22, bold: true, fontSize: 10, color: X.goldDeep });
    tb(s, v, { x: x + 0.12, y: 4.11, w: 1.76, h: 0.7, bold: true, fontSize: 10 });
  });

  box(s, { x: 7.0, y: 1.6, w: 5.73, h: 3.28, fill: X.white });
  head(s, "Why a jeweller pays", 7.18, 1.72, 5.4);
  stack(s, [
    ["One counter reading high is costly: ", "1.5% over on one 20 g chain pays out about ₹3,900 too much, four months of Raseed. The melt check finds that pattern."],
    ["Exchange is where the next sale is made: ", "over half of Tanishq's sales involve old gold. An independent shop can show the same family a record they can check."],
    ["A dispute months later ", "meets a receipt the family confirmed, with the display photos fingerprinted inside it."],
  ], { x: 7.18, y: 2.14, w: 5.4, size: 12, gap: 0.14 });

  [["Billing software and POS", "the sale, not the readings or the cuts", X.white], ["A photo on WhatsApp", "a display, with nothing tying it to the deal", X.white],
   ["Chain-store karatmeter reports", "trusted only inside that chain", X.white], ["BIS CARE app", "the official HUID check; Raseed works alongside it", X.white],
   ["Raseed", "the readings, the cuts and the family's yes, signed before melting", X.tan],
  ].forEach(([h, t, fill], i) => {
    const x = 0.6 + i * 2.437;
    box(s, { x, y: 5.08, w: 2.34, h: 0.78, fill });
    tb(s, [{ text: h, options: { bold: true, breakLine: true } }, { text: t }], { x: x + 0.1, y: 5.13, w: 2.16, h: 0.68, fontSize: 10, valign: "middle" });
  });
  stack(s, [
    ["Moat, if pilots work: ", "each shop's signed history of receipts and melts, which a billing vendor can't copy."],
    ["Go to market: ", "a 10-shop pilot, then one district for retention, then jewellers' associations and billing-software partners."],
  ], { x: 0.6, y: 6.06, w: 12.13, size: 11, gap: 0.06 });
  note(s, "TAM: 2.08 lakh jewellers (Millennium Post) × ₹999 × 12 ≈ ₹249 cr, an upper bound. SOM: 100 × ₹999 × 12 ≈ ₹12 lakh. ₹3,900 is illustrative: 1.5% × 20 g × ₹13,020 per g (22K, ClearTax, 29 Oct 2026) ≈ ₹3,906, about 3.9 × ₹999. Tanishq: BusinessLine, Apr 2026. Price, SAM, SOM and pass marks are targets to test in pilots.", 0.6, 6.86, 12.13, 0.36);
  s.addNotes("Who pays, and why each would. Families never pay. The owner pays 999 rupees a month a shop for the owner's view and alerts, the melt check, the HUID register and the CSV export; 249 crore is that price for every jeweller, an upper bound. The serviceable market is defined, not yet counted: shops in the pilot district that buy old gold with a purity meter or an XRF machine. Why a jeweller pays: a counter whose readings run 1.5% high on one 20-gram 22K chain at 13,020 rupees a gram pays out about 3,906 rupees too much, about four months of Raseed; the melt check finds that pattern across melts. Over half of Tanishq's sales involve old gold (BusinessLine, Apr 2026, as on slide 1); Tata's own newsroom put exchange at about 35% of sales in Oct 2025, and 38 to 40% in its festive offer. Exchange is where a chain makes its next sale, the moment Raseed covers for an independent shop. A dispute later meets a receipt the family confirmed. For context, not revenue: about 1.6 to 2 lakh crore rupees of old gold is recycled a year. Lenders stay outside the plan; they would value the same record later, with the family's consent. The moat is each shop's signed receipts with every melt matched back to them. The price, the serviceable market, the year-1 goal and the pilot pass marks come from the round-1 plan and stay untested until the pilot.");
}

// 8: the live tamper test as the close, with the pilot it asks for
{
  const s = pres.addSlide();
  s.background = { color: X.dark };
  title(s, "Change one printed digit, and the checker says Altered.", { x: 0.55, y: 0.38, w: 12.2, h: 0.6, color: X.white, fontSize: 28 });
  const k = size(A("check.png")), kw = 5.5, kh = kw * k.h / k.w;
  shot(s, A("check.png"), 0.59, 1.22, kw, kh, X.panel);
  tb(s, "The jury test on the live demo: one pen stroke turned the signed 382460 into 388460, and the checker read the paper with the same model and named the figure.",
    { x: 0.55, y: 1.22 + kh + 0.18, w: 5.6, h: 0.6, fontSize: 11, color: X.soft });

  const rx = 6.75, rw = 6.0;
  s.addImage({ path: A("qr_demo.png"), x: rx, y: 1.22, w: 1.25, h: 1.25 });
  tb(s, [
    { text: "Try it", options: { fontFace: HEAD, bold: true, fontSize: 16, color: X.gold, breakLine: true } },
    { text: "raseed-dfym.onrender.com/verify/, then Jury test", options: { fontSize: 12, color: X.white, breakLine: true } },
    { text: "Code and every measurement: github.com/pajiala99/raseed", options: { fontSize: 10, color: X.soft } },
  ], { x: rx + 1.45, y: 1.3, w: rw - 1.45, h: 1.1 });
  stack(s, [
    ["Built and live: ", "the counter app, the checker, the owner's view with the melt check, and 258 automated tests."],
    ["Simulated, and labelled: ", "instrument readings and the demo shop's melts. The OTP also shows on screen, since the demo has no SMS gateway yet."],
  ], { x: rx, y: 2.75, w: rw, size: 12, gap: 0.1, color: X.white, lead: X.gold });
  head(s, "Next: a 10-shop pilot", rx, 3.78, rw, { color: X.gold });
  tb(s, "It passes if at least 90% of display photos are usable, an exchange takes under 90 seconds, at least 70% of families can explain the cuts, and dispute revisits fall 20% per 100 exchanges against a four-week baseline.",
    { x: rx, y: 4.16, w: rw, h: 0.82, fontSize: 12, color: X.white });
  tb(s, [{ text: "Our ask: ", options: { bold: true, color: X.gold } }, { text: "introductions to independent jewellers who buy old gold, for that pilot.", options: { color: X.white } }],
    { x: rx, y: 5.08, w: rw, h: 0.24, fontSize: 12 });
  box(s, { x: rx, y: 5.5, w: rw, h: 1.62, fill: X.panel });
  tb(s, "Raseed creates a family-confirmed, tamper-evident record of what the counter showed before the gold is melted, so a dispute can be checked with evidence, not memory.",
    { x: rx + 0.2, y: 5.62, w: rw - 0.4, h: 0.9, fontFace: HEAD, bold: true, fontSize: 17, color: X.white });
  tb(s, "Team Lightfos", { x: rx + 0.2, y: 6.68, w: rw - 0.4, h: 0.32, fontFace: HEAD, bold: true, fontSize: 16, color: X.gold });
  s.addNotes("The close is the live test. On the checker's Jury test tab is a signed receipt from the demo shop: tap any digit of the four large figures to add a pen stroke, then scan. The checker finds the QR, reads the printed figures with the same model, and compares them with the signed record; here the payout's 2 became an 8, and it shows the printed 388460 against the signed 382460. Remove the strokes and it reads valid. In tests, 199 of 200 pen-edited printouts were caught at normal and moderate angles, and no clean printout was called altered. Built and live: the counter app, the checker with camera scan, the owner's view with the melt check, simulated instruments to test with, and 258 automated tests. Simulated and labelled: every instrument reading in the demo shop, and its melts. The OTP's SMS is real, sent from the counter phone's own messages app, but the code also shows on screen because the demo has no SMS gateway; a pilot needs one. HUIDs are matched against the shop's own register only, the official check stays with BIS CARE, and the demo shop's HUIDs are made up. The pilot's pass marks are the round-1 plan's. The ask: introductions to independent jewellers who buy old gold. Our AI reads the instruments, never the gold.");
}

// pptxgenjs zips with folder entries, which some cloud viewers refuse; re-zip without them
const JSZip = require(require.resolve("jszip", { paths: [path.dirname(require.resolve("pptxgenjs"))] }));
pres.write({ outputType: "nodebuffer" }).then(async (buf) => {
  const src = await JSZip.loadAsync(buf), out = new JSZip();
  for (const f of Object.values(src.files)) if (!f.dir) out.file(f.name, await f.async("nodebuffer"), { createFolders: false });
  fs.writeFileSync(OUT, await out.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }));
  console.log("wrote", path.relative(process.cwd(), OUT));
});
