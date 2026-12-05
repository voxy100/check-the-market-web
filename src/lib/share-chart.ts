import { fmtMoney, fmtPct, type Lang } from "./format";
import { textToSvgPath, textWidth } from "./share-chart-font";

/** Pixel layout of the 1200×675 share card. Used by the OG route and by render tests. */
export const SHARE_CARD = {
  width: 1200,
  height: 675,
  padX: 36,
  padTop: 28,
  padBottom: 24,
  headerH: 52,
  headerGap: 22,
  footerH: 20,
  footerGap: 14,
  leftW: 448,
  colGap: 16,
  tilesH: 96,
  tilesGap: 14,
  chartBoxPad: 16,
  chartTitleH: 22,
  chartTitleGap: 8,
  stroke: 3,
  dotR: 5.5,
  /** Plot-area inset so the stroke, dots and labels stay inside the rounded box. */
  plotMargin: { top: 28, right: 14, bottom: 28, left: 14 },
  bg: "#0b0e14",
  box: "#121722",
  up: "#16c784",
  down: "#ea3943",
  muted: "#8f9bb3",
  text: "#e9edf5",
  /** Chart and tile glass when a scenery background is behind the card. */
  glass: "rgba(10, 14, 22, 0.82)",
} as const;

export function shareCardLayout() {
  const c = SHARE_CARD;
  const contentW = c.width - c.padX * 2;
  const rightW = contentW - c.leftW - c.colGap;
  const mainTop = c.padTop + c.headerH + c.headerGap;
  const mainBottom = c.height - c.padBottom - c.footerH - c.footerGap;
  const mainH = mainBottom - mainTop;
  const chartW = rightW;
  const chartH = mainH - c.tilesH - c.tilesGap;
  const chartX = c.padX + c.leftW + c.colGap;
  const chartY = mainTop;
  const plotX = c.chartBoxPad;
  const plotY = c.chartBoxPad + c.chartTitleH + c.chartTitleGap;
  const plotW = chartW - c.chartBoxPad * 2;
  const plotH = chartH - c.chartBoxPad * 2 - c.chartTitleH - c.chartTitleGap;
  return { contentW, rightW, mainTop, mainBottom, mainH, chartW, chartH, chartX, chartY, plotX, plotY, plotW, plotH };
}

export function evenSample(values: number[], n: number): number[] {
  if (values.length <= n) return values.slice();
  if (n <= 1) return [values[values.length - 1]];
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const idx = Math.round((i * (values.length - 1)) / (n - 1));
    out.push(values[idx]);
  }
  return out;
}

export function windowDays(firstDate?: string | null, lastDate?: string | null): number {
  if (!firstDate || !lastDate) return 0;
  const a = Date.parse(firstDate.length === 10 ? firstDate + "T00:00:00Z" : firstDate);
  const b = Date.parse(lastDate.length === 10 ? lastDate + "T00:00:00Z" : lastDate);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return 0;
  return Math.round((b - a) / 86400000) + 1;
}

export function windowLabel(days: number, lang: Lang): string {
  if (days <= 0) return lang === "id" ? "Harga" : "Price";
  return lang === "id" ? `Harga (${days} hari)` : `Price (${days} days)`;
}

export interface ChartPoint { x: number; y: number; v: number; i: number }
export interface ChartLabel { x: number; y: number; text: string; anchor: "start" | "middle" | "end"; fill: string; kind: "start" | "end" | "high" | "low" }
export interface ShareChartModel {
  width: number;
  height: number;
  up: boolean;
  color: string;
  empty: boolean;
  flat: boolean;
  title: string;
  rangeLabel: string | null;
  points: ChartPoint[];
  linePath: string;
  areaPath: string;
  labels: ChartLabel[];
  start: ChartPoint | null;
  end: ChartPoint | null;
  plot: { x: number; y: number; w: number; h: number };
}

function linePath(pts: ChartPoint[]): string {
  return pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" ");
}

