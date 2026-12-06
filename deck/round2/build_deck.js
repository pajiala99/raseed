// Raseed deck for the prototype round: 8 slides. Slides 1, 2, 4 and 6 are the round-1 pages exactly as submitted
// (still true, so unchanged); 3, 5, 7 and 8 are rebuilt for what was built and measured. Run:
//   NODE_PATH=<a node_modules with pptxgenjs> node deck/round2/build_deck.js
const path = require("path");
const pptxgen = require("pptxgenjs");

const A = (f) => path.join(__dirname, "assets", f);
const X = { dark: "1A1714", panel: "2A2520", gold: "E3AD3F", goldDeep: "B8862B", paper: "F6F3EE", tan: "F6ECD8",
  ink: "1A1714", grey: "6E6A64", line: "E7E2DA", white: "FFFFFF", red: "B3261E", green: "21774E", soft: "D8D2C8" };
const HEAD = "Avenir Next Condensed", BODY = "Helvetica Neue", W = 13.333, H = 7.5;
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
    ["Itemise + explain", "The day's IBJA rate with its time, then every cut against the posted policy, read aloud in seven Indian languages."],
    ["Confirm", "By OTP, or in person after the read-aloud. The family can disagree, and the piece is held for a re-test."],
    ["Verify", "Scan the printout, or tap the link in the SMS or WhatsApp message. Change one printed digit and the checker says Altered."],
  ];
  tb(s, steps.flatMap(([h, t], i) => [
    { text: h, options: { fontFace: HEAD, bold: true, fontSize: 16, color: X.gold, breakLine: true } },
    { text: t, options: { fontSize: 11, color: X.white, breakLine: i < steps.length - 1, paraSpaceAfter: 7 } },
  ]), { x: 0.45, y: 1.82, w: 3.6, h: 4.45 });
  tb(s, [{ text: "Our AI reads the instruments,", options: { breakLine: true } }, { text: "never the gold." }], { x: 0.45, y: 6.34, w: 3.8, h: 0.62, fontFace: HEAD, bold: true, fontSize: 17, color: X.gold });
  tb(s, "Photo: Sri Veerabadra Jewellers, Wikimedia Commons, CC0", { x: 0.45, y: 7.1, w: 3.8, h: 0.2, fontSize: 8, color: X.soft });

  shot(s, "counter.png", 4.85, 0.6, 2.45, 2.45 * 1624 / 750);
  tb(s, "The bill, read from the scale's photo", { x: 4.85, y: 6.02, w: 2.6, h: 0.3, bold: true, fontSize: 12 });
  shot(s, "check.png", 7.6, 0.6, 3.45, 3.45 * 1503 / 1744);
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
    { text: "that the scale or meter showed the truth. Display photos, owner alerts and a re-test before melting cover that." },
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

// 5: the jeweller's side, with the owner's view as built
{
  const s = pres.addSlide();
  s.background = { color: X.paper };
  title(s, "Turn transparent exchanges into repeat trust.", { x: 0.6, y: 0.42, w: 12, h: 0.6 });
  tb(s, "Chains' share of jewellery sales grew from 22% to 36–38%. Raseed gives independent shops evidence at their own counter.", { x: 0.6, y: 1.08, w: 12, h: 0.35, fontSize: 13, color: X.grey });
  tb(s, lines([
    ["Family-confirmed records: ", "every exchange, with photos attached for any dispute review."],
    ["Cuts follow the posted policy; ", "exceptions need owner approval."],
    ["HUID register: ", "every piece in and out, on one list."],
    ["Rule-based staff alerts ", "flag unusual cuts for the owner."],
    ["Repeated HUIDs ", "within Raseed shops are flagged for review."],
    ["The shop's books: ", "a CSV of every receipt, and a lost receipt sent again as a link."],
  ], { gap: 12 }), { x: 0.6, y: 1.75, w: 3.9, h: 4.2, fontSize: 13 });
  box(s, { x: 0.6, y: 6.1, w: 3.9, h: 0.62, fill: X.tan });
  tb(s, [{ text: "To prove in the pilot: ", options: { bold: true } }, { text: "fewer revisits, faster dispute resolution, repeat customers." }], { x: 0.72, y: 6.2, w: 3.7, h: 0.5, fontSize: 11 });
  tb(s, "Chains' share of jewellery sales, FY19–FY25: Multibagg (Oct 2026)", { x: 0.6, y: 7.0, w: 4, h: 0.2, fontSize: 8, color: X.grey });
  shot(s, "today.png", 5.25, 1.6, 7.3, 7.3 * 1175 / 1600);
  tb(s, "The owner's view in the live demo: the day's exchanges, alerts to review, the rate, and each counter's cuts against the posted policy. Demo shop; readings simulated.", { x: 5.25, y: 7.05, w: 7.3, h: 0.3, fontSize: 9, color: X.grey });
  s.addNotes("The jeweller's side, as built: the owner's view in the live demo. Everything on the left is in the dashboard today, including the CSV export and re-sending a receipt link.");
}

