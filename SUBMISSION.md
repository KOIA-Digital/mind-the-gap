# Long Tail hackathon submission: Mind the Gap

**One line:** Wall Street closes, Solana doesn't. Mind the Gap reads Solana's tokenized stocks while the exchange is shut, treats their price as a live call on the next open, and scores every call.

**Problem.** Stock traders go blind for 65 hours every weekend and 17.5 hours every night. Tokenized stocks on Solana keep trading through all of it, but nobody shows whether that price means anything.

**What we built.** A live board that shows Solana's call on the next US open for 44 tokenized stocks from xStocks, Backpack and Ondo, plus a 90-day track record: how often the call pointed the right way, how much of the opening move was already priced in, last weekend stock by stock, and which issuer's tokens track best.

**Result so far.** Over the last 90 days Solana called the direction of 8 in 10 US opening moves (1,790 of 2,220 opens that moved ≥ 0.25%, across 44 tokens), 85% over weekends, with about two thirds of the opening move already in the price before the bell.

**CoinGecko API use.** `market_chart` (hourly history), `simple/price` (live prices + volume for all tokens in one call, every 10 min), `coins/list?include_platform=true` (Solana mint → CoinGecko id). The long tail here is the tail of the clock: the hours the exchange is closed and only Solana is trading.

**Stack.** Cloudflare Worker + cron + KV; static page; open JSON API at `/api/board`.

**Links.** Live: https://mindthegap.market · Repo: https://github.com/KOIA-Digital/mind-the-gap · Demo video: <link>
