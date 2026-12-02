#!/usr/bin/env node
// Replaces/extends the archive with Pro API daily prices for the last 12 months
// (the Startup plan's history limit). Budget: ~4 credits per coin per run.
// Usage: CMC_API_KEY=... node scripts/refresh-pro-window.mjs
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { cmc } from "./cmc-node.mjs";
import { CURATED } from "./coins.mjs";

const DAY = 86400000;
const now = Date.now();
// 12-month limit is measured from "now"; start 363 days back at 00:00 UTC to stay inside it.
const startMs = Math.floor((now - 363 * DAY) / DAY) * DAY;
const endMs = Math.floor(now / DAY) * DAY;
const receipts = [];
mkdirSync("docs/evidence/pro-window", { recursive: true });

for (let i = 0; i < CURATED.length; i += 3) {
  const group = CURATED.slice(i, i + 3);
  const { json, receipt } = await cmc("/v3/cryptocurrency/quotes/historical", {
    id: group.map((c) => c.id).join(","),
    time_start: new Date(startMs).toISOString(),
    time_end: new Date(endMs).toISOString(),
    interval: "daily",
    convert: "USD",
  });
  receipts.push(receipt);
  console.log(receipt.endpoint, receipt.params.id, receipt.http_status, "credits", receipt.credit_count);
  if (receipt.http_status !== 200) continue;
  for (const coin of group) {
    const quotes = json.data?.[String(coin.id)]?.quotes ?? [];
    const file = `data/archive/${coin.id}.json`;
    const doc = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { id: coin.id, symbol: coin.symbol, slug: coin.slug, unit: "USD", points: [] };
    const map = new Map(doc.points.map((p) => [p[0], p]));
    for (const q of quotes) {
      const ts = Date.parse(q.timestamp);
      if (new Date(ts).getUTCHours() !== 0) continue;
      const day = new Date(ts - DAY).toISOString().slice(0, 10); // 00:00 snapshot = close of previous UTC day
      const price = q.quote?.USD?.price;
      if (typeof price === "number" && price > 0) map.set(day, [day, Number(price.toPrecision(10)), "p"]);
    }
    doc.points = [...map.values()].sort((a, b) => a[0].localeCompare(b[0]));
    doc.pro_refreshed_at = new Date().toISOString();
    doc.pro_receipt = { ...receipt };
    writeFileSync(file, JSON.stringify(doc));
    // small redacted sample of the raw response for docs/evidence
    const sample = { status: json.status, data: { [coin.id]: { ...json.data[String(coin.id)], quotes: quotes.slice(-3) } } };
    writeFileSync(`docs/evidence/pro-window/${coin.symbol}-quotes-historical-sample.json`, JSON.stringify({ receipt, response_trimmed: sample }, null, 2));
  }
  await new Promise((r) => setTimeout(r, 1500));
}
writeFileSync("docs/evidence/pro-window/receipts.json", JSON.stringify(receipts, null, 2));
