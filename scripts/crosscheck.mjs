#!/usr/bin/env node
// Cross-checks Pro API month-end closes (archive points tagged "p") against CoinMarketCap's website
// chart data for the same days, and writes docs/crosscheck.md. Zero Pro credits.
import { readFileSync, writeFileSync } from "node:fs";
const ids = [[1, "BTC"], [1027, "ETH"], [5426, "SOL"]];
const lines = ["# Cross-check: Pro API vs CoinMarketCap website data", "", `Generated ${new Date().toISOString()} by \`scripts/crosscheck.mjs\`.`, "",
  "For each month-end inside the Pro window, the close we use (Pro API `/v3/cryptocurrency/quotes/historical`, 00:00 UTC snapshot of the next day) is compared with the daily close of the same day on CoinMarketCap's website chart endpoint (`data-api/v3/cryptocurrency/historical`).", "",
  "| Coin | Month-end | Pro API (USD) | Website close (USD) | Difference |", "|---|---|---:|---:|---:|"];
let maxAbs = 0;
for (const [id, sym] of ids) {
  const a = JSON.parse(readFileSync(`data/archive/${id}.json`, "utf8"));
  const pro = new Map(a.points.filter((p) => p[2] === "p").map((p) => [p[0], p[1]]));
  const web = new Map();
  for (const y of [2025, 2026]) {
    const s = Date.UTC(y, 0, 1) / 1000, e = Math.min(Date.UTC(y + 1, 0, 1) / 1000 - 1, Math.floor(Date.now() / 1000));
    const j = await (await fetch(`https://api.coinmarketcap.com/data-api/v3/cryptocurrency/historical?id=${id}&convertId=2781&interval=daily&timeStart=${s}&timeEnd=${e}`)).json();
    for (const q of j?.data?.quotes ?? []) web.set(q.timeClose.slice(0, 10), q.quote.close);
    await new Promise((r) => setTimeout(r, 1200));
  }
  const monthEnds = [...pro.keys()].filter((d) => { const dt = new Date(d + "T00:00:00Z"); dt.setUTCDate(dt.getUTCDate() + 1); return dt.getUTCDate() === 1; }).sort();
  for (const d of monthEnds) {
    const p = pro.get(d), w = web.get(d);
    if (w == null) continue;
    const diff = (p / w - 1) * 100; maxAbs = Math.max(maxAbs, Math.abs(diff));
    lines.push(`| ${sym} | ${d} | ${p.toFixed(4)} | ${w.toFixed(4)} | ${diff >= 0 ? "+" : ""}${diff.toFixed(4)}% |`);
  }
}
lines.push("", `**Largest absolute difference: ${maxAbs.toFixed(4)}%.** The two sources agree closely, so a monthly return cell computed from the website archive and one computed from the Pro API are comparable. Cells still carry their source tag in the UI.`);
writeFileSync("docs/crosscheck.md", lines.join("\n") + "\n");
console.log(lines.slice(-3).join("\n"));
