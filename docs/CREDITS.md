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

## Design

1. **Keyless first.** Everything CoinMarketCap serves keyless (listings, global metrics latest, Fear & Greed, Altcoin Season, CMC20) is requested from `https://pro-api.coinmarketcap.com/public-api/...` first: 0 credits. If it answers 429/403 we stop trying keyless for 5 minutes.
2. **Keyed fallback, cached long.** When keyless fails, the same request goes out with the key and is cached: live top-10 for 10 minutes, everything else for 1 hour or more. Once keyless works again the cached value is replaced on its normal short ttl.
3. **Credit guard.** Background refreshes that would use the key are refused when fewer than **3,000** credits are left this month (value taken from `/v1/key/info`). The page keeps its last values or shows a labelled placeholder.
4. **Key-only data** (no keyless route exists): market cap chart history (1 call per 12 h, 4 credits) and BTC + ETH derivatives pairs (2 calls per 2 h, 2 credits).

## Live top-10 polling

- Server: one upstream call per cache window (45 s in memory per server instance, plus CDN `s-maxage=30`). Visitors share it.
- Browser: polls `/api/live/top10` every **60 s**, only while the tab is visible (also once when the tab becomes visible again if the data is older than 60 s). Errors keep the last values on screen.
- 60 s is CoinMarketCap's own refresh cadence for listings, so polling faster would only repeat the same numbers.

### Credit math (key used only as fallback)

- Live top-10 on the key at a 10-minute cache: 6 calls/hour = 144/day = about **4,320/month** worst case (keyless blocked all month and constant traffic). At the original idea of 60 s on the key: 1,440/day = 43,200/month, nearly 3x the whole plan, which is why it is not done.
- Everything else on the key as fallback (worst case, constant traffic): global USD + IDR 48/day, Fear & Greed 24/day, movers (top-200 USD + IDR) 48/day, Altcoin Season 28/day, CMC20 28/day = about 176/day.
- Key-only: market cap history 2 x 4 = 8/day, open interest 12 x 2 = 24/day = 32/day.
- Worst case total about 352/day = about **10,500/month**, below the 12,700 left at the time of writing, and the 3,000 reserve guard stops the fallbacks before the plan runs out.
- Normal case (keyless works): only the key-only data, about **32/day = about 1,000/month**.
