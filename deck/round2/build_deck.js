// Raseed deck for the prototype round: 8 slides. Slides 1, 2 and 4 are the round-1 pages exactly as submitted
// (still true, so unchanged); 3, 5, 6, 7 and 8 are rebuilt for what was built and measured (6 since 7 Dec, and
// on 7 Dec night 5 to 8 for the melt check: slide 5's screen is now the owner's melt page). Run:
//   NODE_PATH=<a node_modules with pptxgenjs> node deck/round2/build_deck.js
// 12 Dec (Windows laptop): the latest results and screens. Slide 7 has the 39 WhatsApp photos of one jeweller's XRF
// reports (18 new to the reader) and the same photos made harder; slide 5 the hidden-metal warning; slides 3 and 8
// "six Indian languages and English" and 258 tests; the three screens are in the 10-11 Dec look, each drawn in its
// own shape (png() reads it). With DECK_FONTS=arial the script writes a look-alike copy in Arial Narrow and Arial
// (Arial has Helvetica's widths) to DECK_OUT, for a machine without the Mac fonts; the deck itself is always written
// in the Mac fonts.
const path = require("path");
const pptxgen = require("pptxgenjs");

const A = (f) => path.join(__dirname, "assets", f);
const png = (f) => { const b = require("fs").readFileSync(A(f)); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) }; };   // a PNG's size, from its header
const X = { dark: "1A1714", panel: "2A2520", gold: "E3AD3F", goldDeep: "B8862B", paper: "F6F3EE", tan: "F6ECD8",
  ink: "1A1714", grey: "6E6A64", line: "E7E2DA", white: "FFFFFF", red: "B3261E", green: "21774E", soft: "D8D2C8" };
const ARIAL = process.env.DECK_FONTS === "arial";   // the look-alike copy, to look at on a machine without the Mac fonts
const HEAD = ARIAL ? "Arial Narrow" : "Avenir Next Condensed", BODY = ARIAL ? "Arial" : "Helvetica Neue", W = 13.333, H = 7.5;
const OUT = ARIAL ? process.env.DECK_OUT || path.join(require("os").tmpdir(), "raseed_deck_arial.pptx")
  : path.join(__dirname, "Raseed_Lightfos_Tech4Bharat2026_round2.pptx");
const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE";
pres.author = "Team Lightfos";
pres.title = "Raseed, Team Lightfos, Tech4Bharat 2026, prototype round";

const tb = (s, text, o) => s.addText(text, { fontFace: BODY, fontSize: 12, color: X.ink, margin: 0, valign: "top", isTextBox: true, ...o });
const title = (s, text, o) => tb(s, text, { fontFace: HEAD, bold: true, fontSize: 30, ...o });
const box = (s, o) => s.addShape(pres.ShapeType.rect, { line: { color: o.fill, width: 0.5 }, ...o, fill: { color: o.fill } });
function original(n) {
  const s = pres.addSlide();
  s.addImage({ path: A(`orig-${n}.jpg`), x: 0, y: 0, w: W, h: H });
  return s;
}
function shot(s, file, x, y, w, h) {   // a screenshot of the live demo, with a thin frame
  s.addShape(pres.ShapeType.rect, { x: x - 0.04, y: y - 0.04, w: w + 0.08, h: h + 0.08, fill: { color: X.white }, line: { color: X.line, width: 1 } });
  s.addImage({ path: A(file), x, y, w, h });
}
const lines = (items, o = {}) => items.flatMap(([lead, rest], i) => [
  { text: lead, options: { bold: true, color: o.lead || X.ink } },
  { text: rest, options: { color: o.color || X.ink, breakLine: i < items.length - 1, paraSpaceAfter: o.gap ?? 6 } },
]);
// One text box per point, as Keynote's import drops the space after a paragraph: the gaps are set by position. Each
// point's height is estimated from its length (about 0.55 em a character in Helvetica Neue), so a long point pushes
// the next one down. Returns where the next thing can start.
function stack(s, items, { x, y, w, size = 12, gap = 0.16 }) {
  const per = (size * 0.55) / 72, lh = (size * 1.22) / 72;
  for (const [lead, rest] of items) {
    const n = Math.max(1, Math.ceil(((lead + rest).length * per) / w));
    tb(s, [{ text: lead, options: { bold: true } }, { text: rest }], { x, y, w, h: n * lh + 0.04, fontSize: size });
    y += n * lh + gap;
  }
  return y;
}

