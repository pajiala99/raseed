// First script on every page of the GitHub Pages copy (tools/build_pages.py puts it there): the pages' calls to /api/ are
// answered by server.js in this browser, and every other request goes out as usual. With no connection a call fails, as
// it would with a server elsewhere, so the counter app still queues its receipts and syncs them later.
(() => {
  const real = window.fetch.bind(window), api = "/api/", local = "/local/", files = { metrics: "metrics.json" };   // measured results: a file made with the site
  let server = null; const mem = new Map();

  // The demo shop lives in this browser's IndexedDB, apart from the counter app's own store. A browser that keeps nothing
  // (some private windows) gets a shop that lasts as long as the page.
  function keep() {
    const inMemory = { get: async (k) => structuredClone(mem.get(k)), set: async (k, v) => { mem.set(k, structuredClone(v)); }, clearPhotos: async () => { for (const k of mem.keys()) if (k.startsWith("photos:")) mem.delete(k); } };
    return new Promise((ok) => {
      let open; try { open = indexedDB.open("raseed-demo-shop", 1); } catch { return ok(inMemory); }
      open.onupgradeneeded = () => open.result.createObjectStore("kv");
      open.onerror = () => ok(inMemory);
      open.onsuccess = () => {
        const run = (mode, act) => new Promise((done, fail) => {
          const tx = open.result.transaction("kv", mode), req = act(tx.objectStore("kv"));
          tx.oncomplete = () => done(req.result); tx.onerror = tx.onabort = () => fail(tx.error);
        });
        ok({ get: (k) => run("readonly", (s) => s.get(k)), set: (k, v) => run("readwrite", (s) => s.put(v, k)),
          clearPhotos: () => run("readwrite", (s) => s.delete(IDBKeyRange.bound("photos:", "photos:\uffff"))) });
      };
    });
  }
  // One request at a time, across every page of the demo open in this browser
  let queue = Promise.resolve();
  const lock = (fn) => navigator.locks ? navigator.locks.request("raseed-demo-shop", fn) : (queue = queue.catch(() => {}).then(fn));
  // The day's rate, read from IBJA by a GitHub job and published with the site; checked again every 10 minutes
  let rate = null, rateAt = 0;
  async function currentRate() {
    if (!rate || Date.now() - rateAt > 600_000) {
      try { const r = await real(api + "rate.json", { cache: "no-cache", signal: AbortSignal.timeout?.(5000) }); if (r.ok) rate = await r.json(); } catch { /* keep the last one */ }
      rateAt = Date.now();
    }
    return rate;
  }
  const start = async () => (await import(local + "server.js")).createServer({ io: await keep(), lock, published: currentRate });

  window.fetch = async (input, init = {}) => {
    const url = new URL(input instanceof Request ? input.url : input, location.href);
    if (url.origin !== location.origin || !url.pathname.startsWith(api) || url.pathname.endsWith(".json")) return real(input, init);
    const path = url.pathname.slice(api.length);
    if (path in files) return real(api + files[path], init);
    if (!navigator.onLine) throw new TypeError("Failed to fetch");
    server ??= start().catch((e) => { server = null; throw e; });
    let answer;
    try { answer = await (await server)((init.method || "GET").toUpperCase(), path, init.body ? JSON.parse(init.body) : {}); }
    catch (e) { console.error(e); server = null; answer = { status: 500, body: { detail: "The demo couldn't answer. Reload the page and try again." } }; }
    return new Response(JSON.stringify(answer.body), { status: answer.status, headers: { "content-type": "application/json" } });
  };
})();
