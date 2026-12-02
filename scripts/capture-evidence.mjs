#!/usr/bin/env node
// Captures REAL CoinMarketCap responses as evidence and as fixtures for keyless mode.
//  - fixtures/live/<name>.json : full responses the app replays when CMC_API_KEY is not set (BTC, ETH pages + converter examples)
//  - docs/evidence/endpoint-matrix.json/.md : every endpoint we probed on the hackathon key, with status, error and credits
// The key is sent only as a header and is never written. Budget: ~35 credits per run.
import { writeFileSync, mkdirSync } from "node:fs";
import { cmc } from "./cmc-node.mjs";

const DAY = 86400000;
const end = Math.floor(Date.now() / DAY) * DAY, start = end - 363 * DAY;
const win = { time_start: new Date(start).toISOString(), time_end: new Date(end).toISOString() };
const fixtureName = (endpoint, params) => {
  const keys = Object.keys(params).filter((k) => !["time_start", "time_end"].includes(k)).sort();
  return `${endpoint.replace(/^\//, "").replace(/\//g, "-")}__${keys.map((k) => `${k}=${params[k]}`).join("&")}`.replace(/[^a-zA-Z0-9_=&.,-]/g, "_");
};
const S = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, String(v)]));

// [purpose, endpoint, params, saveAsFixture]
const calls = [];
const ONLY = process.argv.includes("--only") ? process.argv.slice(process.argv.indexOf("--only") + 1) : null;
for (const id of [1, 1027]) {
  calls.push(["Latest quote USD", "/v3/cryptocurrency/quotes/latest", { id, convert: "USD" }, true]);
  calls.push(["Latest quote IDR", "/v3/cryptocurrency/quotes/latest", { id, convert: "IDR" }, true]);
  calls.push(["Metadata", "/v2/cryptocurrency/info", { id }, true]);
  calls.push(["Categories of a coin", "/v1/cryptocurrency/categories", { id }, true]);
  calls.push(["12-month daily history", "/v3/cryptocurrency/quotes/historical", { id, ...win, interval: "daily", convert: "USD" }, true]);
  calls.push(["Community posts latest", "/v1/content/posts/latest", { id }, true]);
  calls.push(["Community posts top", "/v1/content/posts/top", { id }, true]);
}
calls.push(["Converter 2 BTC to IDR", "/v2/tools/price-conversion", { amount: 2, id: 1, convert: "IDR" }, true]);
calls.push(["Converter 1 BTC to IDR", "/v2/tools/price-conversion", { amount: 1, id: 1, convert: "IDR" }, true]);
calls.push(["Converter 1 ETH to IDR", "/v2/tools/price-conversion", { amount: 1, id: 1027, convert: "IDR" }, true]);
calls.push(["Converter 1jt IDR to ETH", "/v2/tools/price-conversion", { amount: 1000000, id: 2794, convert_id: 1027 }, true]);
calls.push(["Converter 10 SOL to BTC", "/v2/tools/price-conversion", { amount: 10, id: 5426, convert_id: 1 }, true]);
calls.push(["Converter 500 USD to IDR", "/v2/tools/price-conversion", { amount: 500, id: 2781, convert: "IDR" }, true]);
calls.push(["Key plan and credits", "/v1/key/info", {}, true]);
calls.push(["Fear and Greed latest", "/v3/fear-and-greed/latest", {}, false]);
calls.push(["Global metrics in IDR", "/v1/global-metrics/quotes/latest", { convert: "IDR" }, false]);
calls.push(["Listings latest", "/v3/cryptocurrency/listings/latest", { limit: 5, convert: "USD" }, false]);
calls.push(["Fiat map (IDR id)", "/v1/fiat/map", { limit: 200 }, false]);
calls.push(["Map by symbol", "/v1/cryptocurrency/map", { symbol: "PEPE" }, false]);
// probes: limits and refusals
calls.push(["History older than 12 months", "/v3/cryptocurrency/quotes/historical", { id: 1, time_start: "2013-04-28T00:00:00Z", time_end: "2013-05-10T00:00:00Z", interval: "daily" }, false]);
calls.push(["Monthly interval", "/v3/cryptocurrency/quotes/historical", { id: 1, ...win, interval: "monthly" }, false]);
calls.push(["Historical in IDR (supply bug)", "/v3/cryptocurrency/quotes/historical", { id: 1, time_start: new Date(end - 3 * DAY).toISOString(), time_end: new Date(end).toISOString(), interval: "daily", convert: "IDR" }, false]);
calls.push(["Two converts in one call", "/v2/cryptocurrency/quotes/latest", { id: 1, convert: "USD,IDR" }, false]);
calls.push(["OHLCV historical v2", "/v2/cryptocurrency/ohlcv/historical", { id: 1, time_period: "daily", time_start: new Date(end - 7 * DAY).toISOString().slice(0, 10), time_end: new Date(end).toISOString().slice(0, 10) }, false]);
calls.push(["OHLCV historical v1", "/v1/cryptocurrency/ohlcv/historical", { id: 1, time_start: new Date(end - 7 * DAY).toISOString().slice(0, 10), time_end: new Date(end).toISOString().slice(0, 10) }, false]);
calls.push(["History older than 12 months (v2)", "/v2/cryptocurrency/quotes/historical", { id: 1, time_start: "2013-04-28T00:00:00Z", time_end: "2013-05-10T00:00:00Z", interval: "daily" }, false]);
calls.push(["Global metrics history (old)", "/v1/global-metrics/quotes/historical", { time_start: "2014-01-01T00:00:00Z", time_end: "2014-01-05T00:00:00Z", interval: "daily" }, false]);
calls.push(["Community post comments", "/v1/content/posts/comments", { post_id: 1 }, false]);
calls.push(["OHLCV latest v2", "/v2/cryptocurrency/ohlcv/latest", { id: 1 }, false]);
calls.push(["Listings historical (old date)", "/v1/cryptocurrency/listings/historical", { date: "2013-12-31", limit: 10 }, false]);
calls.push(["Trending latest", "/v1/cryptocurrency/trending/latest", { limit: 10 }, false]);
calls.push(["Trending most visited", "/v1/cryptocurrency/trending/most-visited", { limit: 10 }, false]);
calls.push(["Trending gainers/losers", "/v1/cryptocurrency/trending/gainers-losers", { limit: 10 }, false]);
calls.push(["Airdrops", "/v1/cryptocurrency/airdrops", { limit: 5 }, false]);
calls.push(["Content latest (news)", "/v1/content/latest", { id: 1 }, false]);
calls.push(["Community trending token", "/v1/community/trending/token", { limit: 5 }, false]);

