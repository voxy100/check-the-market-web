import "server-only";
import { cmcGet, isPlanRefusal, type CmcResult, type Receipt } from "./cmc";
import { loadArchive, loadEvents, type CuratedEvent } from "./data";
import type { DailyPoint } from "./returns";

const DAY = 86400000;
/** Cache windows (seconds). Everything goes to the keyless public API first and is shared across server instances (see cmc.ts). */
export const TTL = { quote: 180, info: 86400, history: 6 * 3600, convert: 180, community: 3600, key: 120, global: 300, fallback: 3600 };

export interface Quote {
  price: number; volume_24h: number; market_cap: number; fully_diluted_market_cap: number | null; market_cap_dominance: number | null;
  percent_change_1h: number; percent_change_24h: number; percent_change_7d: number; percent_change_30d: number;
  percent_change_60d?: number; percent_change_90d?: number; last_updated: string;
}
export interface Listing {
  id: number; name: string; symbol: string; slug: string; cmc_rank: number | null; circulating_supply: number | null; total_supply: number | null;
  max_supply: number | null; infinite_supply: boolean; date_added: string; num_market_pairs: number; platform: any; tags: { slug: string; name: string; category: string }[];
  quote: Quote & { symbol: string };
}

/** v3 listings send tags as slugs; quotes/latest sends objects. Normalise to objects (name humanised from the CMC slug). */
export function normalizeTags(tags: unknown): { slug: string; name: string; category: string }[] {
  if (!Array.isArray(tags)) return [];
  return tags.map((t: any) => typeof t === "string"
    ? { slug: t, name: t.split("-").map((w, i) => (i === 0 ? w.charAt(0).toUpperCase() + w.slice(1) : w)).join(" "), category: "" }
    : { slug: String(t?.slug ?? ""), name: String(t?.name ?? t?.slug ?? ""), category: String(t?.category ?? "") }).filter((t) => t.slug);
}
function pick(row: any, convert: string) {
  return row ? (Array.isArray(row.quote) ? row.quote.find((x: any) => x.symbol === convert) ?? row.quote[0] : row.quote?.[convert]) : null;
}

/**
 * Latest quote for one coin in USD or IDR, 0 credits:
 * 1. the shared top-200 listings snapshot (same request as Market Movers / Heatmap / live top 10, so no extra call for top-200 coins);
 * 2. otherwise GET /v3/cryptocurrency/quotes/latest on the keyless public API (key only as a guarded fallback).
 * Both answer the same v3 row (data and quote are arrays; one convert per call on this plan, finding #4/#6).
 */
export async function getLatest(id: number, convert: "USD" | "IDR"): Promise<CmcResult<any> & { listing: Listing | null }> {
  const lst = await getMoversListings(convert);
  const lrow = Array.isArray(lst.data) ? lst.data.find((d: any) => d?.id === id) : null;
  const lq = pick(lrow, convert);
  if (lrow && lq) return { ...lst, listing: { ...lrow, tags: normalizeTags(lrow.tags), quote: lq } };
  const r = await cmcGet<any[]>("/v3/cryptocurrency/quotes/latest", { id, convert }, { ttlSeconds: TTL.quote, label: `Latest quote in ${convert}` });
  const row = Array.isArray(r.data) ? r.data.find((d: any) => d.id === id) ?? r.data[0] : null;
  const q = pick(row, convert);
  return { ...r, listing: row && q ? { ...row, tags: normalizeTags(row.tags), quote: q } : null };
}

export interface CoinInfo {
  id: number; name: string; symbol: string; slug: string; category: string; description: string; logo: string; tags: string[] | null; "tag-names": string[] | null;
  urls: Record<string, string[]>; platform: any; date_added: string | null; date_launched: string | null; notice: string; twitter_username?: string;
}
/** GET /v2/cryptocurrency/info — metadata (description, logo, links, tags, launch date). */
export async function getInfo(id: number) {
  const r = await cmcGet<Record<string, CoinInfo>>("/v2/cryptocurrency/info", { id }, { ttlSeconds: TTL.info, label: "Coin metadata" });
  return { ...r, info: r.data?.[String(id)] ?? null };
}