// 1, 2: the problem and the evidence, as submitted
original(1);
original(2);

// 3: the family's side, now with the app as built
{
  const s = pres.addSlide();
  s.background = { color: X.paper };
  s.addImage({ path: A("photo_bangles.jpg"), x: 0, y: 0, w: 4.45, h: H, sizing: { type: "cover", w: 4.45, h: H } });
  s.addShape(pres.ShapeType.rect, { x: 0, y: 0, w: 4.45, h: H, fill: { color: X.dark, transparency: 22 }, line: { color: X.dark, transparency: 100 } });
  title(s, "A receipt nobody can quietly change.", { x: 0.45, y: 0.42, w: 3.75, h: 1.2, color: X.white, fontSize: 28 });
  const steps = [
    ["Capture", "Photos of the piece, its hallmark, the scale display and the meter screen."],
    ["AI reads", "Live, on the phone. A value locks when three frames agree and nine nearby framings agree too. Typed values are labelled."],
    ["Itemise + explain", "The day's IBJA rate with its time, then every cut against the posted policy, read aloud in six Indian languages and English."],
    ["Confirm", "By OTP, or in person after the read-aloud. The family can disagree, and the piece is held for a re-test."],
    ["Verify", "Scan the printout, or tap the link in the SMS or WhatsApp message. Change one printed digit and the checker says Altered."],
  ];
  tb(s, steps.flatMap(([h, t], i) => [
    { text: h, options: { fontFace: HEAD, bold: true, fontSize: 16, color: X.gold, breakLine: true } },
    { text: t, options: { fontSize: 11, color: X.white, breakLine: i < steps.length - 1, paraSpaceAfter: 7 } },
  ]), { x: 0.45, y: 1.82, w: 3.6, h: 4.45 });
  tb(s, [{ text: "Our AI reads the instruments,", options: { breakLine: true } }, { text: "never the gold." }], { x: 0.45, y: 6.34, w: 3.8, h: 0.62, fontFace: HEAD, bold: true, fontSize: 17, color: X.gold });
  tb(s, "Photo: Sri Veerabadra Jewellers, Wikimedia Commons, CC0", { x: 0.45, y: 7.1, w: 3.8, h: 0.2, fontSize: 8, color: X.soft });

  const c = png("counter.png"), k = png("check.png"), kh = Math.min(3.0, 3.45 * k.h / k.w);   // the jury test at most 3 in high, so its caption keeps its place
  shot(s, "counter.png", 4.85, 0.6, 2.45, 2.45 * c.h / c.w);
  tb(s, "The bill, read from the scale's photo", { x: 4.85, y: 6.02, w: 2.6, h: 0.3, bold: true, fontSize: 12 });
  shot(s, "check.png", 7.6, 0.6, kh * k.w / k.h, kh);
  tb(s, "One pen stroke, and the checker says Altered", { x: 7.6, y: 3.74, w: 5.45, h: 0.3, bold: true, fontSize: 12 });
  tb(s, lines([
    ["Jury test: ", "open /verify/ on the live demo, tap a printed digit to add a pen stroke, then scan the printout."],
    ["Every reading in the demo shop is marked SIMULATED. ", "These screens come from the working demo."],
    ["Feature phone? ", "The SMS carries an 8-character receipt code that any phone can check."],
  ], { color: X.grey, gap: 8 }), { x: 7.6, y: 4.14, w: 5.45, h: 1.6, fontSize: 12 });
  tb(s, [
    { text: "What it proves", options: { fontFace: HEAD, bold: true, fontSize: 17, breakLine: true, paraSpaceAfter: 6 } },
    { text: "Proves: ", options: { bold: true, color: X.green } },
    { text: "the record hasn't changed since the family confirmed it.", options: { breakLine: true, paraSpaceAfter: 8 } },
    { text: "Doesn't prove: ", options: { bold: true, color: X.red } },
    { text: "that the scale or meter showed the truth. The scale's Legal Metrology certificate, display photos, owner alerts and a re-test before melting cover that." },
  ], { x: 11.3, y: 0.6, w: 1.8, h: 3.5, fontSize: 11 });
  tb(s, "Why not just a bill?", { x: 7.6, y: 5.98, w: 3.5, h: 0.3, fontFace: HEAD, bold: true, fontSize: 15 });
  box(s, { x: 7.6, y: 6.38, w: 2.6, h: 0.68, fill: X.white });
  tb(s, [{ text: "Bill: ", options: { bold: true } }, { text: "records the sale, not the readings or how the old gold was valued." }], { x: 7.72, y: 6.47, w: 2.4, h: 0.55, fontSize: 10 });
  box(s, { x: 10.35, y: 6.38, w: 2.7, h: 0.68, fill: X.tan });
  tb(s, [{ text: "Raseed: ", options: { bold: true } }, { text: "signed, family-confirmed, evidence-labelled." }], { x: 10.47, y: 6.47, w: 2.5, h: 0.55, fontSize: 10 });
  s.addNotes("The family's side, as built. The left column is the flow; the screens come from the working demo: the itemised bill with the weight read by the on-phone model, and the jury test, where one pen stroke turns the printout into Altered.");
}

