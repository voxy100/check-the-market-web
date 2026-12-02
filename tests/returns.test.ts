import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { computeMonthlyReturns, downsample, type DailyPoint } from "@/lib/returns";

const days = (from: string, to: string, f: (d: string, i: number) => number, src: "p" | "w" = "p"): DailyPoint[] => {
  const out: DailyPoint[] = [];
  for (let t = Date.parse(from), i = 0; t <= Date.parse(to); t += 86400000, i++) { const d = new Date(t).toISOString().slice(0, 10); out.push([d, f(d, i), src]); }
  return out;
};

describe("computeMonthlyReturns", () => {
  it("uses month-end close to month-end close", () => {
    const pts: DailyPoint[] = [["2024-01-31", 100, "w"], ["2024-02-15", 130, "w"], ["2024-02-29", 110, "p"], ["2024-03-31", 99, "p"]];
    const t = computeMonthlyReturns(pts);
    expect(t.cells.map((c) => [c.month, +c.ret.toFixed(4)])).toEqual([[2, 0.1], [3, -0.1]]);
    expect(t.cells[0].sources).toEqual(["w", "p"]);
    expect(t.cells[0].startDate).toBe("2024-01-31");
  });
  it("flags the running month as partial and leaves it out of averages", () => {
    const pts = days("2024-01-31", "2024-03-10", (_, i) => 100 + i);
    const t = computeMonthlyReturns(pts);
    const mar = t.cells.find((c) => c.month === 3)!;
    expect(mar.partial).toBe(true);
    expect(t.byMonth[2].count).toBe(0);
    expect(t.byMonth[1].count).toBe(1);
  });
  it("skips a month whose previous month does not end on its last day", () => {
    const pts: DailyPoint[] = [["2024-01-20", 100, "p"], ["2024-02-29", 120, "p"], ["2024-03-31", 132, "p"]];
    const t = computeMonthlyReturns(pts);
    expect(t.cells.map((c) => c.month)).toEqual([3]);
  });
  it("skips across a gap of missing months", () => {
    const pts: DailyPoint[] = [["2024-01-31", 100, "p"], ["2024-04-30", 120, "p"], ["2024-05-31", 132, "p"]];
    expect(computeMonthlyReturns(pts).cells.map((c) => c.month)).toEqual([5]);
  });
  it("computes median for even and odd counts and up-month counts", () => {
    const pts: DailyPoint[] = [["2021-12-31", 100, "p"], ["2022-01-31", 110, "p"], ["2022-12-31", 100, "p"], ["2023-01-31", 80, "p"], ["2023-12-31", 100, "p"], ["2024-01-31", 130, "p"]];
    const jan = computeMonthlyReturns(pts).byMonth[0];
    expect(jan.count).toBe(3);
    expect(jan.positive).toBe(2);
    expect(jan.median!).toBeCloseTo(0.1, 6);
  });
  it("compounds the year column", () => {
    const pts: DailyPoint[] = [["2023-12-31", 100, "p"], ["2024-01-31", 110, "p"], ["2024-02-29", 121, "p"]];
    const y = computeMonthlyReturns(pts).byYear.find((b) => b.year === 2024)!;
    expect(y.ret!).toBeCloseTo(0.21, 6);
    expect(y.partial).toBe(true);
  });
});

describe("committed BTC archive", () => {
  const archive = JSON.parse(readFileSync("data/archive/1.json", "utf8"));
  const table = computeMonthlyReturns(archive.points);
  it("has no missing calendar day", () => {
    const pts: DailyPoint[] = archive.points;
    for (let i = 1; i < pts.length; i++) expect(Date.parse(pts[i][0]) - Date.parse(pts[i - 1][0])).toBe(86400000);
  });
  it("matches CoinGlass month-end closes for every December 2013–2025 (independent cross-check)", () => {
    const cg = JSON.parse(readFileSync("tests/fixtures/coinglass-btc-december.json", "utf8"));
    for (const r of cg.rows) {
      const ours = table.cells.find((c) => c.year === r.year && c.month === 12)!;
      expect(ours, `Dec ${r.year}`).toBeTruthy();
      expect(Math.abs((ours.ret - (r.dec_close / r.nov_close - 1)) * 100)).toBeLessThan(0.1);
    }
  });
});

describe("downsample", () => {
  it("keeps the recent window daily and thins older points", () => {
    const pts = days("2020-01-01", "2024-12-31", () => 1);
    const ds = downsample(pts, 400);
    expect(ds.slice(-400)).toEqual(pts.slice(-400));
    expect(ds.length).toBeLessThan(pts.length / 2);
  });
});