/** GET /v1/cryptocurrency/categories?id= — categories the coin belongs to. */
export async function getCategories(id: number) {
  const r = await cmcGet<any[]>("/v1/cryptocurrency/categories", { id }, { ttlSeconds: TTL.info, label: "Categories" });
  return { ...r, categories: (r.data ?? []).map((c: any) => ({ id: c.id, name: String(c.name).trim(), num_tokens: c.num_tokens, market_cap: c.market_cap, avg_price_change: c.avg_price_change })) };
}

/**
 * GET /v3/cryptocurrency/quotes/historical, interval=daily, the full 12-month window the Startup plan allows (finding #1).
 * Each 00:00 UTC snapshot is used as the close of the previous UTC day.
 */
export async function getProWindow(id: number) {
  const now = Date.now();
  // Align to the day so the URL (and therefore the cache key) is stable for a whole UTC day.
  const end = Math.floor(now / DAY) * DAY;
  const start = end - 363 * DAY;
  const r = await cmcGet<any>("/v3/cryptocurrency/quotes/historical", {
    id, time_start: new Date(start).toISOString(), time_end: new Date(end).toISOString(), interval: "daily", convert: "USD",
  }, { ttlSeconds: TTL.history, label: "Daily price history (12-month window)" });
  const quotes: any[] = r.data?.[String(id)]?.quotes ?? (r.data?.quotes ?? []);
  const points: DailyPoint[] = [];
  for (const q of quotes) {
    const ts = Date.parse(q.timestamp);
    if (new Date(ts).getUTCHours() !== 0) continue;
    const price = q.quote?.USD?.price ?? (Array.isArray(q.quote) ? q.quote[0]?.price : undefined);
    if (typeof price === "number" && price > 0) points.push([new Date(ts - DAY).toISOString().slice(0, 10), price, "p"]);
  }
  return { ...r, points };
}

/** History = committed archive (curated coins) merged with the live Pro window. Pro values win on overlapping days. */
export async function getHistory(id: number) {
  const pro = await getProWindow(id);
  const archive = loadArchive(id);
  const map = new Map<string, DailyPoint>();
  for (const p of archive?.points ?? []) map.set(p[0], p as DailyPoint);
  for (const p of pro.points) map.set(p[0], p);
  const points = [...map.values()].sort((a, b) => a[0].localeCompare(b[0]));
  return { points, pro, archive: archive ? { generated_at: archive.generated_at, pro_refreshed_at: archive.pro_refreshed_at, webDays: archive.points.filter((p) => p[2] === "w").length, first: archive.points[0]?.[0] } : null };
}

/** GET /v2/tools/price-conversion — amount from a coin or fiat id into one target (symbol for fiat, convert_id for coins). */
export async function convert(amount: number, fromId: number, to: { symbol?: string; id?: number }) {
  const params: Record<string, string | number> = { amount, id: fromId };
  if (to.id) params.convert_id = to.id; else params.convert = to.symbol!;
  const r = await cmcGet<any>("/v2/tools/price-conversion", params, { ttlSeconds: TTL.convert, label: "Price conversion" });
  const q = r.data?.quote ? (Object.values(r.data.quote)[0] as any) : null;
  return { ...r, result: q?.price as number | undefined, lastUpdated: q?.last_updated as string | undefined };
}

