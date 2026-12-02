#!/usr/bin/env node
/**
 * Render share-card PNGs from a running Next server and check that the
 * price line does not overflow the chart box (especially the right edge).
 *
 * Layout numbers must stay in sync with src/lib/share-chart.ts SHARE_CARD / shareCardLayout().
 *
 *   SHARE_BASE=http://127.0.0.1:3010 node scripts/render-share-cards.mjs
 */
import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const SHARE_CARD = {
  width: 1200,
  height: 675,
  padX: 44,
  padTop: 28,
  padBottom: 24,
  headerH: 52,
  headerGap: 22,
  footerH: 20,
  footerGap: 14,
  leftW: 520,
  colGap: 28,
  tilesH: 96,
  tilesGap: 14,
  up: "#16c784",
  down: "#ea3943",
};

function shareCardLayout() {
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
  return { contentW, rightW, mainTop, mainBottom, mainH, chartW, chartH, chartX, chartY };
}

const BASE = process.env.SHARE_BASE || "http://127.0.0.1:3010";
const OUT = process.argv[2] || "docs/screenshots/share-card-after";
const COINS = (process.env.SHARE_COINS || "btc,eth,sol,pepe,hype").split(",").map((s) => s.trim()).filter(Boolean);
const layout = shareCardLayout();

mkdirSync(OUT, { recursive: true });

function hex(c) {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function close(r, g, b, r2, g2, b2, tol) {
  return Math.abs(r - r2) <= tol && Math.abs(g - g2) <= tol && Math.abs(b - b2) <= tol;
}
function insideRoundRect(x, y, x0, y0, w, h, r) {
  const x1 = x0 + w - 1, y1 = y0 + h - 1;
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = x < x0 + r ? x0 + r : x > x1 - r ? x1 - r : null;
  const cy = y < y0 + r ? y0 + r : y > y1 - r ? y1 - r : null;
  if (cx == null || cy == null) return true;
  const dx = x - cx, dy = y - cy;
  return dx * dx + dy * dy <= (r + 0.5) * (r + 0.5);
}

async function checkOverflow(file) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { chartX, chartY, chartW, chartH } = layout;
  const colors = [hex(SHARE_CARD.up), hex(SHARE_CARD.down)];
  const hits = [];
  for (let y = Math.max(0, chartY - 8); y < Math.min(info.height, chartY + chartH + 16); y++) {
    for (let x = Math.max(0, chartX - 8); x < info.width; x++) {
      if (insideRoundRect(x, y, chartX, chartY, chartW, chartH, 20)) continue;
      // Ignore the best/worst tiles (they use the same green/red for the %).
      if (y >= chartY + chartH + SHARE_CARD.tilesGap) continue;
      const i = (y * info.width + x) * info.channels;
      for (const [cr, cg, cb] of colors) {
        if (close(data[i], data[i + 1], data[i + 2], cr, cg, cb, 42) && data[i + 3] > 90) {
          hits.push({ x, y, r: data[i], g: data[i + 1], b: data[i + 2] });
          break;
        }
      }
      if (hits.length >= 12) break;
    }
    if (hits.length >= 12) break;
  }
  return { ok: hits.length === 0, hits, info };
}

const results = [];
for (const coin of COINS) {
  const dest = path.join(OUT, `${coin}.png`);
  const res = await fetch(`${BASE}/api/card/${encodeURIComponent(coin)}?lang=en`);
  if (!res.ok) {
    console.error(`${coin}: HTTP ${res.status}`);
    results.push({ coin, ok: false, error: `HTTP ${res.status}` });
    continue;
  }
  const buf = Buffer.from(await res.arrayBuffer());
  writeFileSync(dest, buf);
  const meta = await sharp(buf).metadata();
  const check = await checkOverflow(dest);
  const line = `${coin}: ${meta.width}x${meta.height} ${buf.length}B overflow=${check.ok ? "ok" : "FAIL " + JSON.stringify(check.hits.slice(0, 4))}`;
  console.log(line);
  results.push({ coin, ok: check.ok && meta.width === 1200 && meta.height === 675, bytes: buf.length, hits: check.hits });
}

const named = {
  "11-share-card-btc.png": "btc.png",
  "11-share-card-pepe.png": "pepe.png",
};
for (const [destName, srcName] of Object.entries(named)) {
  const src = path.join(OUT, srcName);
  if (existsSync(src)) writeFileSync(path.join("docs/screenshots", destName), readFileSync(src));
}

if (results.some((r) => !r.ok)) {
  console.error("One or more cards failed the overflow / size check.");
  process.exit(1);
}
console.log(`all ${results.length} cards: 1200x675, line stays inside the chart box`);
console.log(`layout chart box: x=${layout.chartX} y=${layout.chartY} ${layout.chartW}x${layout.chartH}`);
