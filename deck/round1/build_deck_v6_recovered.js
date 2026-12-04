// Builds the 7-slide Raseed deck (called Kasauti in the team's original) in the style of the team's winning SafeTrail pitch
// (Tech4Bharat 2026, Theme 2 Jeweltech, Problem 2.1, team Lightfos). Content comes from the
// team's original 13-slide deck; its mockups are pulled out by extract_original.py.
// Run:  node build_deck.js [out.pptx]
// Fonts: Avenir Next Condensed (titles) and Helvetica Neue (body) ship with macOS, and Keynote
// embeds them in the PDF, so submit the PDF. PowerPoint on Windows substitutes its own fonts.
const path = require("path");
const pptxgen = require("pptxgenjs");
const React = require("react");
const ReactDOMServer = require("react-dom/server");
const sharp = require("sharp");
const lu = require("react-icons/lu");

const SKILL = process.env.PPTX_SKILL_DIR;
const OUT = process.argv[2] || path.join(__dirname, "..", "Raseed_Lightfos_Tech4Bharat2026_v2.pptx");
const A = (f) => path.join(__dirname, "assets", f);
const HEAD = "Avenir Next Condensed";
const BODY = "Helvetica Neue";

// The original deck's palette, sampled from its PDF.
const THEME = {
  name: "Raseed",
  headFontFace: HEAD,
  bodyFontFace: BODY,
  colors: {
    dk1: "1A1714", lt1: "FFFFFF", dk2: "4A453F", lt2: "F6F3EE",
    accent1: "B8862B", accent2: "8C6A1F", accent3: "B3261E", accent4: "21774E", accent5: "6E6A64", accent6: "F6ECD8",
    hlink: "8C6A1F", folHlink: "6E6A64",
  },
};
const HEX = THEME.colors;
const USE_SCHEME = process.env.KASAUTI_HEX !== "1"; // KASAUTI_HEX=1 writes plain hex everywhere

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE"; // 13.333 x 7.5 in
pres.theme = { headFontFace: HEAD, bodyFontFace: BODY };
pres.title = "Raseed: every old-gold exchange on a receipt the family can check";
pres.author = "Team Lightfos";
pres.company = "Team Lightfos";
pres.subject = "Tech4Bharat 2026, Theme 2 Jeweltech, Problem 2.1";

const SC = pres.SchemeColor;
const C = USE_SCHEME
  ? { ink: SC.text1, body: SC.text2, white: SC.background1, cream: SC.background2, gold: SC.accent1, goldText: SC.accent2, red: SC.accent3, green: SC.accent4, muted: SC.accent5, goldTint: SC.accent6 }
  : { ink: HEX.dk1, body: HEX.dk2, white: HEX.lt1, cream: HEX.lt2, gold: HEX.accent1, goldText: HEX.accent2, red: HEX.accent3, green: HEX.accent4, muted: HEX.accent5, goldTint: HEX.accent6 };
// Tints with no theme slot (hex only).
const X = { darkCard: "2B2722", soft: "D9D3CA", warm: "F2EEE8", dim: "9A948B", border: "E4DCCF", goldBright: "E3AD3F", grey: "A8A29A", redSoft: "EB8574" };

// ---------- helpers ----------
const iconCache = new Map();
async function icon(name, hex, px = 256) {
  const key = `${name}:${hex}:${px}`;
  if (iconCache.has(key)) return iconCache.get(key);
  const Comp = lu[name];
  if (!Comp) throw new Error(`missing icon ${name}`);
  let svg = ReactDOMServer.renderToStaticMarkup(React.createElement(Comp, { size: px }));
  svg = svg.replace(/currentColor/g, `#${hex}`);
  if (!svg.includes("xmlns=")) svg = svg.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
  const buf = await sharp(Buffer.from(svg)).resize(px, px).png().toBuffer();
  const data = `image/png;base64,${buf.toString("base64")}`;
  iconCache.set(key, data);
  return data;
}
// "LuTriangleAlert" -> "Triangle alert icon"
const iconAlt = (name) => name.replace(/^Lu/, "").replace(/([a-z])([A-Z0-9])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase()).replace(/ (.)/g, (m, c) => " " + c.toLowerCase()) + " icon";

