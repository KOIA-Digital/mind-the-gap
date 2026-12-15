// Local preview: node scripts/local.mjs  → http://localhost:8787
// KV is a Map seeded from seed/*.json; OFFLINE=1 skips CoinGecko calls.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import worker from "../src/worker.js";
process.chdir(new URL("..", import.meta.url).pathname);

const kv = new Map();
for (const f of fs.readdirSync("seed").filter((f) => f.endsWith(".json") && f !== "kv-bulk.json")) {
  kv.set("hist:" + f.slice(0, -5), fs.readFileSync(path.join("seed", f), "utf8"));
}
const env = {
  CG_KEY: process.env.CG_KEY, CG_PLAN: process.env.CG_PLAN, REFRESH_KEY: "local",
  GAPS: {
    async get(k, type) { const v = kv.get(k); return v == null ? null : type === "json" ? JSON.parse(v) : v; },
    async put(k, v) { kv.set(k, v); },
  },
  ASSETS: {
    async fetch(req) {
      const u = new URL(req.url);
      const p = path.join("public", u.pathname === "/" ? "index.html" : u.pathname);
      if (!fs.existsSync(p)) return new Response("not found", { status: 404 });
      const type = p.endsWith(".html") ? "text/html" : p.endsWith(".svg") ? "image/svg+xml" : p.endsWith(".png") ? "image/png" : "application/octet-stream";
      return new Response(fs.readFileSync(p), { headers: { "content-type": type } });
    },
  },
};
if (process.env.OFFLINE) {
  const real = globalThis.fetch;
  globalThis.fetch = (u, o) => String(u).includes("coingecko") ? Promise.resolve(new Response("{}", { status: 503 })) : real(u, o);
}
http.createServer(async (req, res) => {
  const r = await worker.fetch(new Request("http://localhost:8787" + req.url), env, {});
  res.writeHead(r.status, Object.fromEntries(r.headers));
  res.end(Buffer.from(await r.arrayBuffer()));
}).listen(8787, () => console.log("http://localhost:8787"));
