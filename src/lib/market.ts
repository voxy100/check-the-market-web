import type { Lang } from "./format";

/** Pull a convert quote out of either a v3 array or a v1/v2 object. */
export function pickQuote(row: any, symbol: string): any | null {
  if (!row) return null;
  const q = row.quote;
  if (Array.isArray(q)) return q.find((x: any) => x.symbol === symbol) ?? q[0] ?? null;
  if (q && typeof q === "object") return q[symbol] ?? Object.values(q)[0] ?? null;
  return null;
}

export interface GlobalMetrics {
  marketCap: number | null;
  volume24h: number | null;
  marketCapChange24h: number | null;
  volumeChange24h: number | null;
  lastUpdated: string | null;
}

export function parseGlobalMetrics(data: any, convert: "USD" | "IDR"): (GlobalMetrics & {
  btcDominance: number | null;
  ethDominance: number | null;
  btcDominanceChange24h: number | null;
  ethDominanceChange24h: number | null;
  activeCryptos: number | null;
  /** CMC `active_exchanges`. There is no DEX-pair total on this payload (see tests). */
  activeExchanges: number | null;
}) | null {
  if (!data || typeof data !== "object") return null;
  const q = pickQuote(data, convert);
  const num = (v: any) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const marketCap = num(q?.total_market_cap);
  const volume24h = num(q?.total_volume_24h);
  // Dominance lives at the top level, not inside the convert quote.
  const btcDominance = num(data.btc_dominance);
  const ethDominance = num(data.eth_dominance);
  if (marketCap == null && volume24h == null && btcDominance == null) return null;
  return {
    marketCap,
    volume24h,
    marketCapChange24h: num(q?.total_market_cap_yesterday_percentage_change),
    volumeChange24h: num(q?.total_volume_24h_yesterday_percentage_change),
    lastUpdated: q?.last_updated ?? data.last_updated ?? null,
    btcDominance,
    ethDominance,
    btcDominanceChange24h: num(data.btc_dominance_24h_percentage_change),
    ethDominanceChange24h: num(data.eth_dominance_24h_percentage_change),
    activeCryptos: num(data.active_cryptocurrencies),
    activeExchanges: num(data.active_exchanges),
  };
}

export interface FearGreed {
  value: number;
  classification: string;
  updated: string | null;
}

export function parseFearGreed(data: any): FearGreed | null {
  if (!data || typeof data !== "object") return null;
  const value = Number(data.value);
  const classification = typeof data.value_classification === "string" ? data.value_classification.trim() : "";
  if (!Number.isFinite(value) || !classification) return null;
  return { value, classification, updated: data.update_time ?? data.timestamp ?? null };
}

/** Translate CMC's English F&G labels; unknown labels are shown as returned. */
export function fearGreedLabel(classification: string, lang: Lang): string {
  const key = classification.trim().toLowerCase();
  const map: Record<string, { en: string; id: string }> = {
    "extreme fear": { en: "Extreme fear", id: "Ketakutan ekstrem" },
    fear: { en: "Fear", id: "Ketakutan" },
    neutral: { en: "Neutral", id: "Netral" },
    greed: { en: "Greed", id: "Keserakahan" },
    "extreme greed": { en: "Extreme greed", id: "Keserakahan ekstrem" },
  };
  return map[key]?.[lang] ?? classification;
}

export interface TopCoin {
  id: number;
  name: string;
  symbol: string;
  slug: string;
  rank: number | null;
  priceUsd: number | null;
  priceIdr: number | null;
  change24h: number | null;
}

export function parseListings(usdData: any, idrData: any): TopCoin[] {
  const usdRows: any[] = Array.isArray(usdData) ? usdData : [];
  const idrById = new Map<number, any>();
  for (const row of Array.isArray(idrData) ? idrData : []) {
    if (row && typeof row.id === "number") idrById.set(row.id, row);
  }
  const out: TopCoin[] = [];
  for (const row of usdRows) {
    if (!row || typeof row.id !== "number") continue;
    const uq = pickQuote(row, "USD");
    const iq = pickQuote(idrById.get(row.id), "IDR");
    const change = typeof uq?.percent_change_24h === "number" ? uq.percent_change_24h : null;
    out.push({
      id: row.id,
      name: String(row.name ?? ""),
      symbol: String(row.symbol ?? ""),
      slug: String(row.slug ?? row.id),
      rank: typeof row.cmc_rank === "number" ? row.cmc_rank : null,
      priceUsd: typeof uq?.price === "number" ? uq.price : null,
      priceIdr: typeof iq?.price === "number" ? iq.price : null,
      change24h: change,
    });
  }
  return out;
}
