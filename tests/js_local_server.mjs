// Plays a list of requests to the server that runs in the browser (raseed/ui/local) and prints its answers, for
// tests/test_local_server.py. Read from stdin: { now, rate, keys: {staff: private JWK}, state?, requests: [{method, path, body, now?}] }.
import { readFileSync } from "node:fs";
import { createServer } from "../raseed/ui/local/server.js";

const job = JSON.parse(readFileSync(0, "utf8")), mem = new Map(job.state ? [["state", job.state]] : []), alg = { name: "ECDSA", namedCurve: "P-256" };
let now = job.now;
const io = {
  get: async (k) => k === "keys" ? mem.get(k) : structuredClone(mem.get(k)), set: async (k, v) => { mem.set(k, k === "keys" ? v : structuredClone(v)); },
  clearPhotos: async () => { for (const k of [...mem.keys()]) if (k.startsWith("photos:")) mem.delete(k); },
};
const pairs = async () => Object.fromEntries(await Promise.all(Object.entries(job.keys).map(async ([staff, { d, ...pub }]) => [staff, {
  privateKey: await crypto.subtle.importKey("jwk", { ...pub, d }, alg, false, ["sign"]), publicKey: await crypto.subtle.importKey("jwk", pub, alg, true, ["verify"]) }])));
const handle = createServer({ io, lock: (fn) => fn(), published: async () => job.rate, clock: () => now, pairs }), out = [];
for (const r of job.requests) { now = r.now ?? now; out.push(await handle(r.method, r.path, r.body)); }
console.log(JSON.stringify(out));
