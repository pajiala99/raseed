// Writes one review sheet per language from the counter app's voice module (raseed/ui/app/voice.js): every sentence
// the app speaks for a sample exchange, numbered, with the English beside it. Run: node docs/voice-review/make.mjs
import { writeFileSync } from "node:fs";
import * as V from "../../raseed/ui/app/voice.js";

const NAMES = { hi: "Hindi", kn: "Kannada", ta: "Tamil", te: "Telugu", mr: "Marathi", bn: "Bengali" };
// the sample receipts of tests/js_voice.mjs: 20.40 g chain, 400 mg stones, 22K (91.60%), IBJA rate, 2% melting loss
const p = { item: { desc: "Chain" }, w: { gross_mg: 20400, stones_mg: 400, net_mg: 20000 }, p: { used_bp: 9160 },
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
  writeFileSync(new URL(`./${lang}.md`, import.meta.url), L.join("\n") + "\n");
  console.log(lang, n, "lines");
}
