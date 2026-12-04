import { describe, expect, it } from "vitest";
import { squarify } from "@/lib/treemap";
import { HEAT_CLIP, breadth, changeFor, heatBackground, heatColor, selectHeatRows, tileLabel, weightedChange, wibClock } from "@/lib/heatmap";
import type { Mover } from "@/lib/movers";

const B = { x: 10, y: 20, w: 800, h: 450 };
const items = (vals: number[]) => vals.map((v, i) => ({ value: v, data: i }));

describe("squarify", () => {
  const vals = [500, 300, 120, 90, 60, 40, 22, 11, 7, 3, 1.5, 0.5];
  const tiles = squarify(items(vals), B);
  const total = vals.reduce((a, b) => a + b, 0);

  it("returns one tile per positive item", () => { expect(tiles).toHaveLength(vals.length); });
  it("areas are proportional to values", () => {
    for (const t of tiles) expect((t.w * t.h) / (B.w * B.h)).toBeCloseTo(t.value / total, 6);
  });
  it("tiles fill the bounds exactly and stay inside them", () => {
    expect(tiles.reduce((s, t) => s + t.w * t.h, 0)).toBeCloseTo(B.w * B.h, 4);
    for (const t of tiles) {
      expect(t.x).toBeGreaterThanOrEqual(B.x - 1e-9); expect(t.y).toBeGreaterThanOrEqual(B.y - 1e-9);
      expect(t.x + t.w).toBeLessThanOrEqual(B.x + B.w + 1e-6); expect(t.y + t.h).toBeLessThanOrEqual(B.y + B.h + 1e-6);
      expect(t.w).toBeGreaterThan(0); expect(t.h).toBeGreaterThan(0);
    }
  });
  it("tiles do not overlap", () => {
    for (let i = 0; i < tiles.length; i++) for (let j = i + 1; j < tiles.length; j++) {
      const a = tiles[i], b = tiles[j];
      const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      expect(ox <= 1e-6 || oy <= 1e-6).toBe(true);
    }
  });
  it("keeps data attached and puts the biggest value first", () => {
    expect(tiles[0].value).toBe(500); expect(tiles[0].data).toBe(0);
  });
  it("is deterministic and keeps decent aspect ratios on a realistic spread", () => {
    expect(squarify(items(vals), B)).toEqual(tiles);
    const worstRatio = Math.max(...tiles.slice(0, 6).map((t) => Math.max(t.w / t.h, t.h / t.w)));
    expect(worstRatio).toBeLessThan(4);
  });
  it("handles edge cases", () => {
    expect(squarify([], B)).toEqual([]);
    expect(squarify(items([0, -3, NaN]), B)).toEqual([]);
    expect(squarify(items([5]), { x: 0, y: 0, w: 100, h: 50 })).toEqual([{ x: 0, y: 0, w: 100, h: 50, value: 5, data: 0 }]);
    expect(squarify(items([1, 1]), { x: 0, y: 0, w: 0, h: 50 })).toEqual([]);
    const withBad = squarify(items([4, 0, 4, NaN]), { x: 0, y: 0, w: 80, h: 10 });
    expect(withBad).toHaveLength(2);
    for (const t of withBad) expect(t.w * t.h).toBeCloseTo(400, 6);
  });
  it("works for 200 items in a tall phone-sized box", () => {
    const many = Array.from({ length: 200 }, (_, i) => 1e12 / (i + 1) ** 1.3);
    const box = { x: 0, y: 0, w: 366, h: 770 };
    const t = squarify(items(many), box);
    expect(t).toHaveLength(200);
    expect(t.reduce((s, r) => s + r.w * r.h, 0)).toBeCloseTo(box.w * box.h, 3);
  });
});

