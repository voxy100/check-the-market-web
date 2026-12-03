#!/usr/bin/env node
// Merge raw fetched X posts into data/news-feed.json.
//   node scripts/build-news-feed.mjs                     # data/news-raw.json -> data/news-feed.json
//   node scripts/build-news-feed.mjs --raw a.json --out b.json
// To create data/news-raw.json from saved x-tool output files, use scripts/pack-x-raw.mjs first.
import { readFileSync, writeFileSync } from "node:fs";
import { buildFeed } from "./lib/news-merge.mjs";

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };
const rawPath = arg("--raw", "data/news-raw.json");
const outPath = arg("--out", "data/news-feed.json");
const cfgPath = arg("--config", "src/config/news-accounts.json");

const raw = JSON.parse(readFileSync(rawPath, "utf8"));
const config = JSON.parse(readFileSync(cfgPath, "utf8"));
const feed = buildFeed(raw, config);
writeFileSync(outPath, JSON.stringify(feed, null, 2) + "\n");
console.log(`${outPath}: ${feed.posts.length} posts from ${feed.accounts.filter((a) => a.count).length}/${feed.accounts.length} accounts, generated_at ${feed.generated_at}`);
if (feed.unresolved.length) console.log(`not in raw users (skipped): ${feed.unresolved.join(", ")}`);
