# CoinMarketCap API feedback

Dated findings from building **Check The Market** on the hackathon key (Startup plan: 15,000 credits/month, 50 requests/minute, from `/v1/key/info`).
Each item says how it was observed: **live** means we made the request and the raw response is committed under
[`docs/evidence/`](docs/evidence/) (see [`endpoint-matrix.md`](docs/evidence/endpoint-matrix.md)); **docs** means it comes from reading the reference only.
Dates are UTC.

## What the API enabled

- **Rupiah as a first-class currency.** `convert=IDR` works on `/v3/cryptocurrency/quotes/latest`, `/v2/tools/price-conversion` and `/v1/global-metrics/quotes/latest`. `/v1/fiat/map` gives IDR the id `2794`, and `price-conversion` accepts that fiat id as the **source** (`id=2794&convert_id=1027` answers "1,000,000 IDR in ETH"). That one feature is the whole "1jt IDR ke ETH" converter. (live, 2026-12-02)
- **Search over every listed coin for almost nothing.** `/v1/cryptocurrency/map` returned 7,775 active coins in two calls, and `status.credit_count` was `0` on both. We commit it as `data/map.json`, so autocomplete costs zero credits per keystroke. (live, 2026-12-02)
- **One call per coin for 12 months of daily prices.** `/v3/cryptocurrency/quotes/historical?interval=daily` returned 364 daily points for 4 credits; three coins in one call cost 11 credits. (live, 2026-12-02)
- **Good metadata.** `/v2/cryptocurrency/info` (description, logo, links, launch date) and `/v1/cryptocurrency/categories?id=` (the categories a coin belongs to) fill the "About" and "Categories" panels for any coin. (live, 2026-12-02)
- **Consistent prices across surfaces.** The Pro API's 00:00 UTC snapshot and the website's daily close agree within 0.17% on every month-end in the overlap (BTC, ETH, SOL), which made a mixed Pro/website history defensible. See [`docs/crosscheck.md`](docs/crosscheck.md). (live, 2026-12-02)

## Where the API got in the way

1. **History is capped at 12 months on the Startup plan, so multi-year monthly returns are impossible from the Pro API alone.** (live, 2026-12-02)
   `/v3/cryptocurrency/quotes/historical`, `/v2/cryptocurrency/quotes/historical`, `/v1/cryptocurrency/listings/historical` and `/v1/global-metrics/quotes/historical` with an older start all answered HTTP 400: *"Your plan allows 12 months of historical access. Please upgrade your plan or choose a startDate that is newer than 2025-12-01…"*. A monthly-returns heatmap needs years. Our workaround: a committed archive built from CoinMarketCap's own website chart data for 10 major coins, labelled as such in the UI, with Pro API values replacing it inside the window. Any other coin gets the 11 complete months the window allows. A hackathon whose Data & Visualisation track invites historical analysis would be well served by a longer window on the hackathon key.

2. **The window rolls, so data you could read yesterday is gone tomorrow.** (live, 2026-12-02)
   The earliest allowed start moves with "now", so the first daily point drops every day. A product that shows history must snapshot it. We commit the archive and refresh it with `npm run archive:pro`.

3. **`interval=monthly` gives a misleading error.** (live, 2026-12-02)
   `quotes/historical?interval=monthly` over the same 12-month range that works with `interval=daily` answered HTTP 400 *"Your plan allows 1 months of historical access"*. The message suggests a 1-month window, which contradicts the 12-month message on the same endpoint. We compute month-ends from daily data instead.

4. **`convert=IDR` on `quotes/historical` converts the supply and percentage fields too.** (live, 2026-12-02)
   With `convert=IDR`, Bitcoin's `circulating_supply` came back as **369,432,500,485** (about 20.1 million × the USD/IDR rate) and `percent_change_1h` as **19,827.85**. `price` and `market_cap` were correct. Supply is a coin count and percentages are unitless, so neither should be converted. The same request in USD returns `circulating_supply: 20119925`. Raw response: `docs/evidence/endpoint-matrix.json`, row "Historical in IDR (supply bug)". We only use `price` from IDR responses.

5. **One `convert` currency per call.** (live, 2026-12-02)
   `convert=USD,IDR` answered HTTP 400 *"Your plan is limited to 1 convert options"*. Every USD + IDR view costs two calls. The docs mention plan limits on convert options, but the per-plan number is not obvious.

6. **OHLCV is refused on this key, in every version we tried.** (live, 2026-12-02)
   `/v2/cryptocurrency/ohlcv/historical`, `/v2/cryptocurrency/ohlcv/latest` and `/v1/cryptocurrency/ohlcv/historical` all answered HTTP 403, error 1006. Another team reported `/v2/…/ohlcv/historical` working on a Startup key on 2026-12-01, so coverage may differ per key or may have changed. We use `quotes/historical` prices as closes.

7. **Community and Content endpoints are refused, and no compliant fallback exists.** (live, 2026-12-02)
   `/v1/content/posts/latest`, `/v1/content/posts/top`, `/v1/content/posts/comments`, `/v1/content/latest` and `/v1/community/trending/token` all answered HTTP 403, error 1006. The public alternative is also closed: `coinmarketcap.com/robots.txt` disallows `/community/post/*` and `/community/coins/*`. Check The Market's "Latest / Popular" Community section is built against `posts/latest` and `posts/top` and shows an honest "not available on this plan" state. The coin page on coinmarketcap.com does not embed posts in its HTML either.

