import "server-only";
import { cmcGet, webGet, type CmcResult, type Receipt } from "./cmc";
import {
  parseTop10, parseAltSeason, parseAltHist, parseCmc20, parseCmc20Hist, parseMcapSeries, parseOpenInterest, sumOpenInterest,
  parseEtf, parseVolmex, type LiveCoin, type McapPoint, type AltSeason, type Cmc20, type OpenInterest, type EtfFlow, type Volmex,
} from "./overview-map";

/**
 * Credit policy (plan: 15,000 credits/month, 50 requests/minute; see /v1/key/info and docs/CREDITS.md).
 * Every call goes to the keyless public API first (0 credits). The Pro key is only a fallback, behind the credit guard
 * (free /v1/key/info check), and the only endpoint that is key-only is derivatives pairs (open interest).
 */
export const LIVE_TTL_SECONDS = 120;         // server cache window for the live top-10 (shared top-200 USD listings snapshot)
export const LIVE_POLL_SECONDS = 60;         // client polling interval (CMC refreshes listings about once a minute)
export const KEY_FALLBACK_TTL_SECONDS = 600; // if keyless fails, the keyed fallback (1 credit) is cached for 10 min

export interface Live { coins: LiveCoin[]; fetchedAt: string; cmcUpdated: string | null; via: "keyless" | "key" | "fixture"; receipt: Receipt }

/** Live top 10 = the first 10 rows of the shared top-200 USD listings snapshot (no separate request; keyless, refreshed every 2 min). */
export async function getTop10(): Promise<(Live) | null> {
  const { getMoversListings } = await import("./coin");
  const r = await getMoversListings("USD");
  const coins = parseTop10(r.data);
  if (!r.ok || !coins.length) return null;
  const top = (r.data as any[]).filter((x) => coins.some((c) => c.id === x?.id));
  const upd = top.map((x) => Date.parse(x?.last_updated ?? "")).filter(Number.isFinite);
  return { coins, fetchedAt: r.receipt.fetchedAt, cmcUpdated: upd.length ? new Date(Math.max(...upd)).toISOString() : null, via: r.receipt.fixture ? "fixture" : r.receipt.keyless ? "keyless" : "key", receipt: r.receipt };
}

export interface Card<T> { data: T | null; receipts: Receipt[]; unavailable: null | "plan" | "error" }
function card<T>(data: T | null, rs: CmcResult<any>[]): Card<T> {
  const refused = rs.some((r) => !r.ok && r.receipt.httpStatus === 403);
  return { data, receipts: rs.map((r) => r.receipt), unavailable: data ? null : refused ? "plan" : "error" };
}

export async function getAltSeason(): Promise<Card<{ now: AltSeason; hist: { t: number; v: number }[] }>> {
  const [a, h] = await Promise.all([
    cmcGet("/v1/altcoin-season-index/latest", {}, { ttlSeconds: 900, label: "Altcoin Season Index (latest)", keyless: true, fallbackTtlSeconds: 3600 }),
    cmcGet("/v1/altcoin-season-index/historical", { timeframe: "30d" }, { ttlSeconds: 3600, label: "Altcoin Season Index (30 days)", keyless: true, fallbackTtlSeconds: 6 * 3600 }),
  ]);
  const now = parseAltSeason(a.data);
  return card(now ? { now, hist: parseAltHist(h.data) } : null, [a, h]);
}

export async function getCmc20(): Promise<Card<{ now: Cmc20; hist: { t: number; v: number }[] }>> {
  const [a, h] = await Promise.all([
    cmcGet("/v3/index/cmc20-latest", {}, { ttlSeconds: 300, label: "CoinMarketCap 20 Index (latest)", keyless: true, fallbackTtlSeconds: 3600 }),
    cmcGet("/v3/index/cmc20-historical", { interval: "daily", count: 10 }, { ttlSeconds: 3600, label: "CoinMarketCap 20 Index (last 10 days)", keyless: true, fallbackTtlSeconds: 6 * 3600 }),
  ]);
  const now = parseCmc20(a.data);
  return card(now ? { now, hist: parseCmc20Hist(h.data) } : null, [a, h]);
}

/** One 365-day daily call, cached 12 h. 30d/90d/1y are slices of it. Keyless public API first (0 credits); keyed it costs 4 credits. */
export async function getMcapHistory(): Promise<Card<McapPoint[]>> {
  const r = await cmcGet("/v1/global-metrics/quotes/historical", { interval: "daily", count: 365 }, { ttlSeconds: 12 * 3600, label: "Global market cap, 365 daily points (market cap chart)" });
  const pts = parseMcapSeries(r.data);
  return card(pts.length > 1 ? pts : null, [r]);
}

/** BTC and ETH derivatives pairs, one call each (1 credit each), cached 2 h. Key-only endpoint (keyless answers 1005), so behind the credit guard. */
export async function getOpenInterest(): Promise<Card<OpenInterest>> {
  const get = (sym: string) => cmcGet("/v5/cryptocurrency/derivatives/market-pairs/list/latest", { crypto_symbol: sym, category: "all", limit: 1000 }, { ttlSeconds: 2 * 3600, label: `${sym} derivatives pairs (open interest)`, keyless: false /* keyless answers 1005, verified 5 Dec 2026 */ });
  const [b, e] = await Promise.all([get("BTC"), get("ETH")]);
  const sum = sumOpenInterest([parseOpenInterest(b.data), parseOpenInterest(e.data)]);
  return card(sum, [b, e]);
}

export async function getEtf(): Promise<Card<EtfFlow>> {
  const r = await webGet("/data-api/v3/etf/overview/netflow/chart?category=all&range=30d", { ttlSeconds: 3 * 3600, label: "Spot crypto ETF net flow, 30 days (BTC + ETH)" });
  return card(parseEtf(r.data), [r]);
}

export async function getVolmex(): Promise<Card<Volmex>> {
  const r = await webGet("/data-api/v4/volmex-implied-volatility/chart", { ttlSeconds: 3600, label: "Volmex implied volatility (BVIV / EVIV)" });
  return card(parseVolmex(r.data), [r]);
}

/** Derived USD→IDR rate from the same snapshot of global market cap in both currencies. null if either is missing. */
export function idrRate(usdCap: number | null, idrCap: number | null): number | null {
  return usdCap && idrCap && usdCap > 0 ? idrCap / usdCap : null;
}

export interface LiveSnapshot { coins: LiveCoin[]; fetchedAt: string; cmcUpdated: string | null; via: Live["via"]; idrRate: number | null; pollSeconds: number }
/** What the browser gets: the top-10 plus a derived USD→IDR rate (market cap in IDR ÷ in USD, from the cached global metrics). */
export async function getLiveSnapshot(): Promise<{ snap: LiveSnapshot; receipt: Receipt } | null> {
  const { getGlobalMetrics } = await import("./coin");
  const { parseGlobalMetrics } = await import("./market");
  const [live, gu, gi] = await Promise.all([getTop10(), getGlobalMetrics("USD"), getGlobalMetrics("IDR")]);
  if (!live) return null;
  const rate = idrRate(parseGlobalMetrics(gu.data, "USD")?.marketCap ?? null, parseGlobalMetrics(gi.data, "IDR")?.marketCap ?? null);
  return { snap: { coins: live.coins, fetchedAt: live.fetchedAt, cmcUpdated: live.cmcUpdated, via: live.via, idrRate: rate, pollSeconds: LIVE_POLL_SECONDS }, receipt: live.receipt };
}