export async function getKeyInfo() {
  return cmcGet<any>("/v1/key/info", {}, { ttlSeconds: TTL.key, label: "API key plan and credits" });
}
export async function getFearGreed() {
  return cmcGet<any>("/v3/fear-and-greed/latest", {}, { ttlSeconds: TTL.global, label: "Fear & Greed (latest)", keyless: true, fallbackTtlSeconds: TTL.fallback });
}
/** GET /v1/global-metrics/quotes/latest — one convert per call on Startup (same 400 as quotes/listings). */
export async function getGlobalMetrics(convert: "USD" | "IDR") {
  return cmcGet<any>("/v1/global-metrics/quotes/latest", { convert }, { ttlSeconds: TTL.global, label: `Global market metrics in ${convert}`, keyless: true, fallbackTtlSeconds: TTL.fallback });
}
/** GET /v3/cryptocurrency/listings/latest — data is an array and quote is an array (same v3 shape as quotes/latest). */
export async function getListings(convert: "USD" | "IDR", limit = 8) {
  return cmcGet<any[]>("/v3/cryptocurrency/listings/latest", { convert, limit }, { ttlSeconds: TTL.global, label: `Top listings in ${convert}`, keyless: true, fallbackTtlSeconds: TTL.fallback });
}

/** GET /v3/cryptocurrency/listings/latest?limit=200 — the page the Market Movers section ranks (the gainers/losers endpoint is 403 on this key). */
export async function getMoversListings(convert: "USD" | "IDR") {
  // USD refreshes every 2 min (it also feeds the live top 10 and coin-page quotes), IDR every 5 min.
  return cmcGet<any[]>("/v3/cryptocurrency/listings/latest", { convert, limit: 200 }, { ttlSeconds: convert === "USD" ? 120 : TTL.global, label: `Top 200 listings in ${convert} (market movers)`, keyless: true, fallbackTtlSeconds: TTL.fallback });
}

/** GET /v1/dex/security/detail?platformName=&address= (address must be lowercase; Startup, 1 credit). */
export async function getDexSecurity(platformName: string, address: string) {
  return cmcGet<any[]>("/v1/dex/security/detail", { platformName, address: address.toLowerCase() }, { ttlSeconds: 3600, label: "DEX token security" });
}
/** GET /v1/dex/search — used for lookalike warnings (other tokens CMC returns for the same symbol). */
export async function getDexSearch(q: string, limit = 8) {
  return cmcGet<any>("/v1/dex/search", { q, limit }, { ttlSeconds: TTL.global, label: `DEX search (${q})` });
}

/** GET /v1/dex/token?platform=&address= — price, liquidity, volume and top pools. */
export async function getDexToken(platform: string, address: string) {
  return cmcGet<any>("/v1/dex/token", { platform, address: address.toLowerCase() }, { ttlSeconds: TTL.quote, label: "DEX token (price, liquidity, volume)" });
}
/** GET /v1/dex/token/pools?platform=&address= — pairs with chain, pool, liquidity and volume. */
export async function getDexPools(platform: string, address: string, limit = 8) {
  return cmcGet<any>("/v1/dex/token/pools", { platform, address: address.toLowerCase(), limit }, { ttlSeconds: TTL.quote, label: "DEX token pools" });
}

export interface CommunityPost { id: string; author: string; authorHandle?: string; time: string | null; tag: "Bullish" | "Bearish" | null; text: string; likes: number | null; comments: number | null; url: string }
export interface CommunityResult { status: "ok" | "plan" | "error"; posts: CommunityPost[]; receipt: Receipt }

export function normalizePost(p: any): CommunityPost {
  const id = String(p.post_id ?? p.id ?? "");
  const num = (v: any) => (v === undefined || v === null || v === "" ? null : Number(v));
  const sentiment = p.bullish === true || p.sentiment === "BULLISH" || Number(p.sentiment) > 0 ? "Bullish" : p.bullish === false || p.sentiment === "BEARISH" || Number(p.sentiment) < 0 ? "Bearish" : null;
  let time: string | null = null;
  if (p.post_time) { const n = Number(p.post_time); time = new Date(Number.isFinite(n) ? (n < 1e12 ? n * 1000 : n) : Date.parse(p.post_time)).toISOString(); }
  return { id, author: p.owner?.nickname ?? "unknown", time, tag: sentiment, text: String(p.text_content ?? p.textContent ?? "").slice(0, 280), likes: num(p.like_count), comments: num(p.comment_count), url: `https://coinmarketcap.com/community/post/${id}/` };
}

