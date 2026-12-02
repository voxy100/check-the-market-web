# Deploying Check The Market to Vercel

Takes about 5 minutes. Nothing in the repo is Vercel-specific apart from `outputFileTracingIncludes` in
`next.config.mjs`, which bundles `data/` and `fixtures/` with the server functions.

## 1. Push the repo to GitHub

```bash
cd cmc-hackathon-price-history-platform
git remote add origin git@github.com:<you>/check-the-market-web.git
git push -u origin main
```

Make the repository **public** (the hackathon requires it). Before pushing, double-check no key is in the history:

```bash
git log -p | grep -E "[0-9a-f]{32}" | grep -v sha256 || echo "clean"
```

## 2. Import on Vercel

1. https://vercel.com/new → *Import Git Repository* → pick the repo.
2. Framework preset: **Next.js** (auto-detected). Build command `next build`, output default. Node 20 or 22.
3. **Environment variables** → add `CMC_API_KEY` = your CoinMarketCap key, for *Production* (and *Preview* if you want previews to be live; otherwise previews run in fixture mode). Also set `NEXT_PUBLIC_SITE_URL=https://www.checkthemarket.xyz` (used for Open Graph / Twitter image links, sitemap, and `metadataBase`). The app already defaults to that origin if the env is unset, so share images no longer point at localhost.
4. Deploy.

## 3. Check it

The production site is **https://www.checkthemarket.xyz**. The Vercel alias **https://check-the-market-web.vercel.app** remains as a fallback.

- `https://www.checkthemarket.xyz/api/health` (fallback: `https://check-the-market-web.vercel.app/api/health`) → `"mode":"live"` and your credit usage.
- `/coin/1` → price, chart since 2010, heatmap, halving countdown.
- `/convert` → "2 BTC to IDR" returns a result with a receipt.
- `/judge` and `/evidence` load without login.

## 4. Optional: GitHub secrets

- `CMC_API_KEY` as a repository secret enables the `live-api` CI job (one 0-credit `/v1/key/info` call per push) and the monthly `refresh-archive` workflow (~37 credits per run).

## Credits budget

15,000 credits/month on the hackathon Startup key. An uncached coin page costs ~8 credits; cached pages cost 0
(5 min for prices, 6 h for history, 24 h for metadata). Serverless instances each keep their own cache, so expect a few
hundred credits a day under judging traffic. Watch `/evidence` for usage.

## Notes

- Vercel's in-memory cache resets on cold starts. That is fine for a demo. For heavy traffic, put the `cmcGet` cache behind Vercel KV or Upstash.
- `/api/health` exposes credit usage (not the key). Remove it if you do not want that public.
