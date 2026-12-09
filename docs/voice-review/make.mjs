// Writes one review sheet per language from the counter app's voice module (raseed/ui/app/voice.js): every sentence
// the app speaks for a sample exchange, numbered, with the English beside it. Run: node docs/voice-review/make.mjs
import { writeFileSync } from "node:fs";
import * as V from "../../raseed/ui/app/voice.js";

const NAMES = { hi: "Hindi", kn: "Kannada", ta: "Tamil", te: "Telugu", mr: "Marathi", bn: "Bengali" };
// the sample receipts of tests/js_voice.mjs: 20.40 g chain, 400 mg stones, 22K (91.60%), IBJA rate, 2% melting loss
const p = { item: { desc: "Chain" }, w: { gross_mg: 20400, stones_mg: 400, net_mg: 20000, src: "ai" }, p: { used_bp: 9160, src: "ai" },
  cuts: [{ k: "melting_loss", bp: 200, amt: 520801, approved: null }], value_paise: 26040048, payout_paise: 25519247 };
const rate = { g24_paise: 1421400, src: "IBJA 999 AM (ibjarates.com)", at: "2026-11-30T11:30:00+05:30" };
const pol = { melting_loss_bp: 200 };
const withBuy = (total) => ({ ...p, buy: { desc: "jewellery", net_mg: 10000, fine_bp: 9160, making_bp: 1200, total_paise: total },
  balance_paise: total - p.payout_paise });
const split = (t) => String(t).split(/(?<=[.!?।])\s+/).map((x) => x.trim()).filter(Boolean);
let n = 0;
const rows = (en, xx) => {
  const a = split(en), b = split(xx), out = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) out.push(`| ${++n} | ${a[i] || ""} | ${b[i] || ""} |`);
  return out;
};
const table = (title, en, xx, lang) => [`### ${title}`, "", `| # | English | ${NAMES[lang]} (what the app says now) |`, "|---|---|---|", ...rows(en, xx), ""];

for (const lang of ["kn", "mr", "bn", "ta", "te", "hi"]) {
  n = 0;
  const T = V.LANGS[lang], E = V.LANGS.en, L = [];
  L.push(`# Raseed read-aloud: ${NAMES[lang]} review`, "",
    "Raseed's counter app reads every figure of an old-gold exchange aloud to the family, in their language, using the",
    "phone's own voice. This sheet is everything it says, for one sample exchange: a 20.40 g chain with 0.40 g of stones,",
    "22 carat (91.60%), at the day's IBJA rate, with a 2% melting loss.", "",
    "Please check, and send corrections by line number (for example: \"7: <corrected sentence> - why\"):",
    "1. Is each sentence correct and natural, the way a jeweller would speak to a family at the counter? Not too formal.",
    "2. Are the gold words the ones families use: old gold, melting loss or deduction, purity, carat, hallmark, rate per gram, re-test?",
    "3. Numbers: does the phone read grams, purity, rupees (thousands and lakhs) and decimal points correctly? Listen on an Android phone if you can: open https://raseed-dfym.onrender.com/verify/, the Receipt code tab, any demo receipt, and play it in this language.",
    "4. The four questions a family can ask aloud: how would they really say them? Add other words people would use.",
    "5. Sections B and C (a new piece bought in the same visit) were written by an AI on 4 Dec: check them closely.", "",
    "Nothing here is a real customer's data: the sample exchange is made up.", "");
  L.push(...table("A. The read-aloud of an exchange", V.explain("en", p, rate, pol), V.explain(lang, p, rate, pol), lang));
  L.push(...table("B. With a new piece bought, cheaper than the old gold (the family receives the difference)", V.explain("en", withBuy(12848827), rate, pol), V.explain(lang, withBuy(12848827), rate, pol), lang));
  L.push(...table("C. With a new piece bought, dearer than the old gold (the family pays the difference)", V.explain("en", withBuy(30000000), rate, pol), V.explain(lang, withBuy(30000000), rate, pol), lang));
  L.push("### D. The four questions the family can ask", "", `| # | English | ${NAMES[lang]} | Words the app listens for |`, "|---|---|---|---|",
    ...V.questions("en").map((q, i) => `| ${++n} | ${q} | ${V.questions(lang)[i]} | ${(T.kw?.[i] || []).join(", ")} |`), "");
  ["Why this cut?", "Which rate?", "How was purity checked?", "What if I disagree?"].forEach((_, i) =>
    L.push(...table(`E${i + 1}. Answer to: ${V.questions("en")[i]}`, V.answer("en", i, p, rate, pol), V.answer(lang, i, p, rate, pol), lang)));
  if (T.items) L.push("### F. Names of the pieces", "", `| # | English | ${NAMES[lang]} |`, "|---|---|---|",
    ...Object.entries(T.items).map(([k, v]) => `| ${++n} | ${k} | ${v} |`), "");
  // G (7 Dec): the purity answer when a figure was typed, or the shop has no meter. After F, so the numbers above stay.
  const as = (w, pp) => ({ ...p, w: { ...p.w, src: w }, p: { ...p.p, src: pp } });
  [["G1. Answer to: How was purity checked? The weight typed, the purity read by the app (added 7 Dec)", as("manual", "ai")],
   ["G2. Answer to: How was purity checked? The purity typed by hand from the meter (added 7 Dec)", as("ai", "manual")],
   ["G3. Answer to: How was purity checked? No meter in the shop: the jeweller's touchstone estimate (added 7 Dec)", as("ai", "touchstone")]]
    .forEach(([title, q]) => L.push(...table(title, V.answer("en", 2, q, rate, pol), V.answer(lang, 2, q, rate, pol), lang)));
  // H (7 Dec, after the native-speaker review, written by an AI): a piece settled on its own melted bar. No cut at the
  // counter and an estimate until the melt; at the melt, the bar's figures. After G, so the numbers above stay.
  const settled = { ...p, rate, settle: "melt", cuts: [{ ...p.cuts[0], bp: 0, amt: 0 }], payout_paise: 26040000 };
  const melt = { bar: { mg: 19900, bp: 9171, grains_mg: 120 }, fine: { counted_mg: 18320, got_mg: 18250 }, value_paise: 25940000, status: "confirmed" };
  const dearer = { ...settled, buy: withBuy(30000000).buy };
  [["H1. Settled after melting: the read-aloud at the counter, an estimate with no cut (added 7 Dec)", (l) => V.explain(l, settled, rate, pol)],
   ["H2. Settled after melting: answer to: Why this cut? (added 7 Dec)", (l) => V.answer(l, 0, settled, rate, pol)],
   ["H3. At the melt: the bar's figures, with grains picked out and weighed apart (added 7 Dec)", (l) => V.meltText(l, melt, settled)],
   ["H4. At the melt, with a new piece bought, dearer than the old gold (added 7 Dec)", (l) => V.meltText(l, { ...melt, bar: { ...melt.bar, grains_mg: 0 } }, dearer)],
   ["H5. At the melt, when the family disagrees with the bar's reading (added 7 Dec)", (l) => V.meltText(l, { ...melt, bar: { ...melt.bar, grains_mg: 0 }, status: "disputed" }, settled)]]
    .forEach(([title, f]) => L.push(...table(title, f("en"), f(lang), lang)));
  writeFileSync(new URL(`./${lang}.md`, import.meta.url), L.join("\n") + "\n");
  console.log(lang, n, "lines");
}
