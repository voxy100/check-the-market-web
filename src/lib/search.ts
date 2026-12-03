import type { MapRow } from "./data";

export interface SearchHit { id: number; name: string; symbol: string; slug: string; rank: number | null; platform: string | null; score: number }

/** Ranks CMC map rows for a query: exact symbol / id / slug first, then prefix, then substring; ties by CMC rank. */
export function searchRows(rows: MapRow[], qRaw: string, limit = 8): SearchHit[] {
  const q = qRaw.trim().replace(/^\$/, "").toLowerCase();
  if (!q) return [];
  const asId = /^\d+$/.test(q) ? Number(q) : null;
  const hits: SearchHit[] = [];
  for (const [id, name, symbol, slug, rank, platform] of rows) {
    const s = symbol.toLowerCase(), n = name.toLowerCase();
    let score = 0;
    if (asId !== null && id === asId) score = 1000;
    else if (s === q) score = 900;
    else if (slug === q || n === q) score = 850;
    else if (s.startsWith(q)) score = 600;
    else if (n.startsWith(q)) score = 550;
    else if (n.includes(q) || slug.includes(q)) score = 300;
    if (!score) continue;
    const r = rank ?? 99999;
    score -= Math.min(r, 99999) / 100000; // prefer higher CMC rank among equals
    hits.push({ id, name, symbol, slug, rank, platform, score });
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, limit);
}

/** Resolves a route segment ("1", "bitcoin", "btc") to one map row. */
export function resolveCoin(rows: MapRow[], seg: string): MapRow | null {
  let q: string;
  try { q = decodeURIComponent(seg).toLowerCase(); } catch { return null; } // malformed %-escape: treat as unknown coin
  if (/^\d+$/.test(q)) return rows.find((r) => r[0] === Number(q)) ?? null;
  return rows.find((r) => r[3] === q) ?? searchRows(rows, q, 1).map((h) => rows.find((r) => r[0] === h.id)!)[0] ?? null;
}
