import type { Mover } from "./movers";

export type HeatWindow = "1h" | "24h" | "7d";
export const HEAT_WINDOWS: HeatWindow[] = ["1h", "24h", "7d"];
export const HEAT_COUNTS = [50, 100, 200] as const;
export type HeatCount = (typeof HEAT_COUNTS)[number];

/** Colour scale is clipped at this many percent either way (a +40% day is as green as +10%). Shorter windows move less, so they clip tighter. */
export const HEAT_CLIP: Record<HeatWindow, number> = { "1h": 3, "24h": 10, "7d": 20 };

export function changeFor(m: Mover, w: HeatWindow): number | null {
  return w === "1h" ? m.change1h : w === "24h" ? m.change24h : m.change7d;
}

export interface HeatColor {
  /** "na" = CMC sent no number for this window, "flat" = under 0.05% either way (shown neutral). */
  tone: "up" | "down" | "flat" | "na";
  /** 0..100: how far toward full green or red (100 = at or beyond the clip). */
  pct: number;
}

export function heatColor(change: number | null | undefined, clip: number): HeatColor {
  if (change == null || !Number.isFinite(change)) return { tone: "na", pct: 0 };
  if (Math.abs(change) < 0.05) return { tone: "flat", pct: 0 };
  const pct = Math.round(Math.min(1, Math.abs(change) / clip) * 100);
  return { tone: change > 0 ? "up" : "down", pct };
}

/** CSS background for a tile. The three colours are CSS variables, so it follows the dark/light theme. */
export function heatBackground(c: HeatColor): string {
  if (c.tone === "na") return "var(--hm-na)";
  if (c.tone === "flat") return "var(--hm-flat)";
  // keep a floor of 18% so even a +0.3% tile is visibly green or red, not grey
  const p = Math.round(18 + c.pct * 0.82);
  return `color-mix(in srgb, var(${c.tone === "up" ? "--hm-up" : "--hm-down"}) ${p}%, var(--hm-flat))`;
}

export interface TileLabel { symbol: boolean; change: boolean; fontSize: number }

/** What fits in a tile of w x h pixels. Tiny tiles show nothing (the tooltip and click still work). */
export function tileLabel(w: number, h: number, symbol: string): TileLabel {
  const chars = Math.max(2, symbol.length);
  const fit = Math.min((w - 8) / (chars * 0.66), (h - 6) / 1.5);
  const fontSize = Math.max(10, Math.min(28, Math.floor(fit)));
  const showSymbol = w >= 26 && h >= 18 && fit >= 9.5;
  const showChange = showSymbol && h >= Math.max(36, fontSize * 2.3 + 6) && w >= 44;
  return { symbol: showSymbol, change: showChange, fontSize };
}

export interface HeatRow { m: Mover; value: number }

/**
 * Rows for the treemap: the first `count` coins by market cap (the listings page is already ordered that way),
 * minus stablecoins when asked. Coins without a market cap cannot be sized and are dropped.
 */
export function selectHeatRows(movers: Mover[], count: number, excludeStable: boolean): HeatRow[] {
  const sized = movers
    .filter((m) => m.marketCapUsd != null && m.marketCapUsd > 0)
    .sort((a, b) => (b.marketCapUsd as number) - (a.marketCapUsd as number))
    .slice(0, count);
  return sized.filter((m) => !(excludeStable && m.stable)).map((m) => ({ m, value: m.marketCapUsd as number }));
}

/** Market-cap-weighted average change of the shown coins (derived, labelled as such on the page). */
export function weightedChange(rows: HeatRow[], w: HeatWindow): number | null {
  let sum = 0, cap = 0;
  for (const r of rows) {
    const c = changeFor(r.m, w);
    if (c == null) continue;
    sum += c * r.value; cap += r.value;
  }
  return cap > 0 ? sum / cap : null;
}

export function breadth(rows: HeatRow[], w: HeatWindow): { up: number; down: number; flat: number } {
  let up = 0, down = 0, flat = 0;
  for (const r of rows) {
    const c = changeFor(r.m, w);
    if (c == null) continue;
    if (c > 0.05) up++; else if (c < -0.05) down++; else flat++;
  }
  return { up, down, flat };
}

/** "Updated 22:05 WIB" clock from an ISO timestamp, always Asia/Jakarta. */
export function wibClock(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Jakarta" }).format(d);
}
