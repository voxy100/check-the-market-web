import { describe, it, expect } from "vitest";
import { loadArchive } from "@/lib/data";
import {
  buildShareChart, chartFitsInBox, evenSample, rasterizeShareChart,
  shareCardLayout, shareChartSvg, windowDays, windowLabel, SHARE_CARD,
} from "@/lib/share-chart";

describe("share card layout", () => {
  it("gives the chart a large right-column box, much bigger than the old ~380×190", () => {
    const l = shareCardLayout();
    expect(l.chartW).toBeGreaterThanOrEqual(500);
    expect(l.chartH).toBeGreaterThanOrEqual(360);
    expect(l.chartH / l.mainH).toBeGreaterThan(0.7);
    expect(l.chartX + l.chartW).toBeLessThanOrEqual(SHARE_CARD.width - SHARE_CARD.padX);
    expect(l.chartY + l.chartH + SHARE_CARD.tilesGap + SHARE_CARD.tilesH).toBeLessThanOrEqual(l.mainBottom + 0.5);
  });
});

describe("evenSample / window", () => {
  it("keeps the first and last values and the requested length", () => {
    const src = Array.from({ length: 180 }, (_, i) => i + 1);
    const s = evenSample(src, 80);
    expect(s).toHaveLength(80);
    expect(s[0]).toBe(1);
    expect(s[s.length - 1]).toBe(180);
  });
  it("counts inclusive UTC days", () => {
    expect(windowDays("2026-01-01", "2026-01-01")).toBe(1);
    expect(windowDays("2026-01-01", "2026-06-29")).toBe(180);
  });
  it("labels the actual window", () => {
    expect(windowLabel(42, "en")).toBe("Price (42 days)");
    expect(windowLabel(0, "id")).toBe("Harga");
  });
});

describe("buildShareChart geometry", () => {
  const btc = loadArchive(1)!.points.filter((p) => p[1] > 0).slice(-180).map((p) => p[1]);

  it("keeps every BTC vertex, stroke and dot inside the rounded box", () => {
    const m = buildShareChart(btc, { days: 180 });
    expect(m.empty).toBe(false);
    expect(m.points.length).toBeGreaterThan(20);
    const fit = chartFitsInBox(m);
    expect(fit.offenders).toEqual([]);
    expect(fit.ok).toBe(true);
    // line uses the inner plot, not the full box
    const xs = m.points.map((p) => p.x);
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(m.plot.x + SHARE_CARD.plotMargin.left - 0.01);
    expect(Math.max(...xs)).toBeLessThanOrEqual(m.plot.x + m.plot.w - SHARE_CARD.plotMargin.right + 0.01);
  });

  it("colours the line by the plotted range, not by 24h", () => {
    const up = buildShareChart([10, 11, 12, 20], { days: 4 });
    const down = buildShareChart([20, 18, 12, 10], { days: 4 });
    expect(up.up).toBe(true);
    expect(up.color).toBe(SHARE_CARD.up);
    expect(down.up).toBe(false);
    expect(down.color).toBe(SHARE_CARD.down);
  });

  it("handles short, flat, single-point and empty series without leaving the box", () => {
    const short = buildShareChart([1.1, 1.2, 0.9, 1.05], { days: 4 });
    const flat = buildShareChart([5, 5, 5, 5, 5], { days: 5 });
    const one = buildShareChart([3.14], { days: 1 });
    const empty = buildShareChart([], {});
    expect(short.empty).toBe(false);
    expect(short.points).toHaveLength(4);
    expect(chartFitsInBox(short).ok).toBe(true);
    expect(flat.flat).toBe(true);
    expect(flat.points.every((p) => Math.abs(p.y - flat.points[0].y) < 0.01)).toBe(true);
    expect(chartFitsInBox(flat).ok).toBe(true);
    expect(one.points).toHaveLength(1);
    expect(chartFitsInBox(one).ok).toBe(true);
    expect(empty.empty).toBe(true);
    expect(empty.linePath).toBe("");
    expect(shareChartSvg(empty)).toContain("Not enough price history");
  });

  it("rasterizes a BTC chart with no line-coloured pixels outside the rounded box", async () => {
    const m = buildShareChart(btc, { days: 180 });
    const buf = await rasterizeShareChart(m);
    expect(buf.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    const { default: sharp } = await import("sharp");
    const { data, info } = await sharp(buf).raw().toBuffer({ resolveWithObject: true });
    expect(info.width).toBe(m.width);
    expect(info.height).toBe(m.height);
    const [lr, lg, lb] = hex(m.color);
    const outside: number[] = [];
    // The box is a rounded 20px rect. Check a 12px band around the outside.
    for (let y = 0; y < info.height; y++) {
      for (let x = 0; x < info.width; x++) {
        if (insideRoundRect(x, y, info.width, info.height, 20)) continue;
        const i = (y * info.width + x) * info.channels;
        if (close(data[i], data[i + 1], data[i + 2], lr, lg, lb, 48) && data[i + 3] > 80) {
          outside.push(x, y);
          if (outside.length > 8) break;
        }
      }
      if (outside.length > 8) break;
    }
    expect(outside).toEqual([]);
  }, 15000);
});

function hex(c: string): [number, number, number] {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function close(r: number, g: number, b: number, r2: number, g2: number, b2: number, tol: number) {
  return Math.abs(r - r2) <= tol && Math.abs(g - g2) <= tol && Math.abs(b - b2) <= tol;
}
function insideRoundRect(x: number, y: number, w: number, h: number, r: number) {
  // inset by 1px so antialiased edge pixels of the box itself are ignored
  const inset = 1;
  const x0 = inset, y0 = inset, x1 = w - 1 - inset, y1 = h - 1 - inset;
  const rr = Math.max(0, r - inset);
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = x < x0 + rr ? x0 + rr : x > x1 - rr ? x1 - rr : null;
  const cy = y < y0 + rr ? y0 + rr : y > y1 - rr ? y1 - rr : null;
  if (cx == null || cy == null) return true;
  const dx = x - cx, dy = y - cy;
  return dx * dx + dy * dy <= (rr + 0.5) * (rr + 0.5);
}
