import "server-only";
import { cmcGet, type Receipt } from "./cmc";
import { parseMcapSeries, type McapPoint } from "./overview-map";
import { parsePriceSeries, rangeWindow, RANGE_SPEC, type PricePoint, type ShortRange } from "./ranges";

/**
 * 24H / 1W / 1M series from the historical endpoints. Keyless public API first (0 credits, verified 5 Dec 2026);
 * the key is only a fallback behind the credit guard. Keyed cost: 1 credit per 100 data points. 24H = 15m points (96 -> 1 credit), 1W = hourly (168 -> 2), 1M = 4h (180 -> 2).
 * Spending is bounded three ways: (1) per-range server cache equal to the point interval, shared by every visitor,
 * (2) a daily credit budget for these calls, (3) the monthly reserve guard (no spend under CREDIT_RESERVE credits left).
 * When a refresh is refused or fails, the last good copy is served, labelled stale; with none, the chart says unavailable.
 */
export const INTRADAY_DAILY_CREDITS = 250;

export type Unavailable = "plan" | "budget" | "reserve" | "error";
export interface SeriesResult<T> { points: T[]; fetchedAt: string; stale: boolean; interval: string; credits: number | null; receipt: Receipt | null; unavailable: null | Unavailable }

const g = globalThis as any;
const mem: Map<string, { at: number; points: any[]; receipt: Receipt }> = (g.__intradayMem ??= new Map());
function spent(): { day: string; credits: number } {
  const day = new Date().toISOString().slice(0, 10);
  if (!g.__intradaySpend || g.__intradaySpend.day !== day) g.__intradaySpend = { day, credits: 0 };
  return g.__intradaySpend;
}
export function intradaySpentToday() { return spent().credits; }

async function series<T>(key: string, r: ShortRange, endpoint: string, params: Record<string, string | number>, label: string, parse: (data: any) => T[]): Promise<SeriesResult<T>> {
  const spec = RANGE_SPEC[r];
  const hit = mem.get(key);
  const out = (h: NonNullable<typeof hit>, stale: boolean): SeriesResult<T> => ({ points: h.points as T[], fetchedAt: new Date(h.at).toISOString(), stale, interval: spec.interval, credits: h.receipt.creditCount, receipt: h.receipt, unavailable: null });
  if (hit && Date.now() - hit.at < spec.ttlSeconds * 1000) return out(hit, false);
  const fail = (u: Unavailable): SeriesResult<T> => (hit ? out(hit, true) : { points: [], fetchedAt: new Date().toISOString(), stale: false, interval: spec.interval, credits: null, receipt: null, unavailable: u });
  // Today's key budget only limits the keyed fallback; the keyless public API (0 credits) is always tried.
  const keyBudgetLeft = spent().credits < INTRADAY_DAILY_CREDITS;
  const w = rangeWindow(r);
  const res = await cmcGet(endpoint, { ...params, interval: spec.interval, time_start: new Date(w.start).toISOString(), time_end: new Date(w.end).toISOString() }, { ttlSeconds: spec.ttlSeconds, label, allowKey: keyBudgetLeft });
  {
    if (!res.ok) return fail(res.receipt.errorCode === "BUDGET_GUARD" ? "reserve" : res.receipt.errorCode === "KEY_SKIPPED" || !keyBudgetLeft ? "budget" : res.receipt.httpStatus === 403 ? "plan" : "error");
    if (!res.receipt.cached) spent().credits += res.receipt.creditCount ?? 0;
    const points = parse(res.data);
    if (points.length < 2) return fail("error");
    const h = { at: Date.now(), points, receipt: res.receipt };
    mem.set(key, h);
    return out(h, false);
  }
}

/** Total crypto market cap (and BTC/ETH dominance for the breakdown) over 24H / 1W / 1M. 1 / 2 / 2 credits per refresh. */
export function getMcapRange(r: ShortRange): Promise<SeriesResult<McapPoint>> {
  return series<McapPoint>(`mcap:${r}`, r, "/v1/global-metrics/quotes/historical", {}, `Global market cap, ${RANGE_SPEC[r].label.en}`, parseMcapSeries);
}
/** USD price of one coin over 24H / 1W / 1M. 1 / 2 / 2 credits per refresh per coin. */
export function getPriceRange(id: number, r: ShortRange): Promise<SeriesResult<PricePoint>> {
  return series<PricePoint>(`price:${id}:${r}`, r, "/v3/cryptocurrency/quotes/historical", { id, convert: "USD" }, `Price history, ${RANGE_SPEC[r].label.en}`, (d) => parsePriceSeries(d, id));
}
