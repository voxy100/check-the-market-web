import { FIATS } from "./convert";
import type { MapRow } from "./data";
import { searchRows } from "./search";

export interface Asset { kind: "fiat" | "coin"; id: number; symbol: string; name: string }
/** Resolves a converter token to a fiat (CMC fiat id) or the highest-ranked active coin with that symbol/name/slug/id. */
export function resolveAsset(rows: MapRow[], token: string): Asset | null {
  const t = token.trim().toUpperCase();
  if (FIATS[t]) return { kind: "fiat", id: FIATS[t].id, symbol: t, name: FIATS[t].name };
  if (t === "RP" || t === "RUPIAH") return { kind: "fiat", id: 2794, symbol: "IDR", name: FIATS.IDR.name };
  const exact = rows.filter((r) => r[2].toUpperCase() === t).sort((a, b) => (a[4] ?? 1e9) - (b[4] ?? 1e9))[0];
  const row = exact ?? (() => { const h = searchRows(rows, token, 1)[0]; return h ? rows.find((r) => r[0] === h.id) : undefined; })();
  return row ? { kind: "coin", id: row[0], symbol: row[2], name: row[1] } : null;
}