// Avenir Next Condensed has no rupee sign; Helvetica Neue does, so every "₹" is set in it.
function runs(str, opts = {}) {
  return str
    .split(/(₹)/)
    .filter((t) => t.length)
    .map((t) => ({ text: t, options: t === "₹" ? { ...opts, fontFace: BODY } : { ...opts } }));
}
// One paragraph: paragraph options go on its first run, breakLine on its last.
function para(parts, pOpts = {}, brk = true) {
  const out = [];
  for (const [str, o] of parts) out.push(...runs(str, o || {}));
  Object.assign(out[0].options, pOpts);
  if (brk) out[out.length - 1].options.breakLine = true;
  return out;
}
function tb(slide, content, o) {
  slide.addText(typeof content === "string" ? runs(content) : content, {
    isTextBox: true, margin: 0, fontFace: BODY, valign: "top", color: C.ink, ...o,
  });
}
const head = (slide, text, x, y, w, o = {}) => tb(slide, text, { x, y, w, h: 0.36, fontFace: HEAD, fontSize: 20, bold: true, valign: "middle", ...o });
function subtitle(slide, text, o = {}) {
  tb(slide, text, { x: 0.6, y: 1.1, w: 12.13, h: 0.36, fontSize: 14, color: C.muted, valign: "middle", ...o });
}
function box(slide, { x, y, w, h, fill = C.white, radius = 0.08, line, dash, name }) {
  const o = { x, y, w, h, rectRadius: radius, fill: { color: fill }, objectName: name };
  if (line) o.line = { color: line, width: 1, ...(dash ? { dashType: "dash" } : {}) };
  slide.addShape(pres.shapes.ROUNDED_RECTANGLE, o);
}
async function glyph(slide, name, hex, x, y, s) {
  slide.addImage({ data: await icon(name, hex), x, y, w: s, h: s, altText: iconAlt(name) });
}
function sources(slide, text) {
  tb(slide, text, { x: 0.6, y: 6.7, w: 12.13, h: 0.26, fontSize: 9.5, color: C.muted, valign: "middle" });
}

// ---------- layouts ----------
const titleOpts = (o) => ({ name: "title", type: "title", fontFace: HEAD, bold: true, margin: 0, valign: "top", align: "left", ...o });
pres.defineSlideMaster({
  title: "Title Split",
  background: { color: C.cream },
  objects: [
    { rect: { x: 0, y: 0, w: 7.15, h: 7.5, fill: { color: C.ink } } },
    { placeholder: { options: titleOpts({ x: 0.6, y: 2.08, w: 6.2, h: 0.95, fontSize: 26, color: X.goldBright }), text: "" } },
  ],
});
pres.defineSlideMaster({
  title: "Light",
  background: { color: C.cream },
  objects: [{ placeholder: { options: titleOpts({ x: 0.6, y: 0.45, w: 12.13, h: 0.66, fontSize: 34, color: C.ink }), text: "" } }],
});
pres.defineSlideMaster({
  title: "Split",
  background: { color: C.cream },
  objects: [
    { rect: { x: 0, y: 0, w: 5.0, h: 7.5, fill: { color: C.ink } } },
    { placeholder: { options: titleOpts({ x: 0.5, y: 0.5, w: 4.1, h: 1.55, fontSize: 32, color: C.white }), text: "" } },
  ],
});
pres.defineSlideMaster({
  title: "Dark",
  background: { color: C.ink },
  objects: [{ placeholder: { options: titleOpts({ x: 0.6, y: 0.45, w: 8.2, h: 0.66, fontSize: 34, color: C.white }), text: "" } }],
});

// ---------- v2: placeholders the team must fill are highlighted ----------
const PH = (t, dark = false) => [t, dark ? { bold: true, color: "1A1714", highlight: "F2C94C" } : { bold: true, color: "7A1C14", highlight: "FFE58F" }];
const simBadge = (s, x, y) => {
  box(s, { x, y, w: 0.95, h: 0.24, fill: "FFFFFF", radius: 0.05, line: HEX.accent3 });
  tb(s, "SIMULATED", { x, y, w: 0.95, h: 0.24, fontSize: 9, bold: true, color: C.red, align: "center", valign: "middle", charSpacing: 1 });
};
const bullets = (items, o) => items.flatMap((parts, i) => para(parts, { bullet: { indent: 11 }, paraSpaceAfter: o.gap || 6 }, i < items.length - 1));

