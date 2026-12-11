// Unit checks for the counter app's and checker's shared code (raseed/ui/shared/core.js), run under Node by
// tests/test_js_core.py. Prints {"failures": [...]}; an empty list means every check passed.
import * as C from "../raseed/ui/shared/core.js";

const failures = [];
const check = (name, ok, detail = "") => { if (!ok) failures.push(`${name}${detail ? ": " + detail : ""}`); };
const base = {
  kid: "KTESTKEY", seq: 1, prev: C.ZERO, shop: "S-DEMO-MANDYA", ts: "2026-11-30T11:00:00+05:30", staff: "Counter 1",
  desc: "Chain", huid: "AB12C1", huid_src: "manual", hallmark: "22K916", hallmark_bp: 9160, gross_mg: 20400, stones_mg: 400,
  w_src: "ai", w_conf: 97, meter_bp: 9142, p_src: "ai", p_conf: 95, rate_paise: 1421400, rate_src: "IBJA 999 AM",
  rate_at: "2026-11-30T11:30:00+05:30", cut_bp: 200, policy_bp: 200, conf_by: "otp", conf_at: "2026-11-30T11:00:00+05:30",
  phone: "+91******12", lang: "hi", heard: true, status: "confirmed",
};

// 1. what changes hands
const plain = C.buildPayload(base);
let s = C.settlement(plain);
check("settlement without a purchase", s.label === "Family receives" && s.paise === plain.payout_paise && !s.net, JSON.stringify(s));
const cheap = C.buildPayload({ ...base, buy: { desc: "ring", net_mg: 2000, fine_bp: 9160, making_bp: 1200 } });
s = C.settlement(cheap);
check("settlement, new piece cheaper than the old gold",
  s.label === "Family receives" && s.paise === cheap.payout_paise - cheap.buy.total_paise && s.net && !s.pays, JSON.stringify(s));
const dear = C.buildPayload({ ...base, buy: { desc: "necklace", net_mg: 40000, fine_bp: 9160, making_bp: 1200 } });
s = C.settlement(dear);
check("settlement, new piece dearer than the old gold",
  s.label === "Family pays" && s.paise === dear.buy.total_paise - dear.payout_paise && s.pays, JSON.stringify(s));

// 2. dates as Indian readers write them, never shifted from the record's own time
check("when, with the year", C.when("2026-11-30T19:56:00+05:30") === "30 Nov 2026, 19:56", C.when("2026-11-30T19:56:00+05:30"));
check("when, without the year", C.when("2026-12-01T09:05:00+05:30", false) === "1 Dec, 09:05", C.when("2026-12-01T09:05:00+05:30", false));
check("when, nothing", C.when("") === "" && C.when(null) === "");

// 3. comparing a printout's figures with the signed ones
const figs = C.printedFigures(plain), reads = figs.map((f) => ({ text: f.text, conf: 0.95 }));
let cmp = C.compareFigures(plain, reads);
check("every figure the same is Valid", cmp.verdict === "valid" && cmp.changed.length === 0, cmp.verdict);
const edited = reads.map((r, i) => (i === 0 ? { text: r.text.replace(/\d/, (d) => (d === "8" ? "9" : "8")), conf: 0.9 } : r));
cmp = C.compareFigures(plain, edited);
check("a clearly read different figure is Altered", cmp.verdict === "altered" && cmp.changed[0]?.key === figs[0].key, cmp.verdict);
const blurry = reads.map((r, i) => (i === 1 ? { text: "7", conf: 0.2 } : r));
cmp = C.compareFigures(plain, blurry);
check("a figure read without confidence is unclear, never Altered", cmp.verdict === "unclear" && cmp.changed.length === 0, cmp.verdict);
cmp = C.compareFigures(plain, reads.map((r, i) => (i === 2 ? { text: "", conf: 0 } : r)));
check("a figure not read at all is unclear", cmp.verdict === "unclear", cmp.verdict);

// 4. the jury test's pen edits only ever add segments, and each makes the digit it claims
for (const [from, edits] of Object.entries(C.PEN_EDITS)) {
  for (const [to, segs] of edits) {
    const have = new Set(C.SEG[from]), want = new Set(C.SEG[to]);
    const adds = [...segs].every((x) => !have.has(x)), makes = [...want].every((x) => have.has(x) || segs.includes(x)) && want.size === have.size + segs.length;
    check(`pen edit ${from} -> ${to} adds only "${segs}"`, adds && makes);
  }
}

// 5. search boxes stay inside the photo
const W = 1200, H = 1600, boxes = C.searchRects(W, H);
check("176 search boxes", boxes.length === 176, String(boxes.length));
check("search boxes inside the photo", boxes.every(([x, y, w, h]) => x >= 0 && y >= 0 && x + w <= W + 1e-6 && y + h <= H + 1e-6));
const nudged = C.jitterRects([100, 600, 960, 267], W, H);
check("27 nudged boxes around a guide", nudged.length === 27, String(nudged.length));
check("nudged boxes inside the photo", nudged.every(([x, y, w, h]) => x >= 0 && y >= 0 && x + w <= W + 1e-6 && y + h <= H + 1e-6));
check("nudged boxes near an edge are clipped, not dropped", C.jitterRects([0, 0, 960, 267], W, H).length === 27);
const nine = C.nudgeRects([100, 600, 960, 267], W, H), noSideways = nudged.filter((_, i) => Math.floor(i / 3) % 3 === 1);
check("the live lock's 9 boxes are the 27 without a sideways shift (as model/screen_test.py tested)",
  nine.length === 9 && nine.every((r, i) => r.every((v, j) => Math.abs(v - noSideways[i][j]) < 1e-9)));