export function buildShareChart(valuesIn: number[], opts: { lang?: Lang; days?: number; maxPoints?: number } = {}): ShareChartModel {
  const lang: Lang = opts.lang ?? "en";
  const layout = shareCardLayout();
  const { chartW: width, chartH: height, plotX, plotY, plotW, plotH } = layout;
  const m = SHARE_CARD.plotMargin;
  const innerX = plotX + m.left;
  const innerY = plotY + m.top;
  const innerW = plotW - m.left - m.right;
  const innerH = plotH - m.top - m.bottom;
  const title = windowLabel(opts.days ?? 0, lang);
  const empty: ShareChartModel = {
    width, height, up: true, color: SHARE_CARD.muted, empty: true, flat: false,
    title, rangeLabel: null, points: [], linePath: "", areaPath: "", labels: [],
    start: null, end: null, plot: { x: plotX, y: plotY, w: plotW, h: plotH },
  };
  const values = evenSample(valuesIn.filter((v) => typeof v === "number" && Number.isFinite(v) && v > 0), opts.maxPoints ?? 80);
  if (values.length === 0) return empty;

  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min;
  const flat = span === 0;
  const startV = values[0];
  const endV = values[values.length - 1];
  const up = endV >= startV;
  const color = up ? SHARE_CARD.up : SHARE_CARD.down;
  const yFor = (v: number) => (flat ? innerY + innerH / 2 : innerY + (1 - (v - min) / span) * innerH);
  const points: ChartPoint[] = values.map((v, i) => ({
    x: values.length === 1 ? innerX + innerW / 2 : innerX + (i / (values.length - 1)) * innerW,
    y: yFor(v),
    v,
    i,
  }));
  const start = points[0];
  const end = points[points.length - 1];
  const floorY = plotY + plotH;
  const rangeLabel = values.length >= 2 && startV > 0 ? fmtPct(((endV / startV) - 1) * 100, lang, 1) : null;

  const labels: ChartLabel[] = [];
  const estW = (t: string) => Math.max(36, textWidth(t, 13));
  const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
  const boxL = SHARE_CARD.chartBoxPad;
  const boxR = width - SHARE_CARD.chartBoxPad;
  const boxT = plotY; // labels stay below the title
  const boxB = height - SHARE_CARD.chartBoxPad;

  const pushLabel = (kind: ChartLabel["kind"], p: ChartPoint, prefer: "above" | "below" | "left" | "right") => {
    const text = fmtMoney(p.v, "USD", lang);
    const tw = estW(text);
    const th = 16;
    let anchor: ChartLabel["anchor"] = "middle";
    let x = p.x;
    let y = p.y;
    if (prefer === "right") { anchor = "start"; x = p.x + SHARE_CARD.dotR + 8; y = p.y - 4; }
    else if (prefer === "left") { anchor = "end"; x = p.x - SHARE_CARD.dotR - 8; y = p.y - 4; }
    else if (prefer === "above") { anchor = "middle"; y = p.y - SHARE_CARD.dotR - 12; }
    else { anchor = "middle"; y = p.y + SHARE_CARD.dotR + 16; }
    // Clamp so the text box stays inside the chart box.
    const left = anchor === "start" ? x : anchor === "end" ? x - tw : x - tw / 2;
    const right = left + tw;
    if (left < boxL) {
      if (anchor === "middle") x += boxL - left;
      else if (anchor === "end") x += boxL - left;
      else x = boxL;
    }
    if (right > boxR) {
      const overflow = right - boxR;
      if (anchor === "middle") x -= overflow;
      else if (anchor === "start") x -= overflow;
      else x = boxR;
    }
    y = clamp(y, boxT + th, boxB - 2);
    labels.push({ x, y, text, anchor, fill: kind === "high" || kind === "end" || kind === "start" ? (kind === "high" || kind === "end" && up || kind === "start" && !up ? color : SHARE_CARD.text) : (kind === "low" ? color : SHARE_CARD.text), kind });
  };

  if (points.length === 1) {
    pushLabel("end", end, "above");
  } else {
    // Sit above the dots (below if the point is already tight under the title)
    // so the text does not rest on the line itself.
    const tightTop = (pt: ChartPoint) => pt.y - plotY < 36;
    pushLabel("start", start, tightTop(start) ? "below" : "above");
    pushLabel("end", end, tightTop(end) ? "below" : "above");
    const highI = values.indexOf(max);
    const lowI = values.indexOf(min);
    if (highI > 0 && highI < values.length - 1) pushLabel("high", points[highI], "above");
    if (lowI > 0 && lowI < values.length - 1 && lowI !== highI) pushLabel("low", points[lowI], "below");
  }

  // Fix the messy fill ternary above with a clear pass
  for (const l of labels) {
    if (l.kind === "high") l.fill = SHARE_CARD.up;
    else if (l.kind === "low") l.fill = SHARE_CARD.down;
    else if (l.kind === "end") l.fill = color;
    else l.fill = SHARE_CARD.muted;
  }

  return {
    width, height, up, color, empty: false, flat,
    title, rangeLabel, points, start, end,
    linePath: points.length >= 2 ? linePath(points) : "",
    areaPath: points.length >= 2 ? `${linePath(points)} L${end.x.toFixed(2)},${floorY.toFixed(2)} L${start.x.toFixed(2)},${floorY.toFixed(2)} Z` : "",
    labels,
    plot: { x: plotX, y: plotY, w: plotW, h: plotH },
  };
}