8. **Trending and airdrops are refused.** (live, 2026-12-02)
   `/v1/cryptocurrency/trending/latest`, `/trending/most-visited`, `/trending/gainers-losers` and `/v1/cryptocurrency/airdrops` answered HTTP 403, error 1006. A "trending now" badge and an "upcoming airdrop" entry would have been natural on a coin page.

9. **No events, unlocks or upgrade schedule anywhere in the API.** (docs + live)
   Halvings, network upgrades, token unlocks and listing dates are what people ask about next to a price. We found no endpoint for them on this plan, and the airdrops endpoint is refused. Our timeline is a hand-curated dataset with one official source per item (block explorer, client source, ethereum.org), plus the two dates CMC does provide (`date_added`, `date_launched`).

10. **`date_launched` for Bitcoin is 2010-07-13.** (live, 2026-12-02)
    `/v2/cryptocurrency/info?id=1` gives `date_launched: 2010-07-13`, the same as `date_added`. The genesis block is dated 2009-01-03. For older coins, `date_launched` seems to mean "first tracked by CMC". We label it "Launch date (per CMC)".

11. **`/v3/cryptocurrency/quotes/latest` returns arrays where v2 returns objects.** (live, 2026-12-02)
    `data` is an array of coins and each coin's `quote` is an array of `{id, symbol, price, …}`. We confirmed what the CallProof team reported. The parser in `src/lib/coin.ts` handles both shapes.

12. **`/v1/key/info` has no plan name.** (live, 2026-12-02)
    It shows limits and usage but not "Startup", so a health check cannot tell which endpoints to expect. We had to probe every endpoint ourselves (`npm run evidence`).

13. **Daily `quotes/historical` points are 00:00 UTC snapshots, not closes.** (live, 2026-12-02)
    There is no `close` field. We use the 00:00 snapshot of day D+1 as the close of day D, which matched the website's daily close within 0.05% for BTC month-ends. The docs could state what the daily point represents.

## Probe it yourself

```bash
export CMC_API_KEY=...        # never commit it
npm run evidence              # ~27 credits; rewrites docs/evidence/endpoint-matrix.{json,md} and fixtures/live/
```


14. **Home market overview uses three endpoints that work on Startup, at 1 credit each.** (live, 2026-12-03)
    `/v3/fear-and-greed/latest`, `/v1/global-metrics/quotes/latest` and `/v3/cryptocurrency/listings/latest` all answered HTTP 200. Two converts in one listings call (`convert=USD,IDR`) answered HTTP 400: *"Your plan is limited to 1 convert options"* — the same limit as quotes. The home page therefore makes five requests (F&G, global USD, global IDR, listings USD, listings IDR), cached for 10 minutes. Fear & Greed is shown with CMC's own `value_classification` (e.g. "Extreme fear"); we do not invent a reading when the call is empty.


15. **DEX security detail works on Startup at 1 credit, but only with `platformName` + lowercase `address`.** (live, 2026-12-03)
    `GET /v1/dex/security/detail?platformName=ethereum&address=0x6982508145454ce325ddbe47a25d4ec3d2311933` (PEPE) answered HTTP 200, `credit_count` 1, `securityLevel: "safe"`, with `evmDisplay` flags, taxes and a `securityItems` list. The same path with `network_slug` + `contract_address` answered HTTP 400. A checksummed address is documented to return an empty record rather than an error — we lowercase the address from `/v2/cryptocurrency/info`. When `data` is empty or has no `securityLevel`, the UI shows no verdict. Native coins (BTC; ETH with the `0xeee…` sentinel) are not sent to this endpoint.


16. **DEX token and token/pools work on Startup at 1 credit each with `platform` + lowercase `address`.** (live, 2026-12-03)
    `GET /v1/dex/token?platform=ethereum&address=0x6982…` and `GET /v1/dex/token/pools?platform=ethereum&address=0x6982…&limit=8` answered HTTP 200. The v4 `spot-pairs/latest` path asked for a dex id/slug or a network id/slug and was not used. Alternate parameter names (`network_slug` + `contract_address`) on `/v1/dex/token` answered HTTP 500 ("The system is busy") in our probe; we stick to the working `platform` + `address` pair. 24h price change arrives as a fraction (`-0.0277` = −2.77%).


17. **Share cards reuse the same quote and history calls already cached on the coin page.** (2026-12-03)
    `/api/card/[id]` is a 1200×675 PNG from `next/og`. It calls `/v3/cryptocurrency/quotes/latest` (USD + IDR), `/v2/cryptocurrency/info` and `/v3/cryptocurrency/quotes/historical` only when those keys are not already in the in-memory cache (the same 7 credits as a cold coin-page history+quotes+info; 0 when the user just opened the coin). Best/worst month uses complete months only, never the current partial month.


18. **Share-card chart is rasterized to the box’s pixel size so the line cannot overflow the rounded frame.** (2026-12-03)
    The first card used a 480×140 Satori SVG in a ~380×190 box, so the price line ran past the right edge and a large gap sat above the best/worst tiles. The chart now fills the right column (564×405) from the header down to just above those tiles. The SVG is drawn with a clip-path, plot-area margins, start/end dots, high/low labels and a green/red area fill by the plotted range, then rasterized with `sharp` (density 144, resized to the box) and embedded as a PNG. `npm run share-cards` writes PNGs and checks that no line-coloured pixels sit outside the rounded box.
