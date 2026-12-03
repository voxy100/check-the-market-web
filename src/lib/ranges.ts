// Pure helpers for the short chart ranges (24H, 1W, 1M). No fetching here.
// All numbers come from CoinMarketCap historical endpoints; nothing is interpolated or invented.
// Credit cost on this plan: 1 credit per 100 data points returned (verified with real calls, see docs/CREDITS.md).

export type ShortRange = "24h" | "1w" | "1m";
export const SHORT_RANGES: ShortRange[] = ["24h", "1w", "1m"];
export const isShortRange = (v: unknown): v is ShortRange => v === "24h" || v === "1w" || v === "1m";

const MIN = 60_000, HOUR = 3_600_000, DAY = 86_400_000;

export interface RangeSpec {
  /** CMC `interval` parameter. */
  interval: "15m" | "1h" | "4h";
  /** Window length. */
  spanMs: number;
  /** Interval length; the window end is aligned to it so the request URL (= cache key) is stable for a whole bucket. */
  bucketMs: number;
  /** Server cache time. A new point only appears once per interval, so there is no point refreshing sooner. */
  ttlSeconds: number;
  /** Points CMC returns for a full window (measured: 96 / 168 / 180). */
  points: number;
  label: { en: string; id: string };
}
export const RANGE_SPEC: Record<ShortRange, RangeSpec> = {
  "24h": { interval: "15m", spanMs: DAY, bucketMs: 15 * MIN, ttlSeconds: 15 * 60, points: 96, label: { en: "Last 24 hours, 15-minute points", id: "24 jam terakhir, titik per 15 menit" } },
  "1w": { interval: "1h", spanMs: 7 * DAY, bucketMs: HOUR, ttlSeconds: 60 * 60, points: 168, label: { en: "Last 7 days, hourly points", id: "7 hari terakhir, titik per jam" } },
  "1m": { interval: "4h", spanMs: 30 * DAY, bucketMs: 4 * HOUR, ttlSeconds: 4 * 60 * 60, points: 180, label: { en: "Last 30 days, 4-hour points", id: "30 hari terakhir, titik per 4 jam" } },
};

/** Request window: end is the NEXT bucket boundary (so the newest point is included), start = end - span. Stable within a bucket. */
export function rangeWindow(r: ShortRange, now = Date.now()) {
  const s = RANGE_SPEC[r];
  const end = Math.floor(now / s.bucketMs) * s.bucketMs + s.bucketMs;
  return { start: end - s.spanMs, end };
}
/** Plan rule: 1 credit per 100 data points (rounded up, minimum 1). */
export const creditsFor = (points: number) => Math.max(1, Math.ceil(points / 100));
export const creditsForRange = (r: ShortRange) => creditsFor(RANGE_SPEC[r].points);

/** `[iso, price, "p"]` rows from /v3/cryptocurrency/quotes/historical (quote is an object keyed by symbol, or an array). */
export type PricePoint = [string, number, "p"];
export function parsePriceSeries(data: any, id: number): PricePoint[] {
  const entry = data?.[String(id)] ?? (Array.isArray(data) ? data.find((d: any) => d?.id === id) : null) ?? (data?.quotes ? data : null);
  const rows: any[] = Array.isArray(entry) ? (entry[0]?.quotes ?? []) : Array.isArray(entry?.quotes) ? entry.quotes : [];
  const out: PricePoint[] = [];
  for (const row of rows) {
    const q = Array.isArray(row?.quote) ? (row.quote.find((x: any) => x?.symbol === "USD") ?? row.quote[0]) : row?.quote?.USD;
    const price = typeof q?.price === "number" ? q.price : Number(q?.price);
    const t = Date.parse(row?.timestamp ?? q?.timestamp ?? "");
    if (Number.isFinite(price) && price > 0 && Number.isFinite(t)) out.push([new Date(t).toISOString(), price, "p"]);
  }
  out.sort((a, b) => a[0].localeCompare(b[0]));
  return out.filter((p, i) => i === 0 || p[0] !== out[i - 1][0]);
}

/** Change over the selected window: last vs first point. null when there is nothing to compare. */
export function rangeChange(values: number[]): number | null {
  if (values.length < 2 || !values[0]) return null;
  return (values[values.length - 1] / values[0] - 1) * 100;
}

/* ---------- axis ---------- */
const WD = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" });
const MD = (lang: string) => new Intl.DateTimeFormat(lang === "id" ? "id-ID" : "en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const pad = (n: number) => String(n).padStart(2, "0");
const hhmm = (t: number) => { const d = new Date(t); return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };

export interface Tick { t: number; label: string }
/** Axis ticks that fit the range. 24H: HH:MM (UTC) every 6 h. 1W: weekday + 00:00 every 2 days. 1M: dates every ~7 days. Longer: 5 even date ticks. */
export function timeTicks(t0: number, t1: number, range: ShortRange | "90d" | "1y" | "other", lang = "en"): Tick[] {
  const aligned = (step: number, label: (t: number) => string): Tick[] => {
    const out: Tick[] = [];
    for (let t = Math.ceil(t0 / step) * step; t <= t1; t += step) out.push({ t, label: label(t) });
    return out;
  };
  const md = MD(lang);
  if (range === "24h") return aligned(6 * HOUR, hhmm);
  if (range === "1w") return aligned(2 * DAY, (t) => `${WD.format(t)} ${hhmm(t)}`);
  if (range === "1m") return aligned(7 * DAY, (t) => md.format(t));
  return Array.from({ length: 5 }, (_, i) => { const t = t0 + ((t1 - t0) * i) / 4; return { t, label: md.format(t) }; });
}
/** Hover readout time: short ranges include hh:mm UTC. */
export function readoutTime(t: number, range: ShortRange | "90d" | "1y" | "other", lang = "en"): string {
  const date = new Intl.DateTimeFormat(lang === "id" ? "id-ID" : "en-US", { month: "short", day: "numeric", ...(range === "24h" || range === "1w" ? {} : { year: "numeric" }), timeZone: "UTC" }).format(t);
  return range === "24h" || range === "1w" || range === "1m" ? `${date} · ${hhmm(t)} UTC` : date;
}
