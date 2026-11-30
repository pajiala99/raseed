// Helper for tests/test_voice.py: every language's explanation carries the receipt's own figures, and spoken
// questions reach the right answer.
import * as V from "../raseed/ui/app/voice.js";
const p = { item: { desc: "Chain" }, w: { gross_mg: 20400, stones_mg: 400, net_mg: 20000 }, p: { used_bp: 9160 },
  cuts: [{ k: "melting_loss", bp: 200, amt: 520801, approved: null }], value_paise: 26040048, payout_paise: 25519247 };
const rate = { g24_paise: 1421400, src: "IBJA 999 AM (ibjarates.com)", at: "2026-11-30T11:30:00+05:30" };
const pol = { melting_loss_bp: 200 };
const out = {};
for (const l of V.ORDER) {
  out[l] = { explain: V.explain(l, p, rate, pol), answers: [0, 1, 2, 3].map((i) => V.answer(l, i, p, rate, pol)),
             questions: V.questions(l), intents: V.questions(l).map((q) => V.intentOf(l, q)) };
}
out.spoken = JSON.parse(process.argv[2] || "[]").map(([l, t]) => V.intentOf(l, t));
console.log(JSON.stringify(out));
