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

console.log(JSON.stringify({ failures, checked: true }));
