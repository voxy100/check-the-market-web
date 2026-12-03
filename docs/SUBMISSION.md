# Submission kit (drafts for Voxy)

## Name

**Check The Market** (product name **CheckTheMarket**, short **CTM**).

This web app is the companion web version of the same product as the Check The Market Telegram bot ([@checkthemarketbot](https://t.me/checkthemarketbot), repo [voxy100/check-the-market](https://github.com/voxy100/check-the-market)). They share a name and a brand, but this is a **separate repository** and a **separate hackathon entry** (Data and Visualisation). Suggested GitHub repo for this app: `check-the-market-web` (for example `voxy100/check-the-market-web`), so it is not confused with the bot repo.

## DoraHacks BUIDL text

**Name:** Check The Market
**Track:** Data and Visualisation
**One-liner:** Any coin's price, monthly returns and history in one page, in USD and Rupiah, with the exact CoinMarketCap request behind every number.

**Description**

Check The Market (CTM) is the companion web app to the Check The Market Telegram bot. This entry is the web version only: a separate repo and a separate submission.

Search any of the 7,775 active coins in the CoinMarketCap map (snapshot of 2 Dec 2026) and Check The Market builds one page for it:

- Live price in **USD and Indonesian Rupiah**, market cap, volume, supply, rank and 1h–90d changes.
- A **price chart** with Bitcoin halvings, SegWit, Taproot and 17 Ethereum forks drawn on it.
- A **monthly returns heatmap**: every month of every year (Bitcoin since July 2010), with average, median and up-months per calendar month. Tap a cell to see the two closes, the formula and where each close came from.
- A **timeline of verified events**, each with an official source (block explorer, client source, ethereum.org), and an **Upcoming** panel that marks every date Confirmed, Unconfirmed or Estimate. The next Bitcoin halving is an estimate from the live block height; Glamsterdam has no mainnet date, so it says so.
- A **converter** that understands how Indonesians type money: "2 BTC ke IDR", "1jt IDR ke ETH", "Rp 500.000 ke SOL".
- A one-click **Share card** (1200×675 PNG for X) with Copy link, Download, and a prefilled X draft the user posts themselves.
- **DEX data** (price, liquidity, volume, pairs with chain and pool) from the working CMC DEX token/pools endpoints, labelled by source.
- A **token safety check** from the CMC DEX security endpoint (verdict as returned, raw flags, lookalike warnings from DEX search; native coins are not scanned; no invented verdict).
- A **Market Overview** on the home page: Fear & Greed, Altcoin Season, CMC20, BTC dominance, global cap and volume in USD + IDR, and a market cap chart with **24H / 1W / 1M / 90D / 1Y** ranges, each with a receipt. ETF net flow and Volmex come from CoinMarketCap's website data-api and Open Interest is derived from BTC + ETH perpetuals; both are labelled as such.
- A **live top 10** table and ticker (one shared `listings/latest` snapshot, about every 60 s, keyless first with a credit guard).
- **Market Movers**: 7 gainers and 7 losers by 24h change, **derived** from `listings/latest` (top 200) because CMC's gainers-losers endpoint is 403 on this key.
- A **News feed** from a hand-picked X list, shown as a **snapshot** (not live, not CoinMarketCap data) with its timestamp.
- CoinMarketCap **metadata, links, tags and categories**, and a CMC Community Latest/Popular section that states plainly when the plan refuses it.
- English and Bahasa Indonesia, light (default) and night theme, mobile first.

**Show your work.** Every section has a "See the evidence" drawer: the curl line (key redacted), HTTP status, credit_count, CMC's timestamp, a SHA-256 of the body and the start of the raw response. `/evidence` lists every live request and an endpoint matrix of everything we probed on the hackathon key, refusals included. `/judge` is a no-login walkthrough plus a published check of our own numbers: Pro API vs website closes agree within 0.17%, and our Bitcoin December returns match CoinGlass within 0.1 pp for 2013–2025.

**CoinMarketCap endpoints:** `/v3/cryptocurrency/quotes/latest` (USD and IDR), `/v3/cryptocurrency/quotes/historical`, `/v2/cryptocurrency/info`, `/v1/cryptocurrency/categories`, `/v2/tools/price-conversion`, `/v1/cryptocurrency/map`, `/v1/fiat/map`, `/v1/key/info`, `/v3/cryptocurrency/listings/latest`, `/v1/global-metrics/quotes/latest`, `/v3/fear-and-greed/latest` and the 15-minute / hourly history for the 24H / 1W / 1M ranges, `/v1/content/posts/latest` and `/top` (refused on Startup, handled).

**What the API enabled:** Rupiah everywhere through `convert=IDR`, fiat-source conversions (`id=2794`), autocomplete over every coin from a 0-credit map, and 12 months of daily prices for 4 credits per coin.

**Where it got in the way** (full list with raw responses in FEEDBACK.md): history capped at 12 months, so multi-year seasonality needed a labelled archive from CMC's website data; `convert=IDR` on historical quotes also converts circulating supply and percent changes; one convert per call; OHLCV, trending, airdrops and all Community endpoints refused (403/1006), and robots.txt closes the community pages too.

**Links:** GitHub https://github.com/voxy100/check-the-market-web · Live https://www.checkthemarket.xyz (fallback https://check-the-market-web.vercel.app) · Judge https://www.checkthemarket.xyz/judge · Evidence https://www.checkthemarket.xyz/evidence · Demo video https://www.youtube.com/watch?v=nKqf1DAZHGM · X post `<post URL>`

**Team:** Voxy (@0xVoxy), Indonesia.

## #BuildwithCMC X post (Voxy posts it)

Main (275 characters with the live URL counted as 23 by X):

> Built Check The Market for the @CoinMarketCap API hackathon 🇮🇩
>
> Any coin: USD + Rupiah price, monthly returns heatmap since 2010, halvings & upgrades on the chart, and a "2 BTC ke IDR" converter.
>
> Every number shows its CMC API receipt.
>
> #BuildwithCMC
> https://www.checkthemarket.xyz

Reply/thread ideas:
1. Screenshot of the BTC heatmap: "Bitcoin's every month since July 2010. Tap a cell, see the two closes and the formula."
2. Screenshot of the evidence drawer: "Every section shows the exact CoinMarketCap request: status, credits, SHA-256."
3. "What the API made hard" → link to FEEDBACK.md.
4. Companion note: "Check The Market also has a Telegram bot (@checkthemarketbot). This web app is a separate entry, in Data and Visualisation."

NFA/DYOR line for the thread: "Data tool, not financial advice. Past returns don't predict future returns."

## Demo recording script (about 2.5 minutes)

Open with the home page so the **Check The Market** name is on screen from the first second.

1. Home (0:00–0:15): Check The Market headline and stats strip, type "pepe" in search, show autocomplete.
2. Bitcoin page (0:15–1:15): price in USD + IDR → chart on ALL/log with halving markers → heatmap, tap Nov 2013 and Dec 2026 (month to date) → timeline with mempool.space links → Upcoming 5th halving estimate.
3. Evidence (1:15–1:35): open "See the evidence" on market stats, show curl with `$CMC_API_KEY`, credit_count and hash.
4. Ethereum (1:35–1:55): The Merge / Dencun / Pectra / Fusaka on the chart, Glamsterdam "Unconfirmed".
5. Converter (1:55–2:10): "1jt IDR ke ETH" in Bahasa mode.
6. Honest gaps (2:10–2:25): Community section 403 state; `/evidence` endpoint matrix.
7. `/judge` (2:25–2:35): our own cross-check table, with the Check The Market column vs CoinGlass.

Record at 1440×900 in a fresh browser profile; do not show the Vercel env var page or any terminal with the key.
