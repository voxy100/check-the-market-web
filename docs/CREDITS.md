# CoinMarketCap credits and polling budget

Plan (from `GET /v1/key/info`, checked 3 Dec 2026): **15,000 credits per month**, **50 requests per minute**, resets 1 Jan 2027 00:00 UTC.
`/v1/key/info` itself costs 0 credits. Credit use seen on the endpoints this site calls:

| Call | Credits |
| --- | --- |
| listings/latest (any limit up to 200) | 1 |
| global-metrics latest, Fear & Greed, Altcoin Season, CMC20 (latest and historical) | 1 each |
| global-metrics historical, 365 daily points | 4 (1 per 100 data points) |
| derivatives market-pairs (one coin, limit 1000) | 1 |
| website data-api (ETF net flow, Volmex) | 0 (not the Pro API) |
| keyless public API (`/public-api/...`) | 0, but limited per IP: measured ~12 requests, then 429 / error 1022, recovering within a minute. We cap ourselves at 9 per minute |

## Design (since 5 Dec 2026: works with zero key credits)

1. **Keyless first, for every endpoint.** Every request goes to `https://pro-api.coinmarketcap.com/public-api/...` first: 0 credits. Verified on 5 Dec 2026 that the keyless API also serves `quotes/latest` (USD and IDR, one convert per call), `quotes/historical` (daily, 15m, 1h, 4h), `/v2/cryptocurrency/info`, categories, `price-conversion`, `global-metrics/quotes/historical` and the DEX endpoints. Only Content (community posts) and derivatives market-pairs answer `1005 "An API Key is required"`; those endpoints are not asked keyless again for 6 hours.
2. **Shared cache across server instances.** Successful keyless answers are stored in Next's data cache (`unstable_cache`, revalidate = the call's ttl), so every serverless instance and both the page and the share-card function share one copy. A stale copy keeps being served while it refreshes in the background; failures are never cached there. On top of that, each instance keeps the last good value for 24 h and serves it (marked stale) if a refresh fails.
3. **Fewer requests.** Coin-page quotes for any top-200 coin are read from the shared top-200 listings snapshot (the same request as Market Movers, Heatmap and the live top 10), so they cost no extra request. Coins outside the top 200 use `quotes/latest`. The live top 10 is the first 10 rows of the same snapshot.
4. **Anonymous pool.** About 10 to 12 keyless requests per minute per IP (measured again 5 Dec 2026). We cap ourselves at 9 per minute per instance (a call waits up to 4 s for a slot) and back off 60 s after a `429 / 1022`.
5. **Credit guard on every keyed call.** The key is used only when keyless did not answer, and only after the free `/v1/key/info` check (cached 3 minutes) says more than **3,000** credits are left this month. If the check fails or credits are at or below the reserve, no key call is made: the page shows the last good value or a short "unavailable" note. Every request that is made, keyless or keyed, plus the guard's own `/v1/key/info` check, is recorded on the Evidence page.
6. **Key-only data:** BTC + ETH derivatives pairs (open interest), 2 calls per 2 h, and Community posts (403 on this plan anyway). With the plan out of credits these show their "unavailable" state.

## What burned 4,778 credits on 5 Dec 2026 (and why it cannot happen again)

- The coin page and the share card used the key directly (no keyless attempt): per coin and per server instance about 8 credits (quotes USD 1 + IDR 1, info 1, categories 1, 12-month daily history 4), 12 for tokens (4 DEX calls), with quotes re-bought every 5 minutes while a coin was viewed. The share card runs in its own function, so it paid the same again. Visitors and crawlers following the 200 coin links on Heatmap / Market Movers multiplied this.
- The caches were per instance memory only. Serverless instances start cold often (several cold starts in 30 quiet minutes on 5 Dec), and every cold start bought everything again.
- Keyless-first calls fell back to the key whenever the local 9/min cap was full or after one 429 (then for 5 minutes, for every call on that instance). A cold home page makes about 14 requests, so part of every cold home render went to the key.
- The reserve guard only covered keyless fallbacks and only knew the credit balance after someone opened a page that called `/v1/key/info`; key-only calls (coin pages, cards, short chart ranges) were never guarded.
- Local preview renders with the key (share-card backgrounds, heatmap and brief screenshots) started with empty caches each time and added to the day's total.
- `/api/` was open to crawlers and the share-card PNG was not CDN-cached. Now robots.txt disallows `/api/` and the card is cached per URL (`s-maxage=900`, 60 s when it has no live price).

## Live top-10 polling

