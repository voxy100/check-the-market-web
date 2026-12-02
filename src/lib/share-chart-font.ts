import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseFont, type Font } from "opentype.js";

const FONT_NAME = "Inter-Bold.ttf";

/**
 * Resolve the vendored Inter Bold file. Checked in several places because
 * Next.js, Vitest and the Vercel serverless cwd do not share one __dirname.
 * next.config.mjs traces assets/fonts into every server function.
 */
export function shareChartFontPath(): string {
  const candidates: string[] = [];
  try {
    candidates.push(join(dirname(fileURLToPath(import.meta.url)), "../../assets/fonts", FONT_NAME));
  } catch { /* import.meta may be unavailable in a CJS bundle */ }
  if (typeof __dirname !== "undefined") {
    candidates.push(join(__dirname, "../../assets/fonts", FONT_NAME));
    candidates.push(join(__dirname, "fonts", FONT_NAME));
  }
  candidates.push(join(process.cwd(), "assets/fonts", FONT_NAME));
  const found = candidates.find((p) => existsSync(p));
  if (!found) {
    throw new Error(`Share-card font missing. Bundled Inter Bold was not found (looked in ${candidates.join(", ")}).`);
  }
  return found;
}

let cached: Font | null = null;
let cachedPath = "";

export function shareChartFont(): Font {
  const path = shareChartFontPath();
  if (cached && cachedPath === path) return cached;
  const buf = readFileSync(path);
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const font = parseFont(ab);
  cached = font;
  cachedPath = path;
  return font;
}

export function textWidth(text: string, fontSize: number): number {
  return shareChartFont().getAdvanceWidth(text, fontSize);
}

/** Convert a label to an SVG path so Sharp/librsvg needs no system font. */
export function textToSvgPath(
  text: string,
  x: number,
  y: number,
  fontSize: number,
  anchor: "start" | "middle" | "end",
  fill: string,
): string {
  const font = shareChartFont();
  for (const ch of text) {
    const g = font.charToGlyph(ch);
    if (!g || g.name === ".notdef") {
      throw new Error(`Share-card font is missing a glyph for ${JSON.stringify(ch)}`);
    }
  }
  const w = font.getAdvanceWidth(text, fontSize);
  const startX = anchor === "middle" ? x - w / 2 : anchor === "end" ? x - w : x;
  const path = font.getPath(text, startX, y, fontSize);
  const d = path.toPathData(2);
  return `<path d="${d}" fill="${fill}"/>`;
}
