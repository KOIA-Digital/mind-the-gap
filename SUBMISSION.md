# Long Tail hackathon submission: Mind the Gap

**Link to your submission:** https://mind-the-gap.corium-launch.workers.dev (https://mindthegap.market once its DNS is live)

**Public GitHub repository:** https://github.com/KOIA-Digital/mind-the-gap

**Project name and one-line pitch**
Mind the Gap. Wall Street closes, Solana doesn't: see where tokenized stocks say the market opens next, and how often they get it right.

**What role does Coingecko API play in your project?**
It is the whole data layer. /coins/list with platforms matches each stock token's Solana mint to its CoinGecko id. /coins/{id}/market_chart gives 90 days of hourly prices for 44 tokens, which we use to score 2,220 past market opens. /simple/price gives live prices for all 44 in one call every 10 minutes, and that becomes the live call on the next open.

**How does your project use Solana?**
Every asset on the board is a tokenized stock issued on Solana by xStocks, Backpack or Ondo, identified by its mint address. These tokens keep trading when the exchange is shut, and that is the signal we measure: over 90 days they pointed the right way on 81% of opens, 85% over weekends. Each stock links straight to its Solana token on Corium, where it can be traded. We don't deploy our own program.

**Any feedback on building with Coingecko API?**
Best part: 90 days of hourly history in one call, and platform addresses in /coins/list, so going from a Solana mint to a price history took minutes. Harder: keyless calls from Cloudflare Workers always returned 429, and Demo and paid keys look alike but need different hosts and headers, so a wrong match is hard to spot. Wish list: history for many ids in one call, and a per-chain price on the coin endpoints.

**Anything else?**
Open JSON API, free to build on: https://mind-the-gap.corium-launch.workers.dev/api/board
