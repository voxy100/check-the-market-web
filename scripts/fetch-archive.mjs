#!/usr/bin/env node
// Builds the committed deep-history archive (data/archive/<id>.json) for the curated coins.
//
// WHY: the hackathon Startup key only allows 12 months of history (live finding, see FEEDBACK.md #1).
// For years before that window we use CoinMarketCap's own public website chart endpoint
// (api.coinmarketcap.com/data-api/v3, no key, 0 Pro credits). It is NOT the Pro API, so every
// point it produces is tagged source:"cmc-web" and the UI labels it. Points inside the Pro window
// are later replaced by Pro API values (scripts/refresh-pro-window.mjs, source:"cmc-pro").
// robots.txt of api.coinmarketcap.com disallows /v1/ and /v2/ only; /data-api/ is not disallowed.
// We fetch once, one request per coin-year, 1.2 s apart.
import { writeFileSync, mkdirSync, existsSync, readFileSync } from "node:fs";
import { CURATED } from "./coins.mjs";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const only = process.argv.slice(2).map(Number).filter(Boolean);
mkdirSync("data/archive", { recursive: true });

for (const coin of CURATED.filter((c) => !only.length || only.includes(c.id))) {
  const out = `data/archive/${coin.id}.json`;
  const byDate = new Map();
  const chunks = [];
  const nowYear = new Date().getUTCFullYear();
  for (let y = 2010; y <= nowYear; y++) {
    const start = Date.UTC(y, 0, 1) / 1000;
    const end = Math.min(Date.UTC(y + 1, 0, 1) / 1000 - 1, Math.floor(Date.now() / 1000));
    const url = `https://api.coinmarketcap.com/data-api/v3/cryptocurrency/historical?id=${coin.id}&convertId=2781&interval=daily&timeStart=${start}&timeEnd=${end}`;
    let json;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await fetch(url, { headers: { "user-agent": "check-the-market-web-archive/1.0 (hackathon research)" } });
        json = await res.json();
        break;
      } catch (e) { await sleep(3000); }
    }
    const quotes = json?.data?.quotes ?? [];
    let n = 0;
    for (const q of quotes) {
      const d = (q.timeClose ?? q.quote?.timestamp ?? "").slice(0, 10);
      const close = q.quote?.close;
      if (!d || typeof close !== "number" || !(close > 0)) continue;
      if (!d.startsWith(String(y))) continue;
      byDate.set(d, close);
      n++;
    }
    chunks.push({ year: y, url, points: n });
    process.stdout.write(`${coin.symbol} ${y}: ${n}\n`);
    await sleep(1200);
  }
  const dates = [...byDate.keys()].sort();
  const points = dates.map((d) => [d, Number(byDate.get(d).toPrecision(10)), "w"]);
  const doc = {
    id: coin.id, symbol: coin.symbol, slug: coin.slug,
    unit: "USD",
    definition: "Daily close in USD. 'w' = CoinMarketCap website chart data (data-api/v3 historical, close of the UTC day). 'p' = CoinMarketCap Pro API /v3/cryptocurrency/quotes/historical price at 00:00 UTC of the NEXT day (used as that day's close).",
    sources: { w: "https://api.coinmarketcap.com/data-api/v3/cryptocurrency/historical (public website endpoint, no key)", p: "https://pro-api.coinmarketcap.com/v3/cryptocurrency/quotes/historical" },
    generated_at: new Date().toISOString(),
    chunks,
    points,
  };
  writeFileSync(out, JSON.stringify(doc));
  console.log(`wrote ${out}: ${points.length} days ${dates[0]}..${dates.at(-1)}`);
}
