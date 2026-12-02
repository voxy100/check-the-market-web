/**
 * Monthly returns.
 *
 * Definition (documented in /methodology and README):
 *   close(M)  = the last available daily close in calendar month M (UTC).
 *   return(M) = close(M) / close(M-1) - 1
 * A month is "complete" only if its own last close is the last UTC day of that month
 * and the previous month's close exists. The current month is shown as month-to-date
 * (latest close / previous month close - 1) and flagged `partial`.
 * Source of each cell = the sources of its two closes ("p" Pro API, "w" CMC website archive).
 */
export type SourceTag = "p" | "w";
export type DailyPoint = [date: string, close: number, source: SourceTag];

export interface MonthCell {
  year: number;
  month: number; // 1-12
  ret: number; // fraction, 0.05 = +5%
  startDate: string; // date of previous month's last close
  startClose: number;
  endDate: string;
  endClose: number;
  sources: SourceTag[]; // [start, end]
  partial: boolean;
}

export interface ReturnsTable {
  cells: MonthCell[];
  years: number[];
  byMonth: { month: number; avg: number | null; median: number | null; positive: number; count: number }[];
  byYear: { year: number; ret: number | null; partial: boolean }[];
}

function lastDayOfMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function monthEndCloses(points: DailyPoint[]) {
  const ends = new Map<string, DailyPoint>(); // "YYYY-MM" -> last point in month
  for (const p of points) {
    const key = p[0].slice(0, 7);
    const prev = ends.get(key);
    if (!prev || prev[0] < p[0]) ends.set(key, p);
  }
  return ends;
}

export function computeMonthlyReturns(pointsIn: DailyPoint[]): ReturnsTable {
  const points = [...pointsIn].filter((p) => p[1] > 0).sort((a, b) => a[0].localeCompare(b[0]));
  const ends = monthEndCloses(points);
  const keys = [...ends.keys()].sort();
  const cells: MonthCell[] = [];
  for (let i = 1; i < keys.length; i++) {
    const prevKey = keys[i - 1];
    const key = keys[i];
    const [y, m] = key.split("-").map(Number);
    // previous key must be the immediately preceding calendar month
    const py = m === 1 ? y - 1 : y;
    const pm = m === 1 ? 12 : m - 1;
    if (prevKey !== `${py}-${String(pm).padStart(2, "0")}`) continue;
    const start = ends.get(prevKey)!;
    const end = ends.get(key)!;
    // the start close must be the real month-end of the previous month
    if (Number(start[0].slice(8, 10)) !== lastDayOfMonth(py, pm)) continue;
    const partial = Number(end[0].slice(8, 10)) !== lastDayOfMonth(y, m);
    cells.push({
      year: y, month: m,
      ret: end[1] / start[1] - 1,
      startDate: start[0], startClose: start[1],
      endDate: end[0], endClose: end[1],
      sources: [start[2], end[2]],
      partial,
    });
  }
  const years = [...new Set(cells.map((c) => c.year))].sort((a, b) => a - b);
  const byMonth = Array.from({ length: 12 }, (_, idx) => {
    const vals = cells.filter((c) => c.month === idx + 1 && !c.partial).map((c) => c.ret);
    const sorted = [...vals].sort((a, b) => a - b);
    const median = sorted.length === 0 ? null : sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
    return {
      month: idx + 1,
      avg: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null,
      median,
      positive: vals.filter((v) => v > 0).length,
      count: vals.length,
    };
  });
  const byYear = years.map((year) => {
    const ys = cells.filter((c) => c.year === year).sort((a, b) => a.month - b.month);
    if (!ys.length) return { year, ret: null, partial: true };
    const full = ys.length === 12 || (ys[0].month === 1);
    // compound the months we have; partial if the year does not start in January or last month is partial
    const ret = ys.reduce((acc, c) => acc * (1 + c.ret), 1) - 1;
    return { year, ret, partial: !full || ys.some((c) => c.partial) || ys.length < 12 };
  });
  return { cells, years, byMonth, byYear };
}

/** Downsample a daily series for charting: keep every point in the last `keepDays`, weekly before. */
export function downsample(points: DailyPoint[], keepDays = 400): DailyPoint[] {
  if (points.length <= keepDays) return points;
  const cut = points.length - keepDays;
  const out: DailyPoint[] = [];
  for (let i = 0; i < cut; i += 7) out.push(points[i]);
  return out.concat(points.slice(cut));
}
