<p><img src="public/logo.png" width="112" alt="Check The Market"></p>

# Check The Market

**Any coin's price, monthly returns and history. In Rupiah too.**

Search any of the 7,775 active coins in the committed CoinMarketCap map (snapshot of 2 Dec 2026) and get one page with everything about it: the live price in USD
and Indonesian Rupiah, market stats, a price chart with halvings and network upgrades marked on it, a monthly
returns heatmap, a timeline of verified events, an "upcoming" panel that says whether each date is confirmed, a
converter ("2 BTC to IDR", "1jt IDR ke ETH"), CoinMarketCap's metadata and categories, and CMC Community mentions where
the plan allows. The home page opens with a live **market overview** (global cap and volume in USD and Rupiah, BTC/ETH dominance, Fear & Greed, and the top coins). Every live CoinMarketCap API request is listed on **/evidence** (curl with the key redacted, HTTP status, credits, timestamp, SHA-256 and a response preview).

**Check The Market** (short: **CTM**) is the companion web app to the Check The Market Telegram bot ([@checkthemarketbot](https://t.me/checkthemarketbot), repo [voxy100/check-the-market](https://github.com/voxy100/check-the-market)). This repository is the web version only: a separate codebase and a separate hackathon entry, in the Data and Visualisation track. English and Bahasa Indonesia UI, light and dark, mobile first.

Entry for **Build with CMC: API Hackathon, Round 2**, track **Data and Visualisation**.

> Not financial advice. Do your own research. Past returns do not predict future returns.

| | |
|---|---|
| Live app | https://www.checkthemarket.xyz (fallback: [https://check-the-market-web.vercel.app](https://check-the-market-web.vercel.app)) |
| Demo video | [YouTube, about 3 minutes](https://www.youtube.com/watch?v=nKqf1DAZHGM) |
| Judge walkthrough | `/judge`: no login, 11 steps, plus a published check of our own numbers |
| Evidence | `/evidence`: every live CMC request this server made, and the endpoint matrix |
| API feedback | [FEEDBACK.md](FEEDBACK.md) |
| Telegram companion | [@checkthemarketbot](https://t.me/checkthemarketbot) ([voxy100/check-the-market](https://github.com/voxy100/check-the-market)) — separate repo and entry |

![Bitcoin page](docs/screenshots/02-btc-desktop.png)

![PEPE token safety check](docs/screenshots/09-token-safety-pepe.png)

![PEPE DEX data](docs/screenshots/10-dex-pepe.png)

![Bitcoin share card](docs/screenshots/11-share-card-btc.png)

## Why

Indonesian retail investors ask the same three things about a coin: *how much is it in Rupiah, how does it usually do
in this month, and what happened to it before?* Seasonality tables exist for Bitcoin on a few sites, in USD, with no
sources. Halving dates live on one site, upgrade history on another, the Rupiah price on an exchange. Check The Market puts them on
one page for **any** listed coin and shows where every number comes from.

## What it does

1. **Market Overview** on the home page: Fear & Greed, Altcoin Season, CMC20, BTC dominance, total market cap and 24h volume in USD and IDR, and a market cap chart with **24H / 1W / 1M / 90D / 1Y** ranges (24H, 1W, 1M use CMC 15-minute, hourly and 4-hour history, cached and credit-budgeted; see `docs/CREDITS.md`). Two cards are labelled as not-Pro-API on purpose: ETF net flow and Volmex come from CoinMarketCap's own website data-api, and Open Interest is **derived** by summing BTC and ETH perpetual open interest (not CMC's all-coins total).
   - **Live top 10** table and a ticker under the header: one shared snapshot of `listings/latest`, refreshed about once a minute while the tab is visible (keyless first, key fallback, credit guard).
   - **Today's Crypto Heatmap** (`/heatmap`): treemap of the top 50 / 100 / 200 coins, tile size = market cap, colour = 1h / 24h / 7d change, from the same cached `listings/latest` call as Market Movers (layout: `src/lib/treemap.ts`, squarified).
   - **Market Movers**: top 7 gainers and losers by 24h change, **derived by us** from `listings/latest` (top 200); CMC's own gainers-losers endpoint answers 403 on this key (details below).
   - **News feed** (`/news` and a block on the home page): posts from a hand-picked X list, saved as a **snapshot**. Not live and **not CoinMarketCap data**; the snapshot time is shown (details below).
   - **Crypto Terminal design**: dashboard grid with glass panels, monospace numbers and a live status bar. **Night (dark terminal, default) / day theme** toggle and English / Bahasa Indonesia, both remembered in the browser.
2. **Search any coin** by name, symbol, `$TICKER` or CMC ID, with autocomplete over the full CMC map (zero credits per keystroke).
3. **Live price in USD and IDR**, market cap, volume, FDV, dominance, supply, rank, 1h to 90d change. IDR comes from `convert=IDR`, not from multiplying USD.
4. **Token safety check** for tokens with a contract address from `/v2/cryptocurrency/info`: CMC DEX security verdict (as returned), raw flags, taxes, and lookalike warnings from DEX search. Native coins (BTC, ETH, …) say "Native coin, no contract to scan." No invented verdict when the API returns nothing. NFA / DYOR on the section.
5. **DEX data** for contract tokens: price, liquidity, 24h volume and pairs (chain, pool, DEX name) from `/v1/dex/token` and `/v1/dex/token/pools`, labelled as CoinMarketCap DEX API. Native coins are not queried. Empty responses stay empty.
6. **Share card**: one click generates a 1200×675 PNG (X landscape) with the coin logo, USD + IDR price, 24h/7d change, a large price chart of the plotted range (green if up, red if down, with area fill and start/end labels), best and worst complete month, the CTM logo and checkthemarket.xyz. Copy link, Download, and a prefilled X draft — you press Post; the app never posts.
7. **Price chart** (1Y, 3Y, 5Y, All; linear or log) with verified events drawn on it and the Pro API window shaded.
8. **Monthly returns heatmap**: every month of every year, plus average, median and "up months" per calendar month. Tap a cell to see the two closes, the formula and the source of each close. Bitcoin goes back to **July 2010**; ten major coins have full history; any other coin gets the 11 complete months the API window allows.
9. **History and network upgrades**: Bitcoin halvings, SegWit and Taproot (each linked to the block on mempool.space and the Bitcoin Core rule), 17 Ethereum forks and milestones from ethereum.org, and CMC's own `date_added` and `date_launched` for every coin. Coins with no curated events say so.
10. **Upcoming**: the next Bitcoin and Litecoin halvings as **estimates** from the live block height, and Ethereum's next upgrade (Glamsterdam) marked **Unconfirmed** because no mainnet date exists. No invented dates.
11. **Converter**: coin to fiat, fiat to coin, coin to coin. Rupiah shorthand (`1jt`, `500rb`, `Rp 1.000.000`) works.
12. **About, links, tags and categories** from `/v2/cryptocurrency/info` and `/v1/cryptocurrency/categories`.
13. **CMC Community "Latest" and "Popular"** from `/v1/content/posts/latest` and `/top`. On the Startup plan both answer 403 / 1006, and `robots.txt` disallows the community pages, so the section states that and links to CoinMarketCap rather than showing anything made up. The code lights up on a plan that includes the endpoints.

## CoinMarketCap endpoints used

All requests go server-side with the key in the `X-CMC_PRO_API_KEY` header. Results are cached in memory per URL.

| Endpoint | Used for | Credits | Cache |
|---|---|---:|---|
| `GET /v3/cryptocurrency/quotes/latest?convert=USD` and `?convert=IDR` | Price, market stats, % changes, tags | 1 + 1 | 5 min |
| `GET /v3/cryptocurrency/quotes/historical?interval=daily` | 12-month daily history (chart, monthly returns) | 4 per coin | 6 h |
| `GET /v2/cryptocurrency/info` | Description, logo, links, launch date, date added | 1 | 24 h |
| `GET /v1/cryptocurrency/categories?id=` | Categories a coin belongs to | 1 | 24 h |
| `GET /v2/tools/price-conversion` | Converter (coin/fiat in any direction) | 1 | 5 min |
| `GET /v1/cryptocurrency/map` | Search index (`data/map.json`, `npm run map`) | 0 reported | build time |
| `GET /v1/content/posts/latest`, `/v1/content/posts/top` | Community Latest / Popular | 0 (403 on Startup) | 1 h |
| `GET /v1/key/info` | Credits used, shown on the home page and `/evidence` | 0 | 2 min |
| `GET /v3/fear-and-greed/latest` | Home market overview: Fear & Greed | 1 | 10 min |
| `GET /v1/global-metrics/quotes/latest?convert=USD` and `?convert=IDR` | Home: total cap, volume, dominance | 1 + 1 | 10 min |
| `GET /v3/cryptocurrency/listings/latest?limit=10` | Live top 10 table, ticker and mini cards (keyless first) | 0 keyless, 1 on key fallback | 45 s - 10 min |
| `GET /v3/cryptocurrency/listings/latest?limit=200` (USD and IDR) | Market Movers (derived ranking) and Today's Crypto Heatmap (`/heatmap`, same cached call, no extra credits) | 1 + 1 | 10 min |
| `GET /v1/fiat/map` | IDR fiat id (2794) for fiat-source conversions | 1 | build time |
| `GET /v1/dex/security/detail` | Token safety verdict and flags (contract tokens) | 1 | 1 h |
| `GET /v1/dex/search` | Lookalike tokens for the same symbol | 1 | 10 min |
| `GET /v1/dex/token` | DEX price, liquidity, 24h volume | 1 | 5 min |
| `GET /v1/dex/token/pools` | DEX pairs, pool, chain, liquidity, volume | 1 | 5 min |

An uncached home page costs about **5 credits** on the key if keyless requests are refused (Fear & Greed, two global-metric calls, two listings calls), plus Market Movers and the key-only overview data; `docs/CREDITS.md` has the full budget. An uncached coin page costs about **8 credits** (native coins) or **12 credits** (tokens: + security, DEX search, DEX token and pools); a cached load of either costs 0. Probed and refused on this plan (raw responses in
[`docs/evidence/endpoint-matrix.md`](docs/evidence/endpoint-matrix.md)): OHLCV v1/v2, trending (3 endpoints), airdrops,
all Content/Community endpoints, and any history older than 12 months.

### Real request and response (trimmed)

```bash
curl -H "X-CMC_PRO_API_KEY: $CMC_API_KEY" \
  "https://pro-api.coinmarketcap.com/v2/tools/price-conversion?amount=2&id=1&convert=IDR"
```
```json
{"data": {"id": 1, "symbol": "BTC", "name": "Bitcoin", "amount": 2,
  "quote": {"IDR": {"price": 2186927290.1912217, "last_updated": "2026-12-02T18:06:02.000Z"}}},
 "status": {"error_code": 0, "credit_count": 1}}
```
```bash
curl -H "X-CMC_PRO_API_KEY: $CMC_API_KEY" \
  "https://pro-api.coinmarketcap.com/v3/cryptocurrency/quotes/historical?id=1&time_start=2025-12-03T00:00:00Z&time_end=2026-12-02T00:00:00Z&interval=daily&convert=USD"
```
```json
{"data": {"1": {"id": 1, "symbol": "BTC", "quotes": [
  {"timestamp": "2026-12-01T00:00:00.000Z", "quote": {"USD": {"price": 59542.00648380415, "circulating_supply": 20119925, ...}}}, ...]}},
 "status": {"error_code": 0, "credit_count": 4}}
```

Full captured responses: [`fixtures/live/`](fixtures/live/) (replayed in keyless mode) and [`docs/evidence/`](docs/evidence/).

## How the numbers are made

**Monthly return** = last daily close of the month ÷ last daily close of the previous month − 1 (UTC, USD).
A month counts only if the previous month's close is on its last calendar day; the running month is shown as
month-to-date and is left out of averages. Code: [`src/lib/returns.ts`](src/lib/returns.ts). Full write-up: `/methodology`.

**Daily closes** come from two places, and each heatmap cell shows which:

| Tag | Source | Coverage |
|---|---|---|
| Pro API (solid) | `/v3/cryptocurrency/quotes/historical`, 00:00 UTC snapshot of day D+1 = close of day D | Last 12 months, any coin, live |
| CMC website archive (dashed) | CoinMarketCap's public website chart endpoint (`api.coinmarketcap.com/data-api/v3/cryptocurrency/historical`), fetched once by [`scripts/fetch-archive.mjs`](scripts/fetch-archive.mjs) and committed in [`data/archive/`](data/archive/) | Before the window, 10 coins |

The Startup plan refuses history older than 12 months (HTTP 400), so without the archive Bitcoin's heatmap would have
11 months. The archive is CoinMarketCap data but **not** the Pro API, and the UI says so on every cell. On a plan with
longer history, `scripts/refresh-pro-window.mjs` can rebuild everything from the Pro API.

**We check our own numbers** (shown on `/judge`):
- Pro API vs website close on every overlapping month-end for BTC, ETH and SOL: largest difference **0.17%** ([`docs/crosscheck.md`](docs/crosscheck.md)).
- Our Bitcoin December returns 2013–2025 vs CoinGlass month-end closes: all within 0.1 percentage points. This also runs as a unit test.

**Events** are curated in [`data/events/`](data/events/). An event goes in only with an official source: block
timestamps from mempool.space, rules from Bitcoin Core / Litecoin Core source, Ethereum forks from ethereum.org.
Future halving dates are computed from the live block height and labelled as estimates. Upgrades with no mainnet date are
marked Unconfirmed. Tests fail if any upcoming item that is not confirmed carries a date.

## Architecture

```
src/
  app/                    Next.js 15 App Router (server components; force-dynamic pages)
    page.tsx              home: search, live stats strip, deep-history tiles, converter
    coin/[id]/page.tsx    the token page (id, slug or symbol)
    convert/ judge/ evidence/ methodology/
    api/search            autocomplete over data/map.json (0 credits)
    api/convert           "2 BTC to IDR" parser + /v2/tools/price-conversion
    api/health            /v1/key/info summary
  lib/
    cmc.ts                Pro API client: receipts, TTL cache, key redaction, fixture replay without a key
    coin.ts               endpoint wrappers (quotes, info, categories, history, conversion, community, timeline)
    returns.ts            monthly returns (pure, unit-tested)
    convert.ts resolve.ts converter parsing (Rupiah shorthand) and asset resolution
    search.ts             ranking over the CMC map
  components/             PriceChart (SVG, no chart library), ReturnsHeatmap, Converter, Community, SearchBox
data/                     map.json, archive/<id>.json, events/<id>.json   (committed, generated by scripts/)
fixtures/live/            real CMC responses replayed when CMC_API_KEY is unset
docs/                     evidence/, crosscheck.md, screenshots/, DEPLOY.md, SUBMISSION.md
scripts/                  fetch-map, fetch-archive, refresh-pro-window, crosscheck, capture-evidence, pack-x-raw, build-news-feed
tests/                    vitest: returns, converter, search, client (key redaction, cache, 403), data integrity, secrets scan
```

No database, no chart library, three runtime dependencies (`next`, `react`, `react-dom`).

## Run it locally

Requires Node 20+.

```bash
npm install
cp .env.example .env.local     # put your key in CMC_API_KEY (optional)
npm run dev                    # http://localhost:3000
```

Without a key the app runs in **fixture mode** (banner at the top): BTC, ETH and the converter examples replay real
responses from `fixtures/live/`. With a key everything is live.

```bash
npm test            # 51 unit tests
npm run typecheck
npm run build
```

Data scripts (need `CMC_API_KEY` except `archive:web` and `crosscheck`):

```bash
npm run map          # data/map.json from /v1/cryptocurrency/map
npm run archive:web  # data/archive/*.json from CMC website chart data (no key, 0 credits)
npm run archive:pro  # overwrite the last 12 months with Pro API values (~37 credits)
npm run crosscheck   # docs/crosscheck.md
npm run evidence     # docs/evidence/endpoint-matrix.* and fixtures/live/ (~27 credits)
```

## Market movers and converter picker

The home page has **Market Movers Today** (below the converter): top 7 gainers and top 7 losers, ranked by 24h change, with the 7d
change shown beside it. CoinMarketCap's own `/v1/cryptocurrency/trending/gainers-losers` returns HTTP 403 on this key, so the ranking
is computed here from `GET /v3/cryptocurrency/listings/latest?limit=200` (USD and IDR, 1 credit each, cached 10 minutes) using
`percent_change_24h` (the 7d chip uses `percent_change_7d` on the same response). Stablecoins (CMC tag, or a ~$1 price that barely
moves) and coins under $1M daily volume or $10M market cap are left out as noise; the section says so. The exact listings
requests are recorded and listed on `/evidence`. Without a key it replays the committed `fixtures/live/*limit=200.json` (refresh with
`CMC_API_KEY=... node scripts/capture-movers.mjs`).

The converter's From and To are searchable dropdowns (popular coins and IDR/USD first; typing searches the committed
`data/map.json` by name, `$ticker` or CMC ID via `/api/assets`). The text box still works and stays the source of truth, including Rupiah
shorthand such as `1jt` and `500rb`.

## News feed (X snapshot)

`/news` (tabs **Feed** and **Trending**) and the "Latest from X" block at the bottom of the home page show posts from the
members of an X list (<https://x.com/i/lists/1671050277225664514>, "CRYPTO NEWS"). There is **no X key on the site and no
live X call**: the posts are a committed snapshot, `data/news-feed.json`, with a `generated_at` timestamp shown on the page.
The site only reads that file; if it is missing or empty the page says so instead of failing.

**Who is shown.** `src/config/news-accounts.json` (handles, `enabled`, `windowHours`, `perAccount`). Edit it to add or hide accounts.

**How it is refreshed (every few hours, by hand or by Grok Bot).** MCP tools cannot be called from node, so the pull is a
procedure and a small script merges the result:

1. Resolve the handles to ids and the list members with the X tools (`get_lists_members` for list `1671050277225664514`, or `get_users_by_usernames`).
2. For each account call `get_users_posts` with `exclude=["replies","retweets"]`, `start_time` = now minus 48 h, `max_results` 10-15,
   `post.fields=created_at,public_metrics,note_post,attachments,entities,lang,text`, `expansions=attachments.media_keys,author_id`,
   `media.fields=media_key,type,url,preview_image_url,width,height`. Save each tool output to a file (limits: 30 reads/min, 1000/day).
3. Pack them: `npm run news:pack -- --users <users-file> --posts Handle=<file> ... --fetched-at <ISO> --out data/news-raw.json`
   (accepts the raw tool-output files; extracts the JSON). The raw posts are kept in `data/news-raw.json`.
4. Build the feed: `npm run news:build` merges `data/news-raw.json` with the config into `data/news-feed.json`: drops replies, retweets,
   duplicates and posts older than the window; uses the full `note_tweet` text for long posts; turns t.co links into plain text;
   keeps metrics and one media preview (only `https://pbs.twimg.com` images); newest first.
5. Commit `data/` and let the normal deploy publish it.

**Trending** ranks the snapshot's posts from the last 24 h or 48 h (before the snapshot time) by `likes + 2 x reposts + replies`
and lists the most-mentioned explicit `$TICKER` cashtags. Raw engagement favours big accounts; it is not a quality score.

**Safety.** Post text is untrusted data: it is rendered as escaped plain text, never executed, and nothing in it is made
clickable. The only link per card is the post's own `https://x.com/<handle>/status/<id>` URL, and it is re-validated when the file is
loaded. Posts belong to their authors. Not financial advice.

## Keeping the key safe

The key is read only from `process.env.CMC_API_KEY` on the server. It is sent as a header, never in a URL. Receipts show
`$CMC_API_KEY` in the curl line. Responses are checked for the key before they are stored. A unit test scans `data/`,
`fixtures/`, `docs/` and `src/` for anything shaped like a key, and CI runs gitleaks over the history.

## What is not done yet

- Community mentions need a plan with the Content endpoints; on Startup the section shows the refusal.
- Trending status, token unlocks and airdrops: refused or not offered by the API, so not shown.
- Deep history for coins beyond the ten archived ones: these get 12 months until the archive is extended (`npm run archive:web <id>`).
- Monthly returns in Rupiah: needs a historical USD/IDR series longer than the 12-month window.
- Curated events cover BTC, ETH and LTC (upcoming halving only; past LTC halving dates could not be verified from an explorer during curation and are left out).

Not affiliated with CoinMarketCap. #BuildwithCMC
