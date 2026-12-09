// Helper for tests/test_parity.py: runs the counter app's own receipt code (raseed/ui/shared/core.js) under Node.
//   node tests/js_sign.mjs sign '<json args>'          -> {payload, sig, jwk, kid, code, digest}
//   node tests/js_sign.mjs melt '<json {receipt, melt}>'   -> {jwk, kid, receipt, rsig, melt, msig, open, settled}
//   node tests/js_sign.mjs verify '<json {payload,sig,jwk}>' -> {ok}
import * as C from "../raseed/ui/shared/core.js";

const [mode, arg] = process.argv.slice(2);
const input = JSON.parse(arg);
if (mode === "sign") {
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]);
  const jwk = await C.publicJwk(pair);
  const kid = await C.keyId(jwk);
  const payload = C.buildPayload({ ...input, kid });
  const sig = await C.sign(pair.privateKey, payload);
  console.log(JSON.stringify({ payload, sig, jwk, kid, code: await C.receiptCode(payload, sig), digest: await C.digest(payload) }));
} else if (mode === "melt") {   // a receipt settled after melting, then its melt record, both signed by one phone key (7 Dec)
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]);
  const jwk = await C.publicJwk(pair);
  const kid = await C.keyId(jwk);
  const receipt = C.buildPayload({ ...input.receipt, kid, settle: "melt" });
  const rsig = await C.sign(pair.privateKey, receipt);
  const melt = C.buildMelt({ ...input.melt, kid, shop: receipt.shop, staff: receipt.staff, receipt,
    receipt_hash: await C.digest(receipt), receipt_code: await C.receiptCode(receipt, rsig) });
  const msig = await C.sign(pair.privateKey, melt);
  console.log(JSON.stringify({ jwk, kid, receipt, rsig, melt, msig, open: C.settlement(receipt), settled: C.settlement(receipt, melt) }));
} else if (mode === "verify") {
  console.log(JSON.stringify({ ok: await C.verifySig(input.jwk, input.payload, input.sig) }));
}