// ---------- 1: hook ----------
async function slide1() {
  pres.addSection({ title: "Problem" });
  const s = pres.addSlide({ masterName: "Title Split", sectionTitle: "Problem" });
  tb(s, "Tech4Bharat 2026  ·  Theme 2 Jeweltech  ·  Problem 2.1  ·  Team Lightfos", { x: 0.6, y: 0.42, w: 6.3, h: 0.3, fontSize: 12, color: X.soft, valign: "middle" });
  s.addImage({ path: A("orig_logo.png"), x: 0.6, y: 0.88, w: 0.8, h: 0.8, altText: "Raseed logo" });
  tb(s, "Raseed", { x: 1.55, y: 0.8, w: 4.5, h: 0.6, fontFace: "Georgia", fontSize: 40, color: C.white, valign: "middle" });
  tb(s, para([["रसीद  ·  ರಸೀದಿ  ·  ", {}], ["THE RECEIPT", { charSpacing: 2 }]], {}, false), { x: 1.58, y: 1.38, w: 4.8, h: 0.3, fontSize: 12, color: X.goldBright, valign: "middle" });
  s.addText([{ text: "A 5% cut on one wedding chain is ₹13,000.", options: { breakLine: true } }, { text: "The family leaves with nothing in writing." }], { placeholder: "title", align: "left", fontSize: 24, y: 1.95, h: 0.95 });
  tb(s, "Purity, weight and “melting loss” are spoken at the counter. Nothing can be checked later.", { x: 0.6, y: 2.98, w: 6.2, h: 0.6, fontSize: 14, color: X.warm });
  tb(s, "Where it breaks", { x: 0.6, y: 3.72, w: 3, h: 0.28, fontSize: 12.5, bold: true, color: X.goldBright, valign: "middle" });
  const breaks = [["Nothing written", "Deductions are explained out loud, not itemised."], ["Nothing to re-check", "The family can't reconstruct what was measured."], ["No proof either way", "An honest jeweller can't show a fair quote was fair."]];
  const bx = [0.6, 2.85, 4.95], bw = [2.15, 2.0, 2.1];
  breaks.forEach(([t, d], i) => {
    tb(s, t, { x: bx[i], y: 4.04, w: bw[i], h: 0.32, fontFace: HEAD, fontSize: 17, bold: true, color: X.redSoft, valign: "middle" });
    tb(s, d, { x: bx[i], y: 4.38, w: bw[i] - 0.08, h: 0.52, fontSize: 11, color: X.soft });
  });
  tb(s, "Why it matters", { x: 0.6, y: 5.0, w: 3, h: 0.28, fontSize: 12.5, bold: true, color: X.goldBright, valign: "middle" });
  const stats = [["~₹1.6–2 lakh cr", "of old gold recycled a year*"], ["2–5%", "deducted, never itemised"], [">50%", "of Tanishq's sales involve old gold"]];
  const sx = [0.6, 2.95, 4.95], sw = [2.3, 1.95, 2.1];
  stats.forEach(([n, l], i) => {
    tb(s, n, { x: sx[i], y: 5.3, w: sw[i], h: 0.4, fontFace: HEAD, fontSize: 21, bold: true, color: X.goldBright, valign: "middle" });
    tb(s, l, { x: sx[i], y: 5.7, w: sw[i] - 0.05, h: 0.4, fontSize: 10.5, color: X.soft });
  });
  tb(s, para([["Same 20 g chain, ", {}], PH("[5]", true), [" shops: offers ranged ₹", {}], PH("[X]", true), ["–₹", {}], PH("[Y]", true)], {}, false), { x: 0.6, y: 6.2, w: 6.3, h: 0.34, fontSize: 13, color: X.warm, valign: "middle" });
  tb(s, "*125–150 t (Deccan Herald) × ₹13,020/g, 22K (ClearTax, 29 Oct 2026) ≈ ₹1.63–1.95 lakh cr. 5% of 20 g × ₹13,020/g = ₹13,020. 2–5%: IIFL Finance. Tanishq: BusinessLine, Apr 2026.", { x: 0.6, y: 6.62, w: 6.35, h: 0.5, fontSize: 9, color: X.dim });
  s.addImage({ path: A("photo_shop.jpg"), x: 7.15, y: 0, w: 6.183, h: 7.5, altText: "Photo: gold necklaces and bangles on display in a jewellery shop in Varanasi" });
  tb(s, "A jeweller's display in Varanasi", { x: 7.55, y: 6.5, w: 5.4, h: 0.34, fontFace: HEAD, fontSize: 17, bold: true, color: C.white, valign: "middle" });
  tb(s, "Photo: juggadery, Wikimedia Commons, CC BY-SA 2.0", { x: 7.55, y: 6.84, w: 5.4, h: 0.26, fontSize: 9.5, color: X.soft, valign: "middle" });
  s.addNotes("SAY: A 5% cut on one 20-gram wedding chain is 13,000 rupees, and the family leaves with nothing in writing. Photo: juggadery, Wikimedia Commons, CC BY-SA 2.0.");
}

// ---------- 2: field findings ----------
async function slide2() {
  const s = pres.addSlide({ masterName: "Light", sectionTitle: "Problem" });
  s.addText("Every number is spoken. None is provable.", { placeholder: "title", align: "left" });