// 4: the trust boundary, as submitted
original(4);

// 5: the jeweller's side, with the owner's view as built. 12 Dec: four points instead of seven, in larger type, and no
// pilot box (the pass marks are on slide 6); what left the slide is in the notes.
{
  const s = pres.addSlide();
  s.background = { color: X.paper };
  title(s, "Know every gram that came in, at every counter.", { x: 0.6, y: 0.42, w: 12, h: 0.6 });
  tb(s, "Chains' share of jewellery sales grew from 22% to 36–38%. Raseed gives independent shops evidence at their own counter.", { x: 0.6, y: 1.08, w: 12, h: 0.35, fontSize: 13, color: X.grey });
  stack(s, [
    ["Every melt checks the counters: ", "a counter whose pieces keep coming up short is named."],
    ["Purity gets a second look: ", "a second reading when the meter and hallmark differ, and a hidden metal on the shop's XRF report is flagged on the bill."],
    ["Cuts follow the posted policy: ", "exceptions need the owner, and unusual cuts raise an alert."],
    ["Built on government checks: ", "BIS hallmark and HUID, the scale's Legal Metrology certificate, the consumer helpline (1915)."],
  ], { x: 0.6, y: 1.8, w: 4.2, size: 14, gap: 0.34 });
  tb(s, "Chains' share of jewellery sales, FY19–FY25: Multibagg (Oct 2026)", { x: 0.6, y: 7.1, w: 4, h: 0.2, fontSize: 8, color: X.grey });
  const m = png("melt.png");
  shot(s, "melt.png", 5.25, 1.6, 7.3, 7.3 * m.h / m.w);
  tb(s, "The owner's melt page in the demo. Its readings and melts are simulated, with Counter 1 set to come up about 1.5% short.", { x: 5.25, y: 7.05, w: 7.3, h: 0.3, fontSize: 9, color: X.grey });
  s.addNotes("The jeweller's side, as built. The screen is the owner's melt page: when the shop melts what it bought, the bar's weight and purity are matched to the fine gold each counter counted in. Over a few weeks of melts, a counter whose pieces keep coming up short is named; when every counter comes up short alike, the meter or the melting is blamed instead of the staff. On simulated shops (slide 7), after 14 melts a counter 1.5% short was named in 91% of 300 shops. The second purity reading is asked for when the meter and the hallmark differ by more than 0.5%, or there is no hallmark; if the two disagree, the piece waits for an expert check before melting. A shop's XRF report is read from a photo: a hidden metal that a surface reading can miss (iridium, ruthenium, osmium or rhenium) puts a warning on the bill and offers to settle on the melted bar. Also in the app and the dashboard: records the family confirmed, with each photo's fingerprint signed into the receipt, so a swapped photo shows; a HUID register of every piece in and out, with repeated HUIDs across Raseed shops flagged; cash and PAN warnings before signing; the CSV export; re-sending a receipt link. The government checks are leaned on without claiming any approval: the BIS hallmark and HUID, the scale's Legal Metrology certificate as the shop declares it, and the National Consumer Helpline after a dispute. The pilot would show whether this means fewer revisits, faster dispute resolution and repeat customers.");
}

