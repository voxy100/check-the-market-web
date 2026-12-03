import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { RANGE_SPEC, SHORT_RANGES, rangeWindow, creditsFor, creditsForRange, parsePriceSeries, rangeChange, timeTicks, readoutTime, isShortRange } from "@/lib/ranges";
import { parseMcapSeries } from "@/lib/overview-map";

const fx = (n: string) => JSON.parse(readFileSync(`tests/fixtures/overview/${n}.json`, "utf8"));
const H = 3600_000, D = 24 * H;

describe("range spec", () => {
  it("covers 24H (15m), 1W (hourly), 1M (4h) and costs 1 / 2 / 2 credits (1 per 100 points)", () => {
    expect(SHORT_RANGES).toEqual(["24h", "1w", "1m"]);
    expect(RANGE_SPEC["24h"]).toMatchObject({ interval: "15m", spanMs: D });
    expect(RANGE_SPEC["1w"]).toMatchObject({ interval: "1h", spanMs: 7 * D });
    expect(RANGE_SPEC["1m"]).toMatchObject({ interval: "4h", spanMs: 30 * D });
    expect(SHORT_RANGES.map(creditsForRange)).toEqual([1, 2, 2]);
    expect([creditsFor(1), creditsFor(100), creditsFor(101), creditsFor(288), creditsFor(365)]).toEqual([1, 1, 2, 3, 4]);
  });
  it("server cache is never shorter than the point interval", () => {
    for (const r of SHORT_RANGES) expect(RANGE_SPEC[r].ttlSeconds * 1000).toBeGreaterThanOrEqual(RANGE_SPEC[r].bucketMs);
  });
  it("accepts only the three short range keys", () => {
    expect(isShortRange("24h") && isShortRange("1w") && isShortRange("1m")).toBe(true);
    expect(isShortRange("1y") || isShortRange("") || isShortRange(null) || isShortRange("30d")).toBe(false);
  });
});

describe("rangeWindow", () => {
  const now = Date.parse("2026-12-03T10:20:30Z");
  it("aligns the end to the next bucket boundary so the URL is stable inside a bucket", () => {
    const w = rangeWindow("24h", now);
    expect(new Date(w.end).toISOString()).toBe("2026-12-03T10:30:00.000Z");
    expect(w.end - w.start).toBe(D);
    expect(rangeWindow("24h", now + 5 * 60_000)).toEqual(w);
    expect(rangeWindow("24h", now + 10 * 60_000).end).toBe(w.end + 15 * 60_000);
    expect(new Date(rangeWindow("1w", now).end).toISOString()).toBe("2026-12-03T11:00:00.000Z");
    expect(new Date(rangeWindow("1m", now).end).toISOString()).toBe("2026-12-03T12:00:00.000Z");
    expect(rangeWindow("1m", now).end - rangeWindow("1m", now).start).toBe(30 * D);
  });
});

describe("price series mapping (real /v3 quotes/historical sample)", () => {
  const pts = parsePriceSeries(fx("coin-15m-sample"), 1);
  it("maps timestamp + USD price, ascending, no duplicates", () => {
    expect(pts).toHaveLength(16);
    expect(pts[0][2]).toBe("p");
    expect(pts[0][1]).toBeGreaterThan(1000);
    expect(pts.every((p, i) => i === 0 || p[0] > pts[i - 1][0])).toBe(true);
  });
  it("accepts the array shape for quote and skips rows without a price", () => {
    const d = { "7": { quotes: [{ timestamp: "2026-01-01T00:00:00Z", quote: [{ symbol: "USD", price: 2 }] }, { timestamp: "2026-01-01T01:00:00Z", quote: { USD: { price: null } } }, { timestamp: "bad", quote: { USD: { price: 3 } } }] } };
    expect(parsePriceSeries(d, 7)).toEqual([["2026-01-01T00:00:00.000Z", 2, "p"]]);
    expect(parsePriceSeries(null, 1)).toEqual([]);
    expect(parsePriceSeries({}, 1)).toEqual([]);
  });
});

describe("market cap series at hourly resolution (real global-metrics sample)", () => {
  const pts = parseMcapSeries(fx("global-1h-sample"));
  it("keeps one point per row with derived BTC/ETH/others", () => {
    expect(pts).toHaveLength(16);
    expect(pts[0].cap).toBeGreaterThan(1e12);
    const p = pts[0];
    expect((p.btc ?? 0) + (p.eth ?? 0) + (p.others ?? 0)).toBeCloseTo(p.cap, -3);
  });
});

describe("rangeChange", () => {
  it("is last vs first over the selected window, null when it cannot be computed", () => {
    expect(rangeChange([100, 90, 110])).toBeCloseTo(10);
    expect(rangeChange([100, 120, 80])).toBeCloseTo(-20);
    expect(rangeChange([5])).toBeNull();
    expect(rangeChange([0, 5])).toBeNull();
  });
});

describe("axis labels fit the range", () => {
  const t1 = Date.parse("2026-12-03T10:15:00Z");
  it("24H: HH:MM every 6 hours, UTC", () => {
    const tk = timeTicks(t1 - D, t1, "24h");
    expect(tk.length).toBeGreaterThanOrEqual(4); expect(tk.length).toBeLessThanOrEqual(5);
    expect(tk.every((x) => /^\d\d:00$/.test(x.label))).toBe(true);
    expect(tk.map((x) => x.label)).toContain("12:00");
  });
  it("1W: weekday + hour every 2 days, 3-4 ticks", () => {
    const tk = timeTicks(t1 - 7 * D, t1, "1w");
    expect(tk.length).toBeGreaterThanOrEqual(3); expect(tk.length).toBeLessThanOrEqual(4);
    expect(tk.every((x) => /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) 00:00$/.test(x.label))).toBe(true);
  });
  it("1M: dates about a week apart; Indonesian month names follow the language", () => {
    const tk = timeTicks(t1 - 30 * D, t1, "1m");
    expect(tk.length).toBeGreaterThanOrEqual(4); expect(tk.length).toBeLessThanOrEqual(5);
    expect(tk.every((x) => /^[A-Z][a-z]{2} \d{1,2}$/.test(x.label))).toBe(true);
    expect(timeTicks(Date.parse("2026-08-10T00:00:00Z"), Date.parse("2026-09-09T00:00:00Z"), "1m", "id").some((x) => /Agu|Sep/.test(x.label))).toBe(true);
  });
  it("90d/1y: five even date ticks", () => { expect(timeTicks(t1 - 90 * D, t1, "90d")).toHaveLength(5); });
  it("hover readout: intraday shows hh:mm UTC, daily ranges show the date with the year", () => {
    expect(readoutTime(Date.parse("2026-12-03T10:15:00Z"), "24h")).toBe("Dec 3 · 10:15 UTC");
    expect(readoutTime(Date.parse("2026-12-03T10:15:00Z"), "1m")).toContain("2026");
    expect(readoutTime(Date.parse("2026-12-03T10:15:00Z"), "1m")).toContain("10:15 UTC");
    expect(readoutTime(Date.parse("2026-12-03T00:00:00Z"), "1y")).toBe("Dec 3, 2026");
  });
});