- Server: the top-200 USD listings snapshot, refreshed every 120 s through the shared data cache (plus CDN `s-maxage=30`). Visitors share it.
- Browser: polls `/api/live/top10` every **60 s**, only while the tab is visible (also once when the tab becomes visible again if the data is older than 60 s). Errors keep the last values on screen.
- 60 s is CoinMarketCap's own refresh cadence for listings, so polling faster would only repeat the same numbers.

### Credit math (key used only as fallback)

- Live top-10 on the key at a 10-minute cache: 6 calls/hour = 144/day = about **4,320/month** worst case (keyless blocked all month and constant traffic). At the original idea of 60 s on the key: 1,440/day = 43,200/month, nearly 3x the whole plan, which is why it is not done.
- Everything else on the key as fallback (worst case, constant traffic): global USD + IDR 48/day, Fear & Greed 24/day, movers (top-200 USD + IDR) 48/day, Altcoin Season 28/day, CMC20 28/day = about 176/day.
- Key-only: market cap history 2 x 4 = 8/day, open interest 12 x 2 = 24/day = 32/day.
- Worst case total about 352/day = about **10,500/month**, below the 12,700 left at the time of writing, and the 3,000 reserve guard stops the fallbacks before the plan runs out.
- Normal case (keyless works): only the key-only data, about **32/day = about 1,000/month**.

## Short chart ranges: 24H, 1W, 1M (market cap chart and coin price charts)

Since 5 Dec 2026 these go keyless first (0 credits); the table shows the cost only if the guarded key fallback is used. Verified with real calls on 3 Dec 2026 ( the historical window of this plan is 12 months, so every short range is inside it):

| Range | Interval | Points returned | Credits per refresh | Server cache |
| --- | --- | --- | --- | --- |
| 24H | 15m | 95 to 96 | 1 | 15 min |
| 1W | 1h | 167 to 168 | 2 | 1 h |
| 1M (30 days) | 4h | 179 to 180 | 2 | 4 h |
| 90D / 1Y (market cap chart only) | daily | 365 | 4 (existing call) | 12 h |

Rule on this plan: 1 credit per 100 data points. 5-minute points for 24H would be 288 points = 3 credits, so 15m is used (a new point only exists every 15 minutes anyway). Same endpoints for both charts: `/v1/global-metrics/quotes/historical` (market cap) and `/v3/cryptocurrency/quotes/historical` (coin price, USD).

How spending is bounded:
1. Tabs load on click (`/api/range/mcap?r=` and `/api/range/price?id=&r=`), except the market cap 1M view that replaces the old daily 30d slice on the home page (2 credits per 4 h).
2. One shared server cache per range and per coin, equal to the point interval; the CDN also caches 15 min. Visitors never trigger a call by themselves.
3. Daily budget for these calls: 250 credits per UTC day per server instance (`INTRADAY_DAILY_CREDITS`). When it is used up, the last good copy is served labelled stale, or the tab shows "paused until 00:00 UTC". No fake data.
4. The monthly reserve guard also applies: nothing is spent when fewer than 3,000 credits are left.
5. Only coin ids from the CMC map are accepted by the route.

Worst case (constant traffic, every cache expiring on time, one coin): market cap 24H 96 x 1 + 1W 24 x 2 + 1M 6 x 2 = 156/day; each extra coin someone opens adds up to 96 + 48 + 12 = 156/day while it is being viewed. The 250/day budget caps the total at about 7,500/month; in practice only coins and ranges people actually open are fetched.

## Today's Crypto Heatmap (`/heatmap`)

**Extra credits: none.** The page calls `getMoversListings("USD")` and `getMoversListings("IDR")`, the exact same two requests as Market Movers on the home page (`/v3/cryptocurrency/listings/latest`, `limit=200`, one `convert` per request), through the same `cmcGet` path: same URL, so same in-memory cache entry (10 minutes `TTL.global`, 1 hour fallback TTL when keyless is blocked) and the same in-flight de-duplication. Keyless first (0 credits); only the keyed fallback costs 1 credit per request, and it is cached for the same window as the home page.

- Opening `/heatmap`, then `/`, inside one cache window is **one** upstream pair, not two.
- The 50 / 100 / 200 switch, the 1h / 24h / 7d switch and the stablecoin toggle run in the browser on the data already in the page. They never call CoinMarketCap.
- The worst-case budget above (movers, top-200 USD + IDR, 48 credits/day) is unchanged by this page.
- Fields used: `market_cap` (tile size), `percent_change_1h`, `percent_change_24h`, `percent_change_7d` (colour), `price` in USD and IDR (tooltip), `tags` (stablecoin detection, shared with Movers).
- Derived on the page and labelled as derived: the market-cap-weighted average change and the up/down counts of the coins shown. They are not a CoinMarketCap index.
