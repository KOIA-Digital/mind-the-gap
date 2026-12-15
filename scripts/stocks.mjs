// Rebuilds src/stocks.js: Solana tokenized stocks (xStocks, Backpack, Ondo) mapped to CoinGecko ids by mint.
// node scripts/stocks.mjs stocks-source.json   (a list of {mint, ticker, company, issuer, image})
import fs from "node:fs";
const src = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const list = await (await fetch("https://api.coingecko.com/api/v3/coins/list?include_platform=true")).json();
const bySol = new Map(list.filter((c) => c.platforms?.solana).map((c) => [c.platforms.solana, c.id]));
const SKIP = new Set(["BXBL", "ADSx", "SKHY"]); // pre-IPO, Xetra, Korea: not on US hours
const out = src.filter((s) => bySol.has(s.mint) && !SKIP.has(s.ticker)).map((s) => ({ id: bySol.get(s.mint), ticker: s.ticker, company: s.company, issuer: s.issuer, mint: s.mint, image: s.image, baseVol: s.vol ?? 0 }));
fs.writeFileSync("src/stocks.js", "// Every tokenized stock on Solana that CoinGecko tracks (built by scripts/stocks.mjs).\nexport const STOCKS = " + JSON.stringify(out, null, 1) + ";\n");
console.log(out.length, "stocks");