mkdirSync("fixtures/live", { recursive: true });
mkdirSync("docs/evidence", { recursive: true });
const matrix = [];
let existing = [];
if (ONLY) { try { existing = JSON.parse((await import("node:fs")).readFileSync("docs/evidence/endpoint-matrix.json", "utf8")).rows; } catch {} }
for (const [purpose, endpoint, params, save] of calls.filter((c) => !ONLY || ONLY.includes(c[0]))) {
  const { json, receipt, text } = await cmc(endpoint, params);
  const row = { purpose, endpoint, params: S(params), http_status: receipt.http_status, error_code: receipt.error_code, error_message: receipt.error_message, credit_count: receipt.credit_count, cmc_timestamp: receipt.cmc_timestamp, sha256: receipt.sha256, response_preview: text.slice(0, 600) };
  matrix.push(row);
  console.log(`${receipt.http_status} ${String(receipt.error_code).padEnd(5)} c=${receipt.credit_count} ${endpoint} ${purpose}`);
  if (save) {
    const r = { label: purpose, endpoint, params: S(params), httpStatus: receipt.http_status, errorCode: receipt.error_code, creditCount: receipt.credit_count, cmcTimestamp: receipt.cmc_timestamp, fetchedAt: receipt.fetched_at, sha256: receipt.sha256, curl: receipt.curl };
    writeFileSync(`fixtures/live/${fixtureName(endpoint, S(params))}.json`, JSON.stringify({ captured_by: "scripts/capture-evidence.mjs", receipt: r, response: json }));
  }
  await new Promise((r) => setTimeout(r, 1300)); // stay well under 50 req/min
}
if (ONLY) { const names = new Set(matrix.map((m) => m.purpose)); matrix.unshift(...existing.filter((m) => !names.has(m.purpose))); }
const capturedAt = new Date().toISOString();
writeFileSync("docs/evidence/endpoint-matrix.json", JSON.stringify({ captured_at: capturedAt, plan_note: "Hackathon Startup key", rows: matrix }, null, 2));
const md = ["# Endpoint matrix (live probe)", "", `Captured ${capturedAt} by \`npm run evidence\` with the hackathon key. Key redacted (sent as a header only).`, "",
  "| Purpose | Request | HTTP | error_code | credits | Message |", "|---|---|---:|---|---:|---|",
  ...matrix.map((m) => `| ${m.purpose} | \`GET ${m.endpoint}?${new URLSearchParams(m.params)}\` | ${m.http_status} | ${m.error_code} | ${m.credit_count ?? "—"} | ${(m.error_message ?? "").toString().replace(/\|/g, "/").slice(0, 140)} |`)];
writeFileSync("docs/evidence/endpoint-matrix.md", md.join("\n") + "\n");
console.log("total credits", matrix.reduce((n, m) => n + (m.credit_count || 0), 0));
