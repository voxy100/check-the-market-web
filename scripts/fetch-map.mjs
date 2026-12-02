#!/usr/bin/env node
// Builds data/map.json (search index) from GET /v1/cryptocurrency/map (all active coins, by CMC rank).
import { writeFileSync, mkdirSync } from "node:fs";
import { cmc } from "./cmc-node.mjs";
const rows = [];
const receipts = [];
for (let start = 1; start < 30000; start += 5000) {
  const { json, receipt } = await cmc("/v1/cryptocurrency/map", { listing_status: "active", start, limit: 5000, sort: "cmc_rank" });
  receipts.push(receipt);
  console.log("map start", start, receipt.http_status, "credits", receipt.credit_count, "rows", json.data?.length);
  if (!json.data?.length) break;
  for (const c of json.data) rows.push([c.id, c.name, c.symbol, c.slug, c.rank ?? null, c.platform?.symbol ?? null]);
  if (json.data.length < 5000) break;
  await new Promise((r) => setTimeout(r, 1500));
}
mkdirSync("docs/evidence/map", { recursive: true });
writeFileSync("data/map.json", JSON.stringify({ generated_at: new Date().toISOString(), source: "GET /v1/cryptocurrency/map?listing_status=active&sort=cmc_rank", fields: ["id", "name", "symbol", "slug", "rank", "platform"], rows }));
writeFileSync("docs/evidence/map/receipts.json", JSON.stringify(receipts, null, 2));
console.log("rows", rows.length);
