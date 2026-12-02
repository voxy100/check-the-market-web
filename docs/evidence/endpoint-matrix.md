# Endpoint matrix (live probe)

Captured 2026-12-02T18:30:39.533Z by `npm run evidence` with the hackathon key. Key redacted (sent as a header only).

| Purpose | Request | HTTP | error_code | credits | Message |
|---|---|---:|---|---:|---|
| Latest quote USD | `GET /v3/cryptocurrency/quotes/latest?id=1&convert=USD` | 200 | 0 | 1 |  |
| Latest quote IDR | `GET /v3/cryptocurrency/quotes/latest?id=1&convert=IDR` | 200 | 0 | 1 |  |
| Metadata | `GET /v2/cryptocurrency/info?id=1` | 200 | 0 | 1 |  |
| Categories of a coin | `GET /v1/cryptocurrency/categories?id=1` | 200 | 0 | 1 |  |
| 12-month daily history | `GET /v3/cryptocurrency/quotes/historical?id=1&time_start=2025-12-04T00%3A00%3A00.000Z&time_end=2026-12-02T00%3A00%3A00.000Z&interval=daily&convert=USD` | 200 | 0 | 4 |  |
| Community posts latest | `GET /v1/content/posts/latest?id=1` | 403 | 1006 | 0 | Your API Key subscription plan doesn't support this endpoint. |
| Community posts top | `GET /v1/content/posts/top?id=1` | 403 | 1006 | 0 | Your API Key subscription plan doesn't support this endpoint. |
| Latest quote USD | `GET /v3/cryptocurrency/quotes/latest?id=1027&convert=USD` | 200 | 0 | 1 |  |
| Latest quote IDR | `GET /v3/cryptocurrency/quotes/latest?id=1027&convert=IDR` | 200 | 0 | 1 |  |
| Metadata | `GET /v2/cryptocurrency/info?id=1027` | 200 | 0 | 1 |  |
| Categories of a coin | `GET /v1/cryptocurrency/categories?id=1027` | 200 | 0 | 1 |  |
| 12-month daily history | `GET /v3/cryptocurrency/quotes/historical?id=1027&time_start=2025-12-04T00%3A00%3A00.000Z&time_end=2026-12-02T00%3A00%3A00.000Z&interval=daily&convert=USD` | 200 | 0 | 4 |  |
| Community posts latest | `GET /v1/content/posts/latest?id=1027` | 403 | 1006 | 0 | Your API Key subscription plan doesn't support this endpoint. |
| Community posts top | `GET /v1/content/posts/top?id=1027` | 403 | 1006 | 0 | Your API Key subscription plan doesn't support this endpoint. |
| Converter 2 BTC to IDR | `GET /v2/tools/price-conversion?amount=2&id=1&convert=IDR` | 200 | 0 | 1 |  |
| Converter 1 BTC to IDR | `GET /v2/tools/price-conversion?amount=1&id=1&convert=IDR` | 200 | 0 | 1 |  |
| Converter 1 ETH to IDR | `GET /v2/tools/price-conversion?amount=1&id=1027&convert=IDR` | 200 | 0 | 1 |  |
| Converter 1jt IDR to ETH | `GET /v2/tools/price-conversion?amount=1000000&id=2794&convert_id=1027` | 200 | 0 | 1 |  |
| Converter 10 SOL to BTC | `GET /v2/tools/price-conversion?amount=10&id=5426&convert_id=1` | 200 | 0 | 1 |  |
| Converter 500 USD to IDR | `GET /v2/tools/price-conversion?amount=500&id=2781&convert=IDR` | 200 | 0 | 1 |  |
| Key plan and credits | `GET /v1/key/info?` | 200 | 0 | 0 |  |
| Fear and Greed latest | `GET /v3/fear-and-greed/latest?` | 200 | 0 | 1 |  |
| Global metrics in IDR | `GET /v1/global-metrics/quotes/latest?convert=IDR` | 200 | 0 | 1 |  |
| Listings latest | `GET /v3/cryptocurrency/listings/latest?limit=5&convert=USD` | 200 | 0 | 1 |  |
| Fiat map (IDR id) | `GET /v1/fiat/map?limit=200` | 200 | 0 | 1 |  |
| Map by symbol | `GET /v1/cryptocurrency/map?symbol=PEPE` | 200 | 0 | 0 |  |
| History older than 12 months | `GET /v3/cryptocurrency/quotes/historical?id=1&time_start=2013-04-28T00%3A00%3A00Z&time_end=2013-05-10T00%3A00%3A00Z&interval=daily` | 400 | 400 | 0 | Your plan allows 12 months of historical access. Please upgrade your plan or choose a startDate that is newer than 2025-12-01T18:23:16.53090 |
| Monthly interval | `GET /v3/cryptocurrency/quotes/historical?id=1&time_start=2025-12-04T00%3A00%3A00.000Z&time_end=2026-12-02T00%3A00%3A00.000Z&interval=monthly` | 400 | 400 | 0 | Your plan allows 1 months of historical access. Please upgrade your plan or choose a startDate that is newer than 2026-11-01T18:23:17.850688 |
| Historical in IDR (supply bug) | `GET /v3/cryptocurrency/quotes/historical?id=1&time_start=2026-11-29T00%3A00%3A00.000Z&time_end=2026-12-02T00%3A00%3A00.000Z&interval=daily&convert=IDR` | 200 | 0 | 1 |  |
| Two converts in one call | `GET /v2/cryptocurrency/quotes/latest?id=1&convert=USD%2CIDR` | 400 | 400 | 0 | Your plan is limited to 1 convert options |
| OHLCV historical v2 | `GET /v2/cryptocurrency/ohlcv/historical?id=1&time_period=daily&time_start=2026-11-25&time_end=2026-12-02` | 403 | 1006 | 0 | Your API Key subscription plan doesn't support this endpoint. |
| OHLCV latest v2 | `GET /v2/cryptocurrency/ohlcv/latest?id=1` | 403 | 1006 | 0 | Your API Key subscription plan doesn't support this endpoint. |
| Listings historical (old date) | `GET /v1/cryptocurrency/listings/historical?date=2013-12-31&limit=10` | 400 | 400 | 0 | Invalid value for "date": "Your plan allows 12 months of historical access. Please upgrade your plan or choose a startDate that is newer tha |
| Trending latest | `GET /v1/cryptocurrency/trending/latest?limit=10` | 403 | 1006 | 0 | Your API Key subscription plan doesn't support this endpoint. |
| Trending most visited | `GET /v1/cryptocurrency/trending/most-visited?limit=10` | 403 | 1006 | 0 | Your API Key subscription plan doesn't support this endpoint. |
| Trending gainers/losers | `GET /v1/cryptocurrency/trending/gainers-losers?limit=10` | 403 | 1006 | 0 | Your API Key subscription plan doesn't support this endpoint. |
| Airdrops | `GET /v1/cryptocurrency/airdrops?limit=5` | 403 | 1006 | 0 | Your API Key subscription plan doesn't support this endpoint. |
| Content latest (news) | `GET /v1/content/latest?id=1` | 403 | 1006 | 0 | Your API Key subscription plan doesn't support this endpoint. |
| Community trending token | `GET /v1/community/trending/token?limit=5` | 403 | 1006 | 0 | Your API Key subscription plan doesn't support this endpoint. |
| OHLCV historical v1 | `GET /v1/cryptocurrency/ohlcv/historical?id=1&time_start=2026-11-25&time_end=2026-12-02` | 403 | 1006 | 0 | Your API Key subscription plan doesn't support this endpoint. |
| History older than 12 months (v2) | `GET /v2/cryptocurrency/quotes/historical?id=1&time_start=2013-04-28T00%3A00%3A00Z&time_end=2013-05-10T00%3A00%3A00Z&interval=daily` | 400 | 400 | 0 | Your plan allows 12 months of historical access. Please upgrade your plan or choose a startDate that is newer than 2025-12-01T18:30:35.65112 |
| Global metrics history (old) | `GET /v1/global-metrics/quotes/historical?time_start=2014-01-01T00%3A00%3A00Z&time_end=2014-01-05T00%3A00%3A00Z&interval=daily` | 400 | 400 | 0 | Your plan allows 12 months of historical access. Please upgrade your plan or choose a startDate that is newer than 2025-12-01T18:30:36.972Z. |
| Community post comments | `GET /v1/content/posts/comments?post_id=1` | 403 | 1006 | 0 | Your API Key subscription plan doesn't support this endpoint. |
