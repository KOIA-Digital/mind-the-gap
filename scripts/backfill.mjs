// Downloads 90 days of hourly prices for every stock into seed/, for seeding KV.
// CG_KEY=... node scripts/backfill.mjs   (works without a key, just slower)
import { STOCKS } from "../src/stocks.js";
import fs from "node:fs";

const key = process.env.CG_KEY;
const pro = process.env.CG_PLAN === "pro";
const base = pro ? "https://pro-api.coingecko.com/api/v3" : "https://api.coingecko.com/api/v3";
const headers = key ? { [pro ? "x-cg-pro-api-key" : "x-cg-demo-api-key"]: key } : {};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const gap = key ? (pro ? 200 : 2200) : 7000;

for (const s of STOCKS) {
  const f = `seed/${s.id}.json`;
  if (fs.existsSync(f) && Date.now() - fs.statSync(f).mtimeMs < 3 * 3600e3) continue;
  for (let tries = 0; tries < 5; tries++) {
    const r = await fetch(`${base}/coins/${s.id}/market_chart?vs_currency=usd&days=90`, { headers });
    if (r.ok) {
      const j = await r.json();
      fs.writeFileSync(f, JSON.stringify({ at: Date.now(), prices: j.prices }));
      console.log("ok", s.ticker, j.prices.length);
      break;
    }
    console.log("retry", s.ticker, r.status);
    await wait(30000);
  }
  await wait(gap);
}
// KV bulk file
const bulk = STOCKS.filter((s) => fs.existsSync(`seed/${s.id}.json`)).map((s) => ({ key: "hist:" + s.id, value: fs.readFileSync(`seed/${s.id}.json`, "utf8") }));
fs.writeFileSync("seed/kv-bulk.json", JSON.stringify(bulk));
console.log("kv-bulk", bulk.length);