// 6. the rate: grouped for people, plain digits on the printed figure the reader checks
check("rate for people", C.rateText(1240060) === "12,400.60" && C.rateText(99900) === "999.00", C.rateText(1240060));
check("rate on the printed figure", C.printedFigures(plain).find((f) => f.key === "rate").text === (plain.rate.g24_paise / 100).toFixed(2));

// 7. an instrument's decimals, remembered from confirmed camera readings, for the live lock
check("decimals of a reading", C.decimals("39.51") === 2 && C.decimals("39.5") === 1 && C.decimals("20.405") === 3 && C.decimals("20") === 0);
check("decimals known once the last two agree", C.knownDecimals([2, 2]) === 2 && C.knownDecimals([1, 2, 2]) === 2 && C.knownDecimals([3, 3]) === 3);
check("decimals unknown until two agree", [[], [2], [2, 3], [2, 2, 3], undefined].every((h) => C.knownDecimals(h) === null));

// 8. a signed payload holds whole numbers only, so JavaScript and Python write the same bytes
const numbers = [];
const walk = (v) => { if (typeof v === "number") numbers.push(v); else if (v && typeof v === "object") Object.values(v).forEach(walk); };
walk(dear);
check("only whole numbers in a signed receipt", numbers.every(Number.isInteger), numbers.filter((n) => !Number.isInteger(n)).join(","));

// 9. money signed in whole rupees, so the figures a family sees add up (decision 7, 6 Dec): with paise kept and each
// figure rounded on its own, 11 of the 34 demo receipts showed value minus cut one rupee away from the payout
check("value, cut and payout in whole rupees", plain.value_paise % 100 === 0 && plain.cuts[0].amt % 100 === 0
  && plain.payout_paise === plain.value_paise - plain.cuts[0].amt, JSON.stringify([plain.value_paise, plain.cuts[0].amt]));
check("the new piece in whole rupees", [cheap, dear].every((p) => p.buy.value_paise % 100 === 0 && p.buy.making_paise % 100 === 0
  && p.buy.total_paise === p.buy.value_paise + p.buy.making_paise && p.balance_paise % 100 === 0), JSON.stringify(dear.buy));
const shown = (paise) => +C.rupees(paise).replace(/,/g, "");
let off = 0;
for (let i = 0; i < 2000; i++) {
  const p = C.buildPayload({ ...base, gross_mg: 1000 + ((i * 7919) % 59000), stones_mg: i % 3 ? 0 : (i * 31) % 900,
    meter_bp: 8800 + ((i * 13) % 600), rate_paise: 1100000 + ((i * 104729) % 300000), cut_bp: i % 601,
    buy: i % 4 ? null : { desc: "ring", net_mg: 500 + ((i * 337) % 40000), fine_bp: 9160, making_bp: (i * 17) % 2500 } });
  const st = C.settlement(p);
  if (shown(p.value_paise) - shown(p.cuts[0].amt) !== shown(p.payout_paise)) off++;
  else if (p.buy && Math.abs(shown(p.buy.total_paise) - shown(p.payout_paise)) !== shown(st.paise)) off++;
  else if (p.buy && shown(p.buy.value_paise) + shown(p.buy.making_paise) !== shown(p.buy.total_paise)) off++;
}
check("shown value - shown cut = shown payout, and the balance, on 2,000 receipts", off === 0, `${off} off`);

// 10. a weight shows as many decimals as the scale gave (decision 7): 20.405 g was shown as 20.41 g
check("grams", ["20.40", "20.405", "20.41", "1.005", "0.50", "0.00", "48.00"].join() ===
  [20400, 20405, 20410, 1005, 500, 0, 48000].map(C.grams).join(), [20400, 20405, 20410, 1005, 500, 0, 48000].map(C.grams).join());
const fine = C.buildPayload({ ...base, gross_mg: 20405, stones_mg: 0 });
check("a three-decimal weight is printed with its three decimals", C.printedFigures(fine)[0].text === "20.405", C.printedFigures(fine)[0].text);

// 11. with a new piece bought against it, the printed box holds the old gold's credit and says so (11 Dec): labelled
// PAYOUT, 437345 sat under a paper whose "Family receives" line said 304840
check("the fourth printed figure is labelled for what it is",
  C.printedFigures(plain)[3].label === "PAYOUT Rs" && C.printedFigures(cheap)[3].label === "OLD GOLD Rs" &&
  C.printedFigures(cheap)[3].text === String(Math.round(cheap.payout_paise / 100)), C.printedFigures(cheap)[3].label);

// 12. the purity line under "Purity used", in words (11 Dec): it read "hallmark, meter within 0.50%; meter 91.49%"
check("purity line, the hallmark used", C.purityLine({ basis: "hallmark, meter within 0.50%", meter_bp: 9149, src: "ai" }) ===
  "meter 91.49%, within 0.50% of the hallmark, so the hallmark's figure is used");
check("purity line, typed and used as read", C.purityLine({ basis: "meter reading", meter_bp: 9010, src: "manual" }) === "meter 90.10% (typed by hand), used as read");
check("purity line, two readings that disagree", C.purityLine({ basis: "lower of two meter readings", meter_bp: 8950, spot2_bp: 9140, src: "ai", spot2_src: "ai" }) ===
  "meter 89.50%, second spot 91.40%: they disagree, so the lower is used");
check("purity line, a basis it doesn't know is shown as before", C.purityLine({ basis: "something older", meter_bp: 9160, src: "ai" }) === "something older; meter 91.60%");

console.log(JSON.stringify({ failures, checked: true }));
