// Captures GET /v3/cryptocurrency/listings/latest?limit=200 in USD and IDR as fixtures for the Market Movers section.
// Reads the key ONLY from env CMC_API_KEY. The saved response is slimmed to the fields the app reads (only stablecoin tags kept, no key).
//   CMC_API_KEY=... node scripts/capture-movers.mjs     (2 credits)
import { writeFileSync } from "node:fs";
import { cmc } from "./cmc-node.mjs";

const KEEP_Q = ["id", "symbol", "price", "volume_24h", "market_cap", "percent_change_1h", "percent_change_24h", "percent_change_7d", "percent_change_30d", "last_updated"];
for (const convert of ["USD", "IDR"]) {
  const params = { convert, limit: 200 };
  const { json, receipt } = await cmc("/v3/cryptocurrency/listings/latest", params);
  if (receipt.http_status !== 200) throw new Error(`HTTP ${receipt.http_status} ${receipt.error_message}`);
  const slim = {
    data: json.data.map((r) => ({ id: r.id, name: r.name, symbol: r.symbol, slug: r.slug, cmc_rank: r.cmc_rank, last_updated: r.last_updated, tags: (r.tags ?? []).filter((t) => /stablecoin/.test(t)), quote: (r.quote ?? []).map((q) => Object.fromEntries(KEEP_Q.filter((k) => k in q).map((k) => [k, q[k]]))) })),
    status: json.status,
  };
  const r = { label: `Top 200 listings in ${convert} (market movers)`, endpoint: "/v3/cryptocurrency/listings/latest", params: { convert, limit: "200" }, httpStatus: receipt.http_status, errorCode: receipt.error_code, creditCount: receipt.credit_count, cmcTimestamp: receipt.cmc_timestamp, fetchedAt: receipt.fetched_at, sha256: receipt.sha256, curl: receipt.curl, note: "response slimmed to the fields the app reads; sha256 is of the full original body" };
  writeFileSync(`fixtures/live/v3-cryptocurrency-listings-latest__convert=${convert}&limit=200.json`, JSON.stringify({ captured_by: "scripts/capture-movers.mjs", receipt: r, response: slim }));
  console.log(convert, receipt.http_status, "rows", slim.data.length, "credits", receipt.credit_count);
  await new Promise((res) => setTimeout(res, 1500));
}
