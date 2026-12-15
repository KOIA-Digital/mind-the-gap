# Mind the Gap

**Wall Street closes. Solana doesn't.**

Tokenized stocks (xStocks, Backpack, Ondo) trade on Solana around the clock: overnight, all weekend, through holidays. While the exchange is shut, their price is the market's live call on the next open. Mind the Gap reads that call for every tokenized stock on Solana and keeps score of how often it was right.

**Live:** https://mindthegap.market

![The station board in light mode](docs/light.png)
![Five days of one stock: the bright line is when only the token trades](docs/chart.png)
![Every stock's next open](docs/stocks.png)
![Last weekend's calls against what happened](docs/weekend.png)

## What it shows

- **The call, live.** While the US market is closed: every stock token's price against its own price at the 4 pm close, so you see where Solana thinks each stock opens.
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

## How Coingecko API is used

It is the whole data layer.

- `/coins/list?include_platform=true` matches each token's Solana mint to its CoinGecko id (`scripts/stocks.mjs`).
- `/coins/{id}/market_chart` gives 90 days of hourly prices per token, then a 2-day top-up after each open and close. Every past open is scored from it.
- `/simple/price` gives live prices for all 44 tokens in one call, every 10 minutes: the live call on the next open.

## How Solana is used

- Every asset is a tokenized stock issued on Solana by xStocks, Backpack or Ondo, identified by its mint address (`src/stocks.js`).
- These tokens trade while the exchange is shut. That trading is the signal the site measures and scores.
- Each stock links to its Solana token on Corium, where it can be traded. The project has no onchain program of its own.

The token list started from the stocks Corium (a Solana trading site by the same maker) lists, minus pre-IPO and non-US-listed names. Everything in this repository was written for this hackathon.

## Stack

One Cloudflare Worker (`src/worker.js`) with a cron every 10 minutes, KV for price history, static assets in `public/`. The scoring logic is a dependency-free module (`src/gap.js`).

### Setup

Needs Node 22 or newer. Nothing to install.

```bash
git clone https://github.com/KOIA-Digital/mind-the-gap && cd mind-the-gap
cp .env.example .dev.vars               # your CoinGecko key goes here
set -a; . ./.dev.vars; set +a
node scripts/backfill.mjs               # 90 days of history into seed/ (a few minutes)
node scripts/local.mjs                  # http://localhost:8787
```

To deploy your own on Cloudflare:

```bash
npx wrangler kv namespace create GAPS   # put the id in wrangler.toml, and remove its routes
npx wrangler secret put CG_KEY          # and CG_PLAN=pro for a paid or Analyst key
npx wrangler secret put REFRESH_KEY
npx wrangler deploy
```

API: `GET /api/board`: the whole board as JSON (CORS open), for anyone who wants to build on it.

Not investment advice.
