// The XRF report reader's rules (raseed/ui/shared/xrf.js), in node: run by tests/test_xrf.py.
import assert from "node:assert/strict";
import * as X from "../raseed/ui/shared/xrf.js";
import { purityFigures } from "../raseed/ui/shared/core.js";

// Every figure here is made up: the jeweller's reports stay out of the repository (field/ is not in git).
// karat = purity x 24 / 100 to the cent; a 0.01 karat step is 0.0417% purity, so 91.64 with 21.99 still passes
assert.ok(X.karatMatches("91.62", "21.99") && X.karatMatches("98.75", "23.70") && X.karatMatches("63.31", "15.19"));
assert.ok(!X.karatMatches("91.67", "21.99") && !X.karatMatches("91.62", "22.09") && !X.karatMatches("191.62", "45.99"));
assert.ok(X.karatMatches("91.64", "21.99"));

// the table: every cell read and the parts add to 99.99; or up to two unread when the rest already add to 99.99
const gold = Object.fromEntries(X.LAYOUTS.gold.flat().map((n) => [n, "0.00"]));
const t1 = X.tableVerdict("86.20", { ...gold, Silver: "8.90", Copper: "3.25", Zinc: "0.03", Ruthenium: "1.57", Cadmium: "0.04" });
assert.ok(t1.ok && t1.sum === 9999);
assert.deepEqual(t1.hidden, ["Ruthenium 1.57"]); assert.deepEqual(t1.solder, ["Cadmium 0.04"]);
assert.ok(!X.tableVerdict("64.10", { ...gold, Silver: "7.20", Copper: "23.90", Zinc: "3.52", Cadmium: "0.47", Lead: "0.79" }).ok);   // 3.53 misread
const t2 = X.tableVerdict("91.62", { ...gold, Silver: "2.60", Copper: "5.62", Zinc: "0.12", Cadmium: "0.03", Tin: null, Other: null });
assert.ok(t2.ok); assert.deepEqual(t2.implied, ["Tin", "Other"]); assert.equal(t2.cells.Tin, "0.00");
assert.ok(!X.tableVerdict("91.62", { ...gold, Silver: "2.60", Copper: "5.62", Zinc: "0.12", Cadmium: "0.03", Tin: null, Lead: null, Other: null }).ok);
assert.ok(!X.tableVerdict("90.20", { ...gold, Silver: "1.90", Copper: "4.85", Zinc: "1.30", Ruthenium: null, Iridium: "0.40", Cadmium: "0.85" }).ok);   // a 0.49 unread
assert.deepEqual(X.tableVerdict("90.20", { ...gold, Silver: null }).hidden, []);

// the 99.99 total settles one cell from its crops' own reads (votes: text -> crops), only when one way adds up
const V = (odd = {}) => Object.fromEntries(Object.entries({ ...gold, Silver: "4.00", Copper: "5.50", Zinc: "0.45", Cadmium: "0.04" })
  .map(([n, v]) => [n, odd[n] || { [v]: 5 }]));   // with 90.00 these add to 99.99
assert.ok(X.resolveTable("90.00", V()).ok); assert.deepEqual(X.resolveTable("90.00", V()).implied, []);
const r0 = X.resolveTable("90.00", V({ Tin: {} }));   // as before: an unread cell is 0.00 when the rest add up
assert.ok(r0.ok); assert.deepEqual(r0.implied, ["Tin"]);
const r1 = X.resolveTable("90.00", V({ Cadmium: { "0.04": 1, "0.01": 1 } }));   // a faint cell: one crop read it right
assert.ok(r1.ok); assert.equal(r1.cells.Cadmium, "0.04"); assert.deepEqual(r1.implied, ["Cadmium"]);
const r2 = X.resolveTable("90.00", V({ Zinc: { "0.48": 3, "0.45": 2 } }));   // three crops misread, two read it right
assert.ok(r2.ok); assert.equal(r2.cells.Zinc, "0.45"); assert.deepEqual(r2.implied, ["Zinc"]);
assert.ok(!X.resolveTable("90.00", V({ Copper: { "5.56": 5 }, Silver: { "4.00": 2 } })).ok);   // a sure misread: no way adds up
assert.ok(!X.resolveTable("90.00", V({ Cadmium: {} })).ok);   // nothing read: only 0.00, and that doesn't add up
assert.ok(!X.resolveTable("90.00", V({ Zinc: { "0.48": 3, "0.45": 2 }, Copper: { "5.50": 3, "5.47": 2 } })).ok);   // two ways add up
assert.ok(!X.resolveTable("90.00", V({ Zinc: { "0.45": 1 }, Cadmium: { "0.04": 1 }, Tin: { "0.00": 2 } })).ok);   // three doubtful cells
// two doubtful cells whose misreads cancel (copper 5.50 read 5.56, cadmium 0.06 read 0.00): the total fixes only their sum
const V2 = { ...V(), Silver: { "3.94": 5 }, Copper: { "5.56": 2 }, Cadmium: { "0.00": 2 }, Zinc: { "0.45": 5 } };   // 90.00 + 3.94 + 5.50 + 0.45 + 0.06 + 0.04
assert.ok(!X.resolveTable("90.00", { ...V2, Tin: { "0.04": 5 } }).ok);
assert.ok(X.resolveTable("90.00", { ...V2, Tin: { "0.04": 5 } }, { maxPicks: 2 }).ok);   // the two-cell rule would have taken it

