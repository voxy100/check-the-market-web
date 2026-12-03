import { pickQuote } from "./market";

export type MoverWindow = "24h" | "7d";
export interface Mover {
  id: number; name: string; symbol: string; slug: string; rank: number | null;
  priceUsd: number | null; priceIdr: number | null;
  volumeUsd: number | null; volumeIdr: number | null; marketCapUsd: number | null;
  change1h: number | null; change24h: number | null; change7d: number | null;
  /** CMC tags it as a stablecoin, or it sits at about $1 and barely moves (a peg wobble is not a "mover"). */
  stable: boolean;
}
export const MOVERS_LIMIT = 200;
export const MIN_VOLUME_USD = 1_000_000;
export const MIN_MARKET_CAP_USD = 10_000_000;

/** Pegged coins that barely move. Used when CMC tags are missing; a 0.01% wobble on a $1 coin is not news. */
export function looksPegged(price: number | null, c24: number | null, c7: number | null): boolean {
  return price != null && price >= 0.97 && price <= 1.03 && Math.abs(c24 ?? 0) < 1 && Math.abs(c7 ?? 0) < 2;
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Joins the USD and IDR listings (one convert per request on this key) into one row per coin. */
export function parseMovers(usdData: unknown, idrData: unknown): Mover[] {
  const idr = new Map<number, any>();
  for (const r of Array.isArray(idrData) ? idrData : []) if (r && typeof r.id === "number") idr.set(r.id, r);
  const out: Mover[] = [];
  for (const r of Array.isArray(usdData) ? usdData : []) {
    if (!r || typeof r.id !== "number") continue;
    const u = pickQuote(r, "USD");
    const i = pickQuote(idr.get(r.id), "IDR");
    out.push({
      id: r.id, name: String(r.name ?? ""), symbol: String(r.symbol ?? ""), slug: String(r.slug ?? r.id), rank: num(r.cmc_rank),
      priceUsd: num(u?.price), priceIdr: num(i?.price), volumeUsd: num(u?.volume_24h), volumeIdr: num(i?.volume_24h), marketCapUsd: num(u?.market_cap),
      change1h: num(u?.percent_change_1h), change24h: num(u?.percent_change_24h), change7d: num(u?.percent_change_7d),
      stable: (Array.isArray(r.tags) && r.tags.some((t: unknown) => typeof t === "string" && /stablecoin/.test(t))) || looksPegged(num(u?.price), num(u?.percent_change_24h), num(u?.percent_change_7d)),
    });
  }
  return out;
}

/**
 * Top gainers or losers from a listings page. Coins with tiny volume or market cap are dropped (those swings are noise),
 * stablecoins are skipped, gainers must be up and losers must be down, ties go to the larger coin.
 */
export function rankMovers(rows: Mover[], window: MoverWindow, dir: "gainers" | "losers", opts: { limit?: number; minVolumeUsd?: number; minMarketCapUsd?: number } = {}): Mover[] {
  const { limit = 10, minVolumeUsd = MIN_VOLUME_USD, minMarketCapUsd = MIN_MARKET_CAP_USD } = opts;
  const key = window === "24h" ? "change24h" : "change7d";
  const sign = dir === "gainers" ? 1 : -1;
  return rows
    .filter((r) => !r.stable && r[key] != null && sign * (r[key] as number) > 0 && (r.volumeUsd ?? 0) >= minVolumeUsd && (r.marketCapUsd ?? 0) >= minMarketCapUsd)
    .sort((a, b) => sign * ((b[key] as number) - (a[key] as number)) || (a.rank ?? 1e9) - (b.rank ?? 1e9))
    .slice(0, limit);
}

export interface MoversView { gainers: Mover[]; losers: Mover[] }
/** Top 7 gainers and losers, always ranked by 24h change. */
export function buildMoversView(rows: Mover[], limit = 7): MoversView {
  return {
    gainers: rankMovers(rows, "24h", "gainers", { limit }),
    losers: rankMovers(rows, "24h", "losers", { limit }),
  };
}