// 6: who pays, and why each would (7 Dec: lenders taken back out; PS 2.1 is about jewellers and the families they
// serve). 12 Dec: fewer words; the old-gold figure (slide 1 has it), the purity paragraph (slides 4 and 5) and "Across
// shops" (not built) are in the notes.
{
  const s = pres.addSlide();
  s.background = { color: X.paper };
  title(s, "₹999 a month from the jeweller. Free for the family.", { x: 0.6, y: 0.42, w: 12.2, h: 0.6 });
  tb(s, "The record the family trusts is the record the owner checks.", { x: 0.6, y: 1.08, w: 12, h: 0.35, fontSize: 13, color: X.grey });

  tb(s, "Who pays", { x: 0.6, y: 1.6, w: 6, h: 0.35, fontFace: HEAD, bold: true, fontSize: 17 });
  [["Families", "Free: every receipt, the SMS link and the checker.", X.white],
   ["Jewellers", "₹999 a month: the dashboard, alerts and the melt check.", X.tan],
  ].forEach(([who, what, fill], i) => {
    const y = 2.0 + i * 0.66;
    box(s, { x: 0.6, y, w: 6.1, h: 0.58, fill });
    tb(s, who, { x: 0.75, y: y + 0.17, w: 1.7, h: 0.3, bold: true, fontSize: 12, color: X.goldDeep });
    tb(s, what, { x: 2.45, y: y + 0.08, w: 4.15, h: 0.45, fontSize: 12, valign: "middle" });
  });
  tb(s, "Lenders stay outside this plan; they would value the same record later, with the family's consent.", { x: 0.6, y: 3.42, w: 6.1, h: 0.45, fontSize: 11, color: X.grey });
  [["Revenue TAM", "₹249 cr a year, upper bound"], ["SAM", "to size in the pilot district"], ["SOM, year 1", "100 retained shops ≈ ₹12 lakh ARR"]].forEach(([k, v], i) => {
    const x = 0.6 + i * 2.07;
    box(s, { x, y: 4.05, w: 1.96, h: 0.7, fill: X.white });
    tb(s, k, { x: x + 0.12, y: 4.12, w: 1.76, h: 0.22, bold: true, fontSize: 10, color: X.goldDeep });
    tb(s, v, { x: x + 0.12, y: 4.34, w: 1.76, h: 0.36, bold: true, fontSize: 11 });
  });

  box(s, { x: 7.0, y: 1.6, w: 5.73, h: 1.5, fill: X.white });
  tb(s, "Exchange is where the next sale is made", { x: 7.18, y: 1.74, w: 5.4, h: 0.35, fontFace: HEAD, bold: true, fontSize: 16 });
  tb(s, "About 35% of Tanishq's sales come through old-gold exchange. Raseed lets an independent shop show the same family a record they can check.", { x: 7.18, y: 2.18, w: 5.4, h: 0.8, fontSize: 12 });
  box(s, { x: 7.0, y: 3.25, w: 5.73, h: 1.5, fill: X.white });
  tb(s, "The record protects the shop too", { x: 7.18, y: 3.39, w: 5.4, h: 0.35, fontFace: HEAD, bold: true, fontSize: 16 });
  tb(s, "A dispute months later meets a receipt the family confirmed, with the scale and meter photos fingerprinted inside it.", { x: 7.18, y: 3.83, w: 5.4, h: 0.8, fontSize: 12 });

  [["Billing software", "a bill, not proof", X.white], ["Chain-store karatmeter reports", "trusted only inside that chain", X.white],
   ["BIS CARE app", "the official HUID check; Raseed works alongside it", X.white], ["Raseed", "proves the deal", X.tan],
  ].forEach(([h, t, fill], i) => {
    const x = 0.6 + i * 3.04;
    box(s, { x, y: 5.0, w: 2.93, h: 0.66, fill });
    tb(s, [{ text: h, options: { bold: true, breakLine: true } }, { text: t }], { x: x + 0.12, y: 5.05, w: 2.72, h: 0.56, fontSize: 10, valign: "middle" });
  });
  stack(s, [
    ["Moat, if pilots work: ", "each shop's signed history of receipts and melts, which a billing vendor can't copy."],
    ["Go to market: ", "a 10-shop pilot, then one district for retention, then jewellers' associations and billing-software partners."],
    ["Pilot pass marks, 10 shops: ", "≥ 90% of display photos read correctly; under 90 seconds added per exchange; ≥ 70% of families can explain the cuts; 20% fewer dispute revisits."],
  ], { x: 0.6, y: 5.86, w: 12.13, size: 11, gap: 0.08 });
  tb(s, "TAM is an upper bound: 2.08 lakh jewellers (Millennium Post) × ₹999 × 12 ≈ ₹249 cr. SOM: 100 × ₹999 × 12 ≈ ₹12 lakh. Tanishq: Tata newsroom, Oct 2025. Prices, SAM, SOM and pass marks are targets to test in pilots.", { x: 0.6, y: 7.02, w: 12.13, h: 0.3, fontSize: 8, color: X.grey });
  s.addNotes("Who pays, and why each would. Families never pay. The owner pays 999 rupees a month for the dashboard and alerts, the melt check, the HUID register and the CSV export; the 249 crore ceiling is that price for every jeweller. For context, not revenue: about 1.6 to 2 lakh crore rupees of old gold is recycled a year (125 to 150 tonnes, Deccan Herald, at 13,020 rupees a gram, ClearTax, 29 Oct 2026). About 35% of Tanishq's sales come through old-gold exchange, and 38 to 40% during its 2025 festive offer: exchange is where a chain makes its next sale, which is the moment Raseed covers for an independent shop. The record also protects the shop: a dispute later meets a receipt the family confirmed, and a piece whose two readings disagree, as plating or mixed metal can make them, is priced on the lower one and checked by an expert before melting. Lenders stay outside the plan: the problem statement names them only among the other players, and they would value the same record later, with the family's consent. The moat is each shop's signed receipts with every melt matched back to them. Across shops, the same records could warn a district about hidden metal found at a melt, or a melted piece's HUID turning up again; that part is not built.");
}