describe("heat colour", () => {
  it("maps sign and clips at the scale", () => {
    expect(heatColor(5, 10)).toEqual({ tone: "up", pct: 50 });
    expect(heatColor(-5, 10)).toEqual({ tone: "down", pct: 50 });
    expect(heatColor(10, 10).pct).toBe(100);
    expect(heatColor(250, 10).pct).toBe(100);
    expect(heatColor(-80, 10)).toEqual({ tone: "down", pct: 100 });
  });
  it("treats about zero as flat and missing data as na", () => {
    expect(heatColor(0.01, 10).tone).toBe("flat");
    expect(heatColor(-0.04, 10).tone).toBe("flat");
    expect(heatColor(null, 10).tone).toBe("na");
    expect(heatColor(undefined, 10).tone).toBe("na");
    expect(heatColor(NaN, 10).tone).toBe("na");
  });
  it("is monotonic in magnitude", () => {
    let prev = -1;
    for (const v of [0.1, 0.5, 1, 2, 4, 8, 10, 30]) { const p = heatColor(v, 10).pct; expect(p).toBeGreaterThanOrEqual(prev); prev = p; }
  });
  it("builds theme-aware CSS", () => {
    expect(heatBackground(heatColor(10, 10))).toBe("color-mix(in srgb, var(--hm-up) 100%, var(--hm-flat))");
    expect(heatBackground(heatColor(-10, 10))).toContain("var(--hm-down)");
    expect(heatBackground(heatColor(0.3, 10))).toMatch(/var\(--hm-up\) 2\d%/);
    expect(heatBackground({ tone: "flat", pct: 0 })).toBe("var(--hm-flat)");
    expect(heatBackground({ tone: "na", pct: 0 })).toBe("var(--hm-na)");
  });
  it("has a tighter clip for shorter windows", () => {
    expect(HEAT_CLIP["1h"]).toBeLessThan(HEAT_CLIP["24h"]); expect(HEAT_CLIP["24h"]).toBeLessThan(HEAT_CLIP["7d"]);
  });
});

describe("tile labels", () => {
  it("hides labels on tiny tiles and shows both on big ones", () => {
    expect(tileLabel(12, 12, "BTC")).toMatchObject({ symbol: false, change: false });
    expect(tileLabel(40, 22, "BTC").change).toBe(false);
    expect(tileLabel(300, 200, "BTC")).toMatchObject({ symbol: true, change: true });
  });
  it("keeps the font between 10 and 28 px", () => {
    const f = tileLabel(900, 600, "BTC").fontSize; expect(f).toBeLessThanOrEqual(28);
    expect(tileLabel(60, 40, "DOGEWIFHAT").fontSize).toBeGreaterThanOrEqual(10);
  });
  it("does not label a long symbol in a narrow tile", () => { expect(tileLabel(30, 60, "DOGEWIFHAT").symbol).toBe(false); });
});

const mv = (id: number, cap: number | null, c24: number | null, stable = false, extra: Partial<Mover> = {}): Mover => ({
  id, name: `C${id}`, symbol: `S${id}`, slug: `c${id}`, rank: id, priceUsd: 1, priceIdr: 16000, volumeUsd: 1e7, volumeIdr: null, marketCapUsd: cap,
  change1h: 0.1, change24h: c24, change7d: -2, stable, ...extra,
});

describe("heatmap data helpers", () => {
  const rows = [mv(1, 1000, 2), mv(2, 500, -4), mv(3, 300, 0, true), mv(4, null, 5), mv(5, 100, null), mv(6, 50, 1)];
  it("takes the top N by market cap, drops unsized coins, optionally drops stablecoins", () => {
    expect(selectHeatRows(rows, 100, false).map((r) => r.m.id)).toEqual([1, 2, 3, 5, 6]);
    expect(selectHeatRows(rows, 100, true).map((r) => r.m.id)).toEqual([1, 2, 5, 6]);
    expect(selectHeatRows(rows, 2, false).map((r) => r.m.id)).toEqual([1, 2]);
    expect(selectHeatRows(rows, 3, true).map((r) => r.m.id)).toEqual([1, 2]);
  });
  it("reads the right change field per window", () => {
    expect(changeFor(rows[0], "1h")).toBe(0.1); expect(changeFor(rows[0], "24h")).toBe(2); expect(changeFor(rows[0], "7d")).toBe(-2);
  });
  it("computes a cap-weighted change and breadth, skipping missing values", () => {
    const sel = selectHeatRows(rows, 100, false);
    // (2*1000 + -4*500 + 0*300 + 1*50) / (1000+500+300+50) ; coin 5 has no 24h change and is skipped
    expect(weightedChange(sel, "24h")).toBeCloseTo((2000 - 2000 + 0 + 50) / 1850, 8);
    expect(breadth(sel, "24h")).toEqual({ up: 2, down: 1, flat: 1 });
    expect(weightedChange([], "24h")).toBeNull();
  });
  it("formats the update clock in WIB", () => {
    expect(wibClock("2026-12-04T15:05:00.000Z")).toBe("22:05");
    expect(wibClock("2026-12-04T17:30:00Z")).toBe("00:30");
    expect(wibClock(null)).toBeNull(); expect(wibClock("nope")).toBeNull();
  });
});
