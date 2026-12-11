// Helper for tests/test_voice.py: every language's explanation carries the receipt's own figures, and spoken
// questions reach the right answer.
import * as V from "../raseed/ui/app/voice.js";
const p = { item: { desc: "Chain" }, w: { gross_mg: 20400, stones_mg: 400, net_mg: 20000, src: "ai" }, p: { used_bp: 9160, src: "ai" },
  cuts: [{ k: "melting_loss", bp: 200, amt: 520801, approved: null }], value_paise: 26040048, payout_paise: 25519247 };
const rate = { g24_paise: 1421400, src: "IBJA 999 AM (ibjarates.com)", at: "2026-11-30T11:30:00+05:30" };
const pol = { melting_loss_bp: 200 };
// the same old gold with a new piece bought in the same visit: one cheaper than the old gold (the family still
// receives the difference), one dearer (the family pays it)
const withBuy = (total) => ({ ...p, buy: { desc: "jewellery", net_mg: 10000, fine_bp: 9160, making_bp: 1200, total_paise: total },
  balance_paise: total - p.payout_paise });
const cheaper = withBuy(12848827), dearer = withBuy(30000000);
// how the figures were taken (7 Dec): the weight typed, the purity typed from the meter, no meter (a touchstone estimate)
const as = (w, pp) => ({ ...p, w: { ...p.w, src: w }, p: { ...p.p, src: pp } });
const out = {};
for (const l of V.ORDER) {
  out[l] = { explain: V.explain(l, p, rate, pol), answers: [0, 1, 2, 3].map((i) => V.answer(l, i, p, rate, pol)),
             questions: V.questions(l), intents: V.questions(l).map((q) => V.intentOf(l, q)),
             buyReceives: V.explain(l, cheaper, rate, pol), buyPays: V.explain(l, dearer, rate, pol) };
  out[l].purity = { both: V.answer(l, 2, p, rate, pol), wTyped: V.answer(l, 2, as("manual", "ai"), rate, pol),
    pTyped: V.answer(l, 2, as("ai", "manual"), rate, pol), stone: V.answer(l, 2, as("ai", "touchstone"), rate, pol),
    allTyped: V.answer(l, 2, as("manual", "touchstone"), rate, pol) };
}
// settled after melting (7 Dec): no cut at the counter, an estimate until the piece is melted alone, then the bar decides
const settled = { ...p, rate, settle: "melt", cuts: [{ ...p.cuts[0], bp: 0, amt: 0 }], payout_paise: 26040000 };
const melt = { bar: { mg: 19900, bp: 9171, grains_mg: 0 }, fine: { counted_mg: 18320, got_mg: 18250 }, value_paise: 25940000, status: "confirmed" };
for (const l of V.ORDER) {
  out[l].settle = { explain: V.explain(l, settled, rate, pol), why: V.answer(l, 0, settled, rate, pol), plainWhy: out[l].answers[0],
    melt: V.meltText(l, melt, settled), grains: V.meltText(l, { ...melt, bar: { ...melt.bar, grains_mg: 120 } }, settled),
    disputed: V.meltText(l, { ...melt, status: "disputed" }, settled),
    buyPays: V.meltText(l, melt, { ...settled, buy: dearer.buy }), buyEstimate: V.explain(l, { ...settled, buy: dearer.buy }, rate, pol) };
}
out.spoken = JSON.parse(process.argv[2] || "[]").map(([l, t]) => V.intentOf(l, t));
// English agrees with a plural piece (8 Dec): "Your earrings weigh", "Your chain weighs"
const earrings = { ...p, item: { desc: "Earrings" } };
if (!V.explain("en", earrings, rate, pol).startsWith("Your earrings weigh 20.40 grams.") || !V.explain("en", p, rate, pol).startsWith("Your chain weighs 20.40"))
  throw new Error("English plural: " + V.explain("en", earrings, rate, pol).slice(0, 40));
// a cut other than the posted policy (11 Dec): above it with the owner's approval, it was read out "as per the shop's
// posted policy" all the same. The cut line names the policy and the cut apart, as "Why this cut?" does.
const over = { ...p, cuts: [{ ...p.cuts[0], bp: 300, amt: 781201, policy_bp: 200, approved: "owner PIN" }] };
for (const l of V.ORDER) {
  const d0 = { cut: "3.00", cutAmt: "7812", policy: "2.00", approved: true };
  out[l].over = { explain: V.explain(l, over, rate, pol), line: V.LANGS[l].cutLine({ ...d0, atPolicy: false }),
                  atLine: V.LANGS[l].cutLine({ ...d0, atPolicy: true }) };
}
console.log(JSON.stringify(out));
