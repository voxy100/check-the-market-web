#!/usr/bin/env node
// Pack saved x-tool output files into data/news-raw.json.
//   node scripts/pack-x-raw.mjs --users <users-file> --posts Handle=<posts-file> [--posts Handle2=<file2> ...] \
//        --fetched-at 2026-12-03T05:50:00Z --out data/news-raw.json
// A file may be the raw tool output (the JSON sits on one line among a few text lines) or plain JSON.
import { readFileSync, writeFileSync } from "node:fs";
import { extractJson, slimUser } from "./lib/news-merge.mjs";

const args = process.argv.slice(2);
const get = (k) => { const out = []; args.forEach((a, i) => { if (a === k) out.push(args[i + 1]); }); return out; };
const usersFile = get("--users")[0];
const posts = get("--posts");
const fetchedAt = get("--fetched-at")[0] ?? new Date().toISOString();
const out = get("--out")[0] ?? "data/news-raw.json";
if (!usersFile || !posts.length) { console.error("usage: --users <file> --posts Handle=<file> ... [--fetched-at ISO] [--out file]"); process.exit(1); }

const usersJson = extractJson(readFileSync(usersFile, "utf8"));
const users = (usersJson.data ?? []).map(slimUser);
const byName = new Map(users.map((u) => [u.username.toLowerCase(), u]));
const responses = [];
for (const spec of posts) {
  const [handle, file] = spec.split("=");
  const user = byName.get(String(handle).toLowerCase());
  if (!user) { console.error(`skip ${handle}: not in users file`); continue; }
  const j = extractJson(readFileSync(file, "utf8"));
  responses.push({ user_id: user.id, data: j.data ?? [], includes: { media: j.includes?.media ?? [] }, meta: { result_count: j.meta?.result_count ?? (j.data ?? []).length } });
}
writeFileSync(out, JSON.stringify({ fetched_at: fetchedAt, window_start_note: "start_time passed to get_users_posts", users, responses }, null, 1) + "\n");
console.log(`${out}: ${users.length} users, ${responses.length} post responses, ${responses.reduce((n, r) => n + r.data.length, 0)} posts`);