/**
 * GET /v1/content/posts/latest and /v1/content/posts/top (CMC Community).
 * On the Startup plan both answer HTTP 403 / error 1006 (finding #2); we return status "plan" and the UI says so.
 * We do NOT scrape community pages: coinmarketcap.com/robots.txt disallows /community/post/* and /community/coins/*.
 */
export async function getCommunity(id: number, kind: "latest" | "top"): Promise<CommunityResult> {
  const r = await cmcGet<any>(`/v1/content/posts/${kind}`, { id }, { ttlSeconds: TTL.community, label: kind === "latest" ? "Community posts, latest" : "Community posts, top", keyless: false /* keyless answers 1005 (key required), verified 5 Dec 2026 */ });
  // Content endpoints need a key (keyless answers 1005) and the key answers 403 / 1006 on this plan. When the credit guard
  // stops the keyed call, the endpoint is still not on the plan, so the same "not on this plan" note is shown.
  if (isPlanRefusal(r) || r.receipt.errorCode === "BUDGET_GUARD" || r.receipt.errorCode === "NO_KEY") return { status: "plan", posts: [], receipt: r.receipt };
  if (!r.ok) return { status: "error", posts: [], receipt: r.receipt };
  const list: any[] = Array.isArray(r.data) ? r.data : r.data?.list ?? [];
  return { status: "ok", posts: list.map(normalizePost).filter((p) => p.id), receipt: r.receipt };
}

export interface TimelineItem extends CuratedEvent { origin: "curated" | "cmc"; }

/** Events = curated verified events + events read directly from CMC metadata (date added to CMC, launch date). */
export function buildTimeline(id: number, info: CoinInfo | null, firstPoint?: string) {
  const file = loadEvents(id);
  const items: TimelineItem[] = (file?.events ?? []).map((e) => ({ ...e, origin: "curated" as const }));
  const cmcSrc = `https://coinmarketcap.com/currencies/${info?.slug ?? ""}/`;
  if (info?.date_launched) items.push({ origin: "cmc", date: info.date_launched.slice(0, 10), type: "launch", status: "confirmed", source: cmcSrc,
    title: { en: "Launch date (per CMC)", id: "Tanggal peluncuran (menurut CMC)" }, desc: { en: "date_launched field in /v2/cryptocurrency/info.", id: "Kolom date_launched di /v2/cryptocurrency/info." } });
  if (info?.date_added) items.push({ origin: "cmc", date: info.date_added.slice(0, 10), type: "listing", status: "confirmed", source: cmcSrc,
    title: { en: "Added to CoinMarketCap", id: "Masuk CoinMarketCap" }, desc: { en: "date_added field in /v2/cryptocurrency/info.", id: "Kolom date_added di /v2/cryptocurrency/info." } });
  items.sort((a, b) => String(a.date).localeCompare(String(b.date)));
  return { items, upcoming: file?.upcoming ?? [], method: file?.method ?? null, verifiedAt: file?.verified_at ?? null, curated: Boolean(file && (file.events.length || file.upcoming.length)) };
}

/** Block-height countdown for halvings. Tip height comes from a public block explorer (not CMC) and is labelled as such. */
export async function halvingEstimate(e: CuratedEvent) {
  if (!e.target_block || !e.block_seconds) return null;
  let height = e.tip_snapshot?.height ?? null; let at = e.tip_snapshot?.at ?? null; let source = e.tip_snapshot?.source ?? null; let live = false;
  if (e.tip_source) {
    try {
      const ctl = AbortSignal.timeout(4000);
      const res = await fetch(e.tip_source, { signal: ctl, next: { revalidate: 600 } } as RequestInit);
      if (res.ok) { const n = Number((await res.text()).trim()); if (Number.isFinite(n) && n > 0) { height = n; at = new Date().toISOString(); source = e.tip_source; live = true; } }
    } catch { /* fall back to the committed snapshot */ }
  }
  if (height == null || at == null) return null;
  const blocksLeft = e.target_block - height;
  const etaMs = Date.parse(at) + blocksLeft * e.block_seconds * 1000;
  return { height, at, source, live, blocksLeft, eta: new Date(etaMs).toISOString() };
}