// 7: measured performance (the problem is judged on it). 12 Dec: shorter tiles, the lower half lined up with them
// (real photos under the first two, the melt check under the last two), the limits in one box; the detail is in the
// notes.
{
  const s = pres.addSlide();
  s.background = { color: X.paper };
  title(s, "The reader is measured: 99.8% exact, 1 wrong lock in 1,800.", { x: 0.6, y: 0.42, w: 12.2, h: 0.6 });
  tb(s, "Measured with the app's own code on photos the model never saw in training: synthetic, simulated, and real XRF reports.", { x: 0.6, y: 1.08, w: 12, h: 0.35, fontSize: 13, color: X.grey });
  const tiles = [
    ["99.8%", "exact reads on 3,600 held-out displays. The 1.6 MB model reads one in about 105 ms on a phone six times slower than a laptop."],
    ["97.3%", "of 1,800 simulated phone-at-a-laptop tries lock a reading within 3 seconds; 1 was wrong."],
    ["199 of 200", "pen-edited printouts caught at normal and moderate angles; the other asked for a retake. No false alarms."],
    ["9 in 7,200", "wrong readings from Capture once nine nearby framings must agree, down from 88."],
  ];
  tiles.forEach(([big, txt], i) => {
    const x = 0.6 + i * 3.08;
    s.addShape(pres.ShapeType.line, { x, y: 1.72, w: 2.85, h: 0, line: { color: X.goldDeep, width: 1.5 } });
    tb(s, big, { x, y: 1.85, w: 2.85, h: 0.75, fontFace: HEAD, bold: true, fontSize: 40, color: X.goldDeep });
    tb(s, txt, { x, y: 2.68, w: 2.8, h: 1.3, fontSize: 12 });
  });
  // the real photos (11 Dec): one jeweller's XRF reports as WhatsApp delivered them (results/xrf_whatsapp.json, _harder)
  tb(s, "Real photos: one jeweller's XRF reports", { x: 0.6, y: 4.2, w: 5.93, h: 0.35, fontFace: HEAD, bold: true, fontSize: 17 });
  stack(s, [
    ["39 of 39 purities and karats right ", "from WhatsApp photos of the shop's screen; 18 were new to the reader."],
    ["Other metals: ", "31 tables read, 8 declined, none wrong; a hidden metal flagged on 10 of 12."],
    ["Made harder, ", "one change at a time: the purity right in 34 to 39 of 39, never wrong. All four at once: 1 read 0.03 points low."],
  ], { x: 0.6, y: 4.62, w: 5.93, size: 12, gap: 0.12 });
  tb(s, "The melt check, on simulated shops", { x: 6.76, y: 4.2, w: 5.93, h: 0.35, fontFace: HEAD, bold: true, fontSize: 17 });
  stack(s, [
    ["After 14 melts, ", "a counter whose pieces came up 1.5% short was named in 91% of 300 two-counter shops."],
    ["With every counter honest ", "for 90 days, a counter was wrongly named in 1 of 600 shops."],
  ], { x: 6.76, y: 4.62, w: 5.93, size: 12, gap: 0.12 });
  box(s, { x: 0.6, y: 6.28, w: 12.09, h: 0.66, fill: X.tan });
  tb(s, [
    { text: "Where it goes wrong: ", options: { bold: true } },
    { text: "a display cut at the frame's edge, or a faint LCD segment that turns a 1 into a 7; the nine-box check and three matching frames catch both. " },
    { text: "Not yet measured: ", options: { bold: true } },
    { text: "photos of shop scales and meters, and a real shop's melts." },
  ], { x: 0.75, y: 6.36, w: 11.8, h: 0.52, fontSize: 11 });
  tb(s, "Sources: the results folder of github.com/pajiala99/raseed (model_metrics, screen_test, tamper_check, capture_test, melt_match, xrf_whatsapp, xrf_whatsapp_harder), each with the script that made it.", { x: 0.6, y: 7.06, w: 12.1, h: 0.2, fontSize: 8, color: X.grey });
  s.addNotes("Problem 2.1 is judged on measured performance. Every number here is in the repository's results folder with the script that produced it. The reader: 99.8% exact on 3,600 held-out displays (LCD and LED scales and meters, and printouts); the 8-bit model is 1.6 MB, about 19 ms a read in Chrome on a laptop and about 105 ms on a phone six times slower. Live capture: 97.3% of 1,800 simulated tries lock within 3 seconds, 1 wrong; a second set gave 96.7%, 2 wrong. The tamper check: 199 of 200 pen-edited printouts caught at normal and moderate angles, the other asked for a retake, no false alarms in 450 photos; run again on new printouts, 400 of 400, no false alarms. Confidence alone: of 3,817 held-out reads at 0.75 or more, 3,815 were right. The real photos are 39 WhatsApp photos of one jeweller's XRF report screen, 39 different tests: the same model, not retrained, read the purity and karat right in all 39, the table of other metals in 31 (8 declined, none wrong), and warned about a hidden metal on 10 of the 12 reports that show one, never on one without. The reader's rules were set on 21 of these photos, so 18 are new to it. Made harder (turned by 3 degrees, shrunk to 60%, blurred, saved again as JPEG), the purity was right in 34 to 39 of 39 for each change, the rest declined, and no table was read wrong; with all four changes at once, a little milder, 29 were right, 9 declined and 1 was read 0.03 points low, its karat still right. The melt check is measured on simulated shops with the server's own split: model/melt_sim.py, 300 shops a setting, one melt a day. Where it goes wrong: a display cut at the frame's edge is read as what is left (25.68 as 5.68), which the nine-box check catches; a faint LCD segment can make a 1 look like a 7, so a value needs three matching frames, and staff and family check it. The honest gap: no real photos of shop scales or meters, and no real melts, yet.");
}