// 6: the business, as submitted
original(6);

// 7: measured performance (the problem is judged on it)
{
  const s = pres.addSlide();
  s.background = { color: X.paper };
  title(s, "The reader is measured: 99.8% exact, 1 wrong lock in 1,800.", { x: 0.6, y: 0.42, w: 12.2, h: 0.6 });
  tb(s, "Measured with the app's own code on synthetic and simulated photos, made with fixed seeds the model never saw in training.", { x: 0.6, y: 1.08, w: 12, h: 0.35, fontSize: 13, color: X.grey });
  const tiles = [
    ["99.8%", "exact reads on 3,600 held-out displays: LCD and LED scales and meters, and printouts. The 8-bit model is 1.6 MB and runs on the phone."],
    ["97.3%", "of 1,800 simulated phone-at-a-laptop tries lock a reading within 3 seconds, 1 of them wrong. A second set: 96.7%, 2 wrong."],
    ["199 of 200", "pen-edited printouts caught at normal and moderate angles; the other one asked for a retake. No false alarms in 450 photos. Run again on new printouts: 400 of 400, no false alarms."],
    ["9 in 7,200", "wrong readings from Capture once nine nearby framings must agree, down from 88."],
  ];
  tiles.forEach(([big, txt], i) => {
    const x = 0.6 + i * 3.08;
    s.addShape(pres.ShapeType.line, { x, y: 1.72, w: 2.85, h: 0, line: { color: X.goldDeep, width: 1.5 } });
    tb(s, big, { x, y: 1.85, w: 2.85, h: 0.75, fontFace: HEAD, bold: true, fontSize: 40, color: X.goldDeep });
    tb(s, txt, { x, y: 2.68, w: 2.8, h: 1.35, fontSize: 12 });
  });
  tb(s, "Where it goes wrong", { x: 0.6, y: 4.25, w: 6, h: 0.35, fontFace: HEAD, bold: true, fontSize: 17 });
  tb(s, lines([
    ["A display cut at the frame's edge ", "is read as what is left (25.68 as 5.68). The nine-box check catches it, and the app asks to fit every digit."],
    ["A 1 read as a 7 ", "when an LCD's faint segment looks lit. A value needs three matching frames, and the counter and the family check it."],
    ["Confidence alone: ", "of 3,817 held-out reads at 0.75 or more, 3,815 were right."],
  ], { gap: 8 }), { x: 0.6, y: 4.65, w: 6.1, h: 1.6, fontSize: 11 });
  tb(s, "Speed, offline", { x: 7.1, y: 4.25, w: 5.6, h: 0.35, fontFace: HEAD, bold: true, fontSize: 17 });
  tb(s, lines([
    ["About 19 ms a display ", "in Chrome on a laptop, and about 105 ms on a phone six times slower."],
    ["A live value locks ", "in about 0.6 seconds on the laptop test, and the nine-box check takes about a second on that slower phone."],
  ], { gap: 8 }), { x: 7.1, y: 4.65, w: 5.6, h: 1.4, fontSize: 11 });
  box(s, { x: 0.6, y: 6.3, w: 12.13, h: 0.58, fill: X.tan });
  tb(s, [{ text: "Not yet measured: ", options: { bold: true } }, { text: "photos of real shop instruments. Our /collect/ page names them on a phone, and model/bench.py measures them. Until then, every number here comes from synthetic or simulated images." }], { x: 0.75, y: 6.4, w: 11.9, h: 0.45, fontSize: 11 });
  tb(s, "Sources: the results folder of github.com/pajiala99/raseed (model_metrics, screen_test, tamper_check, capture_test, confidence), each with the script that made it.", { x: 0.6, y: 7.05, w: 12.1, h: 0.2, fontSize: 8, color: X.grey });
  s.addNotes("Problem 2.1 is judged on measured performance. Every number here is in the repository's results folder with the script that produced it. The honest gap: no real shop photos yet.");
}

