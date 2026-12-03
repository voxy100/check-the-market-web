import "server-only";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import type { DailyPoint } from "./returns";

const root = process.cwd();
const memo = new Map<string, unknown>();
function readJson<T>(rel: string): T | null {
  if (memo.has(rel)) return memo.get(rel) as T;
  const f = path.join(root, rel);
  if (!existsSync(f)) return null;
  const v = JSON.parse(readFileSync(f, "utf8")) as T;
  memo.set(rel, v);
  return v;
}

export type MapRow = [id: number, name: string, symbol: string, slug: string, rank: number | null, platform: string | null];
export function loadMap() {
  return readJson<{ generated_at: string; rows: MapRow[] }>("data/map.json") ?? { generated_at: "", rows: [] };
}

/** Size and date of the committed CMC map (GET /v1/cryptocurrency/map?listing_status=active). Single source for every "N coins" figure on the site. */
export function mapStats() {
  const m = loadMap();
  return { count: m.rows.length, generatedAt: m.generated_at };
}

export interface Archive { id: number; symbol: string; slug: string; generated_at: string; pro_refreshed_at?: string; points: DailyPoint[]; chunks?: { year: number; url: string; points: number }[]; pro_receipt?: any }
export function loadArchive(id: number) { return readJson<Archive>(`data/archive/${id}.json`); }

export interface CuratedEvent {
  date: string | null; time_utc?: string | null; type: string;
  title: { en: string; id: string }; desc: { en: string; id: string };
  block?: number; target_block?: number; block_seconds?: number; tip_source?: string;
  tip_snapshot?: { height: number; at: string; source: string };
  source: string; source_2?: string; status: "confirmed" | "unconfirmed" | "estimate";
}
export interface EventsFile { coin_id: number; symbol: string; verified_at: string; method: string; events: CuratedEvent[]; upcoming: CuratedEvent[] }
export function loadEvents(id: number) { return readJson<EventsFile>(`data/events/${id}.json`); }

export const CURATED_IDS = [1, 1027, 52, 1839, 5426, 74, 2010, 1958, 2, 1975];
