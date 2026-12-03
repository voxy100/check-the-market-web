import { FIATS } from "./convert";
import type { MapRow } from "./data";
import { resolveAsset } from "./resolve";
import { searchRows } from "./search";

/** A converter choice: a fiat (CMC fiat id) or a coin (CMC id). `token` is what goes into the query string. */
export interface PickAsset { kind: "fiat" | "coin"; id: number; symbol: string; name: string; token: string; rank?: number | null }

/** Shown first when the picker opens. Coins by popularity, then fiat (IDR and USD first). */
export const POPULAR_COINS: { id: number; symbol: string; name: string }[] = [
  { id: 1, symbol: "BTC", name: "Bitcoin" },
  { id: 1027, symbol: "ETH", name: "Ethereum" },
  { id: 825, symbol: "USDT", name: "Tether USDt" },
  { id: 1839, symbol: "BNB", name: "BNB" },
  { id: 5426, symbol: "SOL", name: "Solana" },
  { id: 52, symbol: "XRP", name: "XRP" },
  { id: 3408, symbol: "USDC", name: "USDC" },
  { id: 74, symbol: "DOGE", name: "Dogecoin" },
  { id: 2010, symbol: "ADA", name: "Cardano" },
  { id: 1958, symbol: "TRX", name: "TRON" },
];
const FIAT_ORDER = ["IDR", "USD", "SGD", "MYR", "EUR", "JPY"];

export function fiatAssets(): PickAsset[] {
  return FIAT_ORDER.filter((s) => FIATS[s]).map((s) => ({ kind: "fiat", id: FIATS[s].id, symbol: s, name: FIATS[s].name, token: s }));
}
export function popularAssets(): PickAsset[] {
  return [...POPULAR_COINS.map((c) => ({ kind: "coin" as const, ...c, token: c.symbol })), ...fiatAssets().slice(0, 2)];
}

/**
 * The token to put in "2 <token> to <token>". The ticker when it resolves to this very coin; otherwise the slug
 * (so a lower-ranked coin that shares a ticker is not swapped for the bigger one); otherwise the ticker as a last resort.
 */
export function assetToken(rows: MapRow[], row: MapRow): string {
  const [id, , symbol, slug] = row;
  if (resolveAsset(rows, symbol)?.id === id) return symbol;
  if (/^[a-z0-9$.-]+$/i.test(slug) && resolveAsset(rows, slug)?.id === id) return slug;
  return symbol;
}

/** Filters fiat and coins for the picker search: by name, ticker (with or without $) or CMC id, via the committed map. */
export function searchAssets(rows: MapRow[], qRaw: string, limit = 12): PickAsset[] {
  const q = qRaw.trim().replace(/^\$/, "").toLowerCase();
  if (!q) return popularAssets();
  const fiat = fiatAssets().filter((f) => f.symbol.toLowerCase().startsWith(q) || FIATS[f.symbol].name.toLowerCase().includes(q) || (q === "rupiah" && f.symbol === "IDR") || (q === "rp" && f.symbol === "IDR"));
  const byId = new Map(rows.map((r) => [r[0], r]));
  const coins: PickAsset[] = [];
  for (const h of searchRows(rows, q, limit)) {
    const row = byId.get(h.id);
    if (!row) continue;
    coins.push({ kind: "coin", id: row[0], symbol: row[2], name: row[1], token: assetToken(rows, row), rank: row[4] });
  }
  // Matching fiat is few (six at most), so it leads; an exact ticker such as IDR is always first.
  const out = [...fiat.filter((f) => f.symbol.toLowerCase() === q), ...fiat.filter((f) => f.symbol.toLowerCase() !== q), ...coins];
  return out.slice(0, limit);
}