// 8: how it's built, and where to try it
{
  const s = pres.addSlide();
  s.background = { color: X.dark };
  title(s, "Built, live, and works without mobile data.", { x: 0.55, y: 0.38, w: 8.6, h: 0.6, color: X.white, fontSize: 28 });
  const cols = [
    ["Counter phone, no data", "Reads the displays with the 1.6 MB model in the browser, builds and numbers the receipt, signs it with a P-256 key that can't be copied out, and queues it."],
    ["SMS and WhatsApp", "The OTP to the family; then the receipt image, with a link that opens the check, or an 8-character code."],
    ["Server, when connected", "Checks every signature, number and chain, flags repeated HUIDs and unusual cuts, sends the day's IBJA rate, hosts the checker."],
  ];
  cols.forEach(([h, t], i) => {
    const x = 0.55 + i * 2.9;
    box(s, { x, y: 1.12, w: 2.75, h: 1.78, fill: X.panel });
    tb(s, [{ text: h, options: { fontFace: HEAD, bold: true, fontSize: 15, color: X.white, breakLine: true, paraSpaceAfter: 4 } }, { text: t, options: { fontSize: 11, color: X.soft } }], { x: x + 0.14, y: 1.22, w: 2.48, h: 1.6 });
  });
  box(s, { x: 0.55, y: 3.05, w: 8.55, h: 0.72, fill: X.goldDeep });
  tb(s, "Live jury test: on raseed-dfym.onrender.com/verify/, tap a printed digit to add a pen stroke and scan. The checker compares the paper with the signed receipt and the shop's enrolled key, and shows “Altered”.", { x: 0.7, y: 3.13, w: 8.3, h: 0.6, fontSize: 12, bold: true, color: X.dark });
  tb(s, lines([
    ["Built: ", "the counter app (offline, read-aloud in seven languages), the checker with camera scan, the owner's dashboard, simulated instruments to test with, and 118 automated tests."],
    ["Simulated: ", "every instrument reading in the demo shop (labelled SIMULATED), its sample rates (labelled too), OTP delivery and HUID checks. The web app keeps its key in the browser's key store; an Android build would use the Keystore."],
  ], { lead: X.gold, color: X.white, gap: 6 }), { x: 0.55, y: 3.95, w: 8.55, h: 1.15, fontSize: 11 });
  tb(s, "Risks and mitigations", { x: 0.55, y: 5.18, w: 6, h: 0.35, fontFace: HEAD, bold: true, fontSize: 17, color: X.gold });
  tb(s, lines([
    ["False readings: ", "display photos kept, nine framings must agree before a value is taken, re-test before melting"],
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

pres.writeFile({ fileName: path.join(__dirname, "Raseed_Lightfos_Tech4Bharat2026_round2.pptx") }).then((f) => console.log("wrote", path.basename(f)));
