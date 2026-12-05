import { describe, it, expect } from "vitest";
import { loadArchive } from "@/lib/data";
import {
  buildShareChart, chartFitsInBox, evenSample, rasterizeShareChart,
  shareCardLayout, shareChartSvg, windowDays, windowLabel, SHARE_CARD,
} from "@/lib/share-chart";

describe("share card layout", () => {
  it("gives the chart a large right-column box, much bigger than the old ~380×190", () => {
    const l = shareCardLayout();
    // Widened from 564px by 100px; tiles stay in the same right column under the chart.
    expect(l.chartW).toBe(664);
    expect(l.chartW).toBe(l.contentW - SHARE_CARD.leftW - SHARE_CARD.colGap);
    expect(SHARE_CARD.leftW + SHARE_CARD.colGap + l.chartW).toBe(l.contentW);
    expect(l.chartX).toBe(SHARE_CARD.padX + SHARE_CARD.leftW + SHARE_CARD.colGap);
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

describe("bundled Inter labels (no system font)", () => {
  const btc = loadArchive(1)!.points.filter((p) => p[1] > 0).slice(-180).map((p) => p[1]);

  it("emits SVG paths instead of <text>, and keeps a readable <title>", () => {
    const m = buildShareChart(btc, { days: 180 });
    const svg = shareChartSvg(m);
    expect(svg).not.toMatch(/<text[\s>]/);
    expect(svg).toContain("<path d=");
    expect(svg).toContain("Price (180 days)");
    expect(shareChartSvg(buildShareChart([], {}))).toContain("Not enough price history");
  });

  it("rasterizes glyph ink for title, range and price labels, with no tofu boxes", async () => {
    const m = buildShareChart(btc, { days: 180 });
    const buf = await rasterizeShareChart(m);
    const { default: sharp } = await import("sharp");
    const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    expect(findTofuBoxes(data, info)).toEqual([]);
    const titleInk = countInk(data, info, SHARE_CARD.muted, { x: 10, y: 8, w: 280, h: 30 }, 56);
    expect(titleInk).toBeGreaterThan(120);
    if (m.rangeLabel) {
      const rangeInk = countInk(data, info, m.color, { x: info.width - 160, y: 8, w: 144, h: 30 }, 56);
      expect(rangeInk).toBeGreaterThan(40);
    }
    for (const l of m.labels) {
      const tw = Math.max(40, l.text.length * 8);
      const box = {
        x: Math.max(0, Math.round(l.anchor === "end" ? l.x - tw : l.anchor === "start" ? l.x : l.x - tw / 2) - 4),
        y: Math.max(0, Math.round(l.y - 16)),
        w: Math.round(tw + 8),
        h: 22,
      };
      const ink = countInk(data, info, l.fill, box, 56);
      expect(ink, `${l.kind} ${l.text}`).toBeGreaterThan(20);
    }
  }, 15000);

  it("still has label ink when fontconfig can see no system fonts", async () => {
    const { spawnSync } = await import("node:child_process");
    const { mkdtempSync, writeFileSync, readFileSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const { pathToFileURL } = await import("node:url");
    const dir = mkdtempSync(join(tmpdir(), "ctm-nofont-"));
    const conf = join(dir, "fonts.conf");
    writeFileSync(conf, `<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "fonts.dtd">
<fontconfig>
  <dir>${dir}/empty-fonts</dir>
  <cachedir>${dir}/fc-cache</cachedir>
</fontconfig>
`);
    const m = buildShareChart(btc, { days: 180 });
    const svg = shareChartSvg(m);
    const svgPath = join(dir, "chart.svg");
    const outPng = join(dir, "chart.png");
    writeFileSync(svgPath, svg);
    const runner = join(dir, "raster.mjs");
    const sharpHref = pathToFileURL(join(process.cwd(), "node_modules/sharp/dist/index.mjs")).href;
    writeFileSync(runner, [
      `import sharp from ${JSON.stringify(sharpHref)};`,
      `import { readFileSync, writeFileSync } from "node:fs";`,
      `const svg = readFileSync(${JSON.stringify(svgPath)});`,
      `const buf = await sharp(svg, { density: 144 }).resize(${m.width}, ${m.height}).png().toBuffer();`,
      `writeFileSync(${JSON.stringify(outPng)}, buf);`,
    ].join("\n"));
    const r = spawnSync(process.execPath, [runner], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        FONTCONFIG_FILE: conf,
        FONTCONFIG_PATH: dir,
        HOME: dir,
      },
      encoding: "utf8",
    });
    expect(r.status, r.stderr || r.stdout).toBe(0);
    const buf = readFileSync(outPng);
    const { default: sharp } = await import("sharp");
    const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    expect(findTofuBoxes(data, info)).toEqual([]);
    expect(countInk(data, info, SHARE_CARD.muted, { x: 10, y: 8, w: 280, h: 30 }, 56)).toBeGreaterThan(120);
  }, 20000);
});

function countInk(
  data: Buffer, info: { width: number; channels: number },
  color: string, box: { x: number; y: number; w: number; h: number }, tol: number,
) {
  const [r2, g2, b2] = hex(color);
  let n = 0;
  const x1 = Math.min(info.width, box.x + box.w);
  for (let y = box.y; y < box.y + box.h; y++) {
    for (let x = box.x; x < x1; x++) {
      const i = (y * info.width + x) * info.channels;
      if (close(data[i], data[i + 1], data[i + 2], r2, g2, b2, tol) && data[i + 3] > 80) n++;
    }
  }
  return n;
}

/** Near-white solid rectangles (.notdef tofu) on the dark chart background. */
function findTofuBoxes(data: Buffer, info: { width: number; height: number; channels: number }) {
  const light = (x: number, y: number) => {
    const i = (y * info.width + x) * info.channels;
    return data[i + 3] > 200 && data[i] > 210 && data[i + 1] > 210 && data[i + 2] > 210;
  };
  const hits: { x: number; y: number; w: number; h: number }[] = [];
  for (let y = 0; y < info.height - 10; y++) {
    for (let x = 0; x < info.width - 8; x++) {
      if (!light(x, y)) continue;
      let w = 0;
      while (x + w < info.width && light(x + w, y)) w++;
      if (w < 8) { x += Math.max(0, w - 1); continue; }
      let h = 1, ok = true;
      while (y + h < info.height && ok) {
        for (let xx = x; xx < x + w; xx++) {
          if (!light(xx, y + h)) { ok = false; break; }
        }
        if (ok) h++;
      }
      if (h >= 10) hits.push({ x, y, w, h });
      x += w;
    }
    if (hits.length > 4) break;
  }
  return hits;
}