// 8: how it's built, and where to try it
{
  const s = pres.addSlide();
  s.background = { color: X.dark };
  title(s, "Built, live, and works without mobile data.", { x: 0.55, y: 0.38, w: 8.6, h: 0.6, color: X.white, fontSize: 28 });
  const cols = [
    ["Counter phone, no data", "Reads the displays with the 1.6 MB model in the browser, builds and numbers the receipt, signs it with a P-256 key that can't be copied out, and queues it."],
    ["SMS and WhatsApp", "The OTP to the family; then the receipt image, with a link that opens the check, or an 8-character code."],
    ["Server, when connected", "Checks every signature, number and chain, flags repeated HUIDs and unusual cuts, matches each melt to the counters, sends the day's IBJA rate, hosts the checker."],
  ];
  cols.forEach(([h, t], i) => {
    const x = 0.55 + i * 2.9;
    box(s, { x, y: 1.12, w: 2.75, h: 1.78, fill: X.panel });
    tb(s, [{ text: h, options: { fontFace: HEAD, bold: true, fontSize: 15, color: X.white, breakLine: true, paraSpaceAfter: 4 } }, { text: t, options: { fontSize: 11, color: X.soft } }], { x: x + 0.14, y: 1.22, w: 2.48, h: 1.6 });
  });
  box(s, { x: 0.55, y: 3.05, w: 8.55, h: 0.72, fill: X.goldDeep });
  tb(s, "Live jury test: on raseed-dfym.onrender.com/verify/, tap a printed digit to add a pen stroke and scan. The checker compares the paper with the signed receipt and the shop's enrolled key, and shows “Altered”.", { x: 0.7, y: 3.13, w: 8.3, h: 0.6, fontSize: 12, bold: true, color: X.dark });
  tb(s, lines([
    ["Built: ", "the counter app (offline, read-aloud in six Indian languages and English, reads a shop's XRF report from a photo), the checker with camera scan, the owner's dashboard with the melt check, simulated instruments to test with, and 258 automated tests."],
    ["Simulated: ", "every instrument reading in the demo shop (labelled SIMULATED), its melts and sample rates (labelled too), OTP delivery and HUID checks. The web app keeps its key in the browser's key store; an Android build would use the Keystore."],
  ], { lead: X.gold, color: X.white, gap: 6 }), { x: 0.55, y: 3.95, w: 8.55, h: 1.15, fontSize: 11 });
  tb(s, "Risks and mitigations", { x: 0.55, y: 5.18, w: 6, h: 0.35, fontFace: HEAD, bold: true, fontSize: 17, color: X.gold });
  tb(s, lines([
    ["False readings: ", "display photos kept, nine framings must agree before a value is taken, re-test before melting; a meter that reads high shows up at the melt"],
    ["Manual entry: ", "labelled on the receipt, confirmed by the family, reviewed by the owner"],
    ["Hidden or extra receipts: ", "numbered and chained per phone; gaps show after sync (a deterrent, not a guarantee)"],
    ["Lost phone: ", "its key is revoked for new receipts; receipts signed before that still verify"],
    ["Privacy: ", "the public checker shows masked fields only"],
  ], { lead: X.white, color: X.soft, gap: 3 }), { x: 0.55, y: 5.58, w: 8.55, h: 1.7, fontSize: 11 });

  s.addImage({ path: A("photo_touchstone.jpg"), x: 9.35, y: 0, w: 3.983, h: 3.55, sizing: { type: "cover", w: 3.983, h: 3.55 } });
  box(s, { x: 9.35, y: 3.55, w: 3.983, h: 3.95, fill: X.panel });
  tb(s, "Photo: jcw, Wikimedia Commons, CC BY-SA 3.0", { x: 9.55, y: 3.62, w: 3.6, h: 0.2, fontSize: 8, color: X.soft });
  s.addImage({ path: A("qr_demo.png"), x: 9.6, y: 3.95, w: 1.3, h: 1.3 });
  tb(s, [
    { text: "Try it", options: { fontFace: HEAD, bold: true, fontSize: 16, color: X.gold, breakLine: true } },
    { text: "raseed-dfym.onrender.com", options: { fontSize: 11, color: X.white, breakLine: true, paraSpaceAfter: 4 } },
    { text: "Code and every measurement: github.com/pajiala99/raseed", options: { fontSize: 9, color: X.soft } },
  ], { x: 11.05, y: 3.98, w: 2.1, h: 1.3 });
  tb(s, "Our AI reads the instruments, never the gold.", { x: 9.6, y: 5.45, w: 3.5, h: 0.75, fontFace: HEAD, bold: true, fontSize: 19, color: X.white });
  tb(s, "A receipt the family can check, and the jeweller can stand behind.", { x: 9.6, y: 6.25, w: 3.5, h: 0.5, fontSize: 11, color: X.soft });
  tb(s, "Team Lightfos", { x: 9.6, y: 6.85, w: 3.5, h: 0.35, fontFace: HEAD, bold: true, fontSize: 17, color: X.gold });
  s.addNotes("How it is built and what is simulated, said plainly. The QR opens the live demo; the jury test runs in any browser.");
}

// pptxgenjs zips with folder entries ("ppt/", "ppt/slides/"), which some cloud viewers refuse to open; the deck is
// re-zipped without them, with pptxgenjs's own JSZip.
const JSZip = require(require.resolve("jszip", { paths: [path.dirname(require.resolve("pptxgenjs"))] }));
pres.write({ outputType: "nodebuffer" }).then(async (buf) => {
  const src = await JSZip.loadAsync(buf), out = new JSZip();
  for (const f of Object.values(src.files)) if (!f.dir) out.file(f.name, await f.async("nodebuffer"), { createFolders: false });
  require("fs").writeFileSync(OUT, await out.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }));
  console.log("wrote", path.basename(OUT));
});