// the red line: tall parts along a 3-degree tilt beat a longer line of small ones (the note under the table)
const W = 400, H = 200, m = new Uint8Array(W * H), box = (x, y, w, h) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) m[j * W + i] = 1; };
const tilt = Math.tan((3 * Math.PI) / 180);
for (let i = 0; i < 12; i++) box(20 + i * 28, Math.round(40 + (20 + i * 28) * tilt), 12, 18);
for (let i = 0; i < 30; i++) box(10 + i * 12, 160, 6, 7);
const comps = X.components(m, W, H);
assert.equal(comps.length, 42);
const line = X.purityLine(comps);
assert.equal(line.members.length, 12);   // within 1 degree: over 300 px every angle that close lines them up inside the window
assert.ok(Math.abs((line.th * 180) / Math.PI - 3) <= 1, `angle ${(line.th * 180) / Math.PI}`);
assert.equal(X.groups(line.members, line.th, 0.42 * line.hb).length, 12);

// value columns: from rows of six words; a missing value leaves that cell empty
const w = (cx) => ({ cx, x: cx - 10, y: 0, w: 20, h: 8 });
const rows = [[5, 60, 120, 200, 260, 330].map(w), [5, 61, 118, 199, 262, 331].map(w), [6, 119, 201, 263, 329].map(w)];
const cells = X.valueCells(rows);
assert.deepEqual(cells.map((r) => r.map((c) => c && c.cx)), [[60, 200, 330], [61, 199, 331], [null, 201, 329]]);
assert.equal(X.valueCells([rows[2]]), null);

// the simulated screen's made-up reports pass the reader's own checks, in both layouts, with and without a hidden metal
let seed = 7;
const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const seen = new Set();
for (let i = 0; i < 400; i++) {
  const p = (i % 5 === 0 ? 98 + R() * 1.99 : 60 + R() * 37.9).toFixed(2), r = X.simReport(p, R), v = X.tableVerdict(r.purity, r.cells);
  assert.ok(v.ok && v.sum === X.TOTAL && v.unread.length === 0, `${p}: parts add to 99.99`);
  assert.ok(X.karatMatches(r.purity, r.karat), `${p}: karat`);
  assert.equal(r.layout, +p >= 98 ? "puregold" : "gold");
  assert.deepEqual(Object.keys(r.cells).sort(), X.LAYOUTS[r.layout].flat().sort());
  assert.deepEqual(r.hidden, v.hidden.map((h) => h.split(" ")[0]));
  seen.add(`${r.layout} ${r.hidden.length > 0}`);
}
assert.ok(seen.has("gold true") && seen.has("gold false") && seen.has("puregold false"));
assert.deepEqual(X.simReport("99.99").cells.Silver, "0.00");

// a dot the photo lost is put back; a lost last digit is not
assert.deepEqual(["447", "000", "2084", "0447", "61", "0.0", "4.47", "12345"].map(X.cellText), ["4.47", "0.00", "20.84", "4.47", "61", "0.0", "4.47", "12345"]);

// what the receipt keeps (p.xrf): hidden metals first, then the largest; always within the server's 200 characters
const tv = X.tableVerdict("86.20", { ...gold, Silver: "8.90", Copper: "3.25", Zinc: "0.03", Ruthenium: "1.57", Cadmium: "0.04" });
assert.equal(X.reportText("20.69", tv), "karat 20.69; ruthenium 1.57, silver 8.90, copper 3.25, cadmium 0.04, zinc 0.03; parts add to 99.99");
assert.equal(X.reportText("20.69", { ok: false }), "karat 20.69; table not read");
assert.equal(X.reportText("23.99", X.tableVerdict("99.99", gold)), "karat 23.99; no other metal; parts add to 99.99");
const full = Object.fromEntries(X.LAYOUTS.gold.flat().map((n, i) => [n, i < 17 ? "0.55" : "0.64"]));   // 17 x 0.55 + 0.64 + 90.00
const long = X.reportText("21.60", X.tableVerdict("90.00", full));
assert.ok(long.length <= 200 && long.startsWith("karat 21.60; iridium 0.55, osmium 0.55, ruthenium 0.55, rhenium 0.55, other 0.64,") && /, \d+ more; parts add to 99\.99$/.test(long), long);

// the receipt names the source
assert.equal(purityFigures({ meter_bp: 9162, src: "xrf" }), "meter 91.62% (read from a photo of the XRF report)");
assert.equal(purityFigures({ meter_bp: 9162, src: "xrf" }, true), "meter 91.62 XRF report");
console.log("xrf ok");