/** Every plotted vertex, plus a pad for stroke width and dot radius, must sit inside the chart box. */
export function chartFitsInBox(model: ShareChartModel, pad = SHARE_CARD.stroke / 2 + SHARE_CARD.dotR + 1): { ok: boolean; offenders: ChartPoint[] } {
  const minX = pad, minY = pad, maxX = model.width - pad, maxY = model.height - pad;
  const offenders = model.points.filter((p) => p.x < minX || p.x > maxX || p.y < minY || p.y > maxY);
  return { ok: offenders.length === 0, offenders };
}

export function shareChartSvg(model: ShareChartModel): string {
  const { width, height, color, title, rangeLabel, linePath, areaPath, labels, start, end, empty } = model;
  const gid = "ctmArea";
  const cid = "ctmClip";
  const emptyText = title.startsWith("Harga") ? "Riwayat harga belum cukup" : "Not enough price history";
  // Labels are converted to paths with the vendored Inter Bold so Sharp
  // does not depend on DejaVu/Liberation being installed (they are not on Vercel).
  const titlePath = textToSvgPath(title, SHARE_CARD.chartBoxPad, SHARE_CARD.chartBoxPad + 16, 14, "start", SHARE_CARD.muted);
  const titleRange = rangeLabel
    ? textToSvgPath(rangeLabel, width - SHARE_CARD.chartBoxPad, SHARE_CARD.chartBoxPad + 16, 15, "end", color)
    : "";
  if (empty || !start || !end) {
    const body = textToSvgPath(emptyText, width / 2, height / 2, 16, "middle", SHARE_CARD.muted);
    return wrap(body, emptyText);
  }
  const s = start, e = end;
  const labelPaths = labels.map((l) => textToSvgPath(l.text, l.x, l.y, 13, l.anchor, l.fill)).join("\n        ");
  const body = `
      <defs>
        <linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${color}" stop-opacity="0.40"/>
          <stop offset="100%" stop-color="${color}" stop-opacity="0.02"/>
        </linearGradient>
        <clipPath id="${cid}"><rect x="0" y="0" width="${width}" height="${height}" rx="20" ry="20"/></clipPath>
      </defs>
      <g clip-path="url(#${cid})">
        ${areaPath ? `<path d="${areaPath}" fill="url(#${gid})"/>` : ""}
        ${linePath ? `<path d="${linePath}" fill="none" stroke="${color}" stroke-width="${SHARE_CARD.stroke}" stroke-linejoin="round" stroke-linecap="round"/>` : ""}
        <circle cx="${s.x.toFixed(2)}" cy="${s.y.toFixed(2)}" r="${SHARE_CARD.dotR}" fill="${color}" stroke="${SHARE_CARD.box}" stroke-width="2"/>
        <circle cx="${e.x.toFixed(2)}" cy="${e.y.toFixed(2)}" r="${SHARE_CARD.dotR}" fill="${color}" stroke="${SHARE_CARD.box}" stroke-width="2"/>
        ${labelPaths}
      </g>`;
  return wrap(body, [title, rangeLabel, ...labels.map((l) => l.text)].filter(Boolean).join(" · "));

  function wrap(bodyInner: string, readable: string): string {
    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <title>${escapeXml(readable)}</title>
  <rect width="${width}" height="${height}" rx="20" ry="20" fill="${SHARE_CARD.glass}"/>
  ${titlePath}
  ${titleRange}
  ${bodyInner}
</svg>`;
  }
}

function escapeXml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export async function rasterizeShareChart(model: ShareChartModel): Promise<Buffer> {
  const sharp = (await import("sharp")).default;
  const { width, height } = model;
  const svg = shareChartSvg(model);
  return sharp(Buffer.from(svg), { density: 144 }).resize(width, height).png().toBuffer();
}
