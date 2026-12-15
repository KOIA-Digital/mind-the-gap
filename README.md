# Mind the Gap

**Wall Street closes. Solana doesn't.**

Tokenized stocks (xStocks, Backpack, Ondo) trade on Solana around the clock: overnight, all weekend, through holidays. While the exchange is shut, their price is the market's live call on the next open. Mind the Gap reads that call for every tokenized stock on Solana and keeps score of how often it was right.

**Live:** https://mindthegap.market (or https://mind-the-gap.corium-launch.workers.dev)

## What it shows

- **The call, live.** While the US market is closed: every stock token's price against its last official close, so you see where Solana thinks each stock opens.
- **The track record.** Over the last 90 days, how often the call pointed the right way, how much of the opening move it already had, split into weekends and weeknights.
- **Last weekend.** Friday's close → Solana's Monday call → what actually happened at the bell, stock by stock.
- **Every stock, every issuer.** 44 tokens from three issuers, with call accuracy per token and per issuer, so you can see whose token tracks best.

## How a gap is scored

| | |
|---|---|
| **Close** | the token's price at the 4 pm ET bell (1 pm on early-close days) |
| **Call** | the token's last price before the 9:30 am ET open |
| **Outcome** | the token's price 30 min after the open, by then arbitraged back to the real stock |
| **Hit** | call and outcome point the same way, counted when the open moved ≥ 0.25% |
| **Priced in** | median of call ÷ outcome: how much of the move was already on Solana |

Prices are CoinGecko's, blended across every market a token trades on, Solana and beyond. A token is only ever compared with itself; the exchange's own quotes aren't used, and on weekdays the call includes what Wall Street's pre-market already knew.

US holidays and early closes are handled; weekends and holidays count as one long gap.

## Data: CoinGecko API

- `/coins/{id}/market_chart`: 90 days of hourly prices per token, then a 2-day top-up after each open and close.
- `/simple/price`: live prices and 24h volume for all 44 tokens in one call, every 10 minutes.
- `/coins/list?include_platform=true`: maps each Solana mint to its CoinGecko id (see `scripts/`).

The token list is every Solana tokenized stock from xStocks, Backpack and Ondo that CoinGecko tracks, minus pre-IPO and non-US-listed names.

## Stack

One Cloudflare Worker (`src/worker.js`) with a cron every 10 minutes, KV for price history, static assets in `public/`. The scoring logic is a dependency-free module (`src/gap.js`).

```bash
node scripts/backfill.mjs      # 90 days of history into seed/ (CG_KEY=… optional)
node scripts/local.mjs         # local preview at http://localhost:8787
npx wrangler kv namespace create GAPS   # put the id in wrangler.toml
npx wrangler secret put CG_KEY          # Demo or Analyst key (CG_PLAN=pro for paid)
npx wrangler deploy
```

API: `GET /api/board`: the whole board as JSON (CORS open), for anyone who wants to build on it.

Not investment advice.
