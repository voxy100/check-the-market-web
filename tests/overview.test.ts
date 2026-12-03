import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import {
  parseTop10, parseAltSeason, altSeasonLabel, parseCmc20, parseCmc20Hist, parseAltHist, parseMcapSeries, lastDays, pctChange,
  dominanceSplit, parseOpenInterest, sumOpenInterest, parseEtf, parseVolmex, gaugeAngle, fmtAgo, compactUsd,
} from "@/lib/overview-map";

const fx = (n: string) => JSON.parse(readFileSync(`tests/fixtures/overview/${n}.json`, "utf8"));

describe("parseTop10", () => {
  it("maps real listings rows, sorted by rank, 10 max", () => {
    const rows = parseTop10(fx("listings-top10"));
    expect(rows).toHaveLength(10);
    expect(rows[0]).toMatchObject({ id: 1, symbol: "BTC", rank: 1 });
    expect(rows[0].price).toBeGreaterThan(1000);
    expect(rows.every((r, i) => i === 0 || (r.rank ?? 0) >= (rows[i - 1].rank ?? 0))).toBe(true);
    expect(parseTop10(fx("listings-top10"), 3)).toHaveLength(3);
  });
  it("skips rows without a price instead of inventing one", () => {
    expect(parseTop10([{ id: 1, quote: [{ symbol: "USD" }] }, { id: 2, symbol: "X", quote: [{ symbol: "USD", price: 2 }] }]).map((r) => r.id)).toEqual([2]);
    expect(parseTop10(null)).toEqual([]);
  });
});

describe("altcoin season / CMC20", () => {
  it("reads the altcoin index and classifies it", () => {
    const a = parseAltSeason(fx("altcoin-latest"));
    expect(a?.index).toBeGreaterThanOrEqual(0);
    expect(a?.yearlyHigh).not.toBeNull();
    expect(altSeasonLabel(80)).toBe("altcoin"); expect(altSeasonLabel(10)).toBe("bitcoin"); expect(altSeasonLabel(50)).toBe("neutral");
    expect(parseAltSeason({})).toBeNull(); expect(parseAltSeason({ altcoin_index: 140 })).toBeNull();
  });
  it("reads CMC20 and orders history oldest first", () => {
    const c = parseCmc20(fx("cmc20-latest"));
    expect(c?.value).toBeGreaterThan(0);
    expect(c?.constituents[0].symbol).toBe("BTC");
    const h = parseCmc20Hist([{ value: 2, update_time: "2026-11-02T00:00:00Z" }, { value: 1, update_time: "2026-11-01T00:00:00Z" }, { value: "x" }]);
    expect(h.map((p) => p.v)).toEqual([1, 2]);
    expect(parseCmc20(null)).toBeNull();
    expect(parseAltHist({ points: [{ timestamp: "2026-11-02T00:00:00Z", altcoin_index: 5 }, { timestamp: "2026-11-01T00:00:00Z", altcoin_index: 4 }] }).map((p) => p.v)).toEqual([4, 5]);
  });
});

describe("market cap series (global-metrics historical)", () => {
  const s = parseMcapSeries(fx("global-historical"));
  it("parses oldest first with volume", () => {
    expect(s.length).toBe(12);
    expect(s[0].t).toBeLessThan(s[s.length - 1].t);
    expect(s[0].cap).toBeGreaterThan(1e12);
    expect(s[0].vol).toBeGreaterThan(0);
  });
  it("derives BTC/ETH/others from dominance so they add up to the total", () => {
    for (const p of s) expect((p.btc ?? 0) + (p.eth ?? 0) + (p.others ?? 0)).toBeCloseTo(p.cap, -2);
    expect(s[0].btc! / s[0].cap).toBeGreaterThan(0.4);
  });
  it("slices ranges and computes change", () => {
    expect(lastDays(s, 3).length).toBe(4);
    expect(pctChange(100, 110)).toBeCloseTo(10); expect(pctChange(0, 5)).toBeNull(); expect(pctChange(null, 5)).toBeNull();
    expect(parseMcapSeries({})).toEqual([]);
  });
});

describe("dominance", () => {
  it("splits and refuses impossible input", () => {
    expect(dominanceSplit(57.8, 9.9)).toEqual({ btc: 57.8, eth: 9.9, others: expect.closeTo(32.3, 5) });
    expect(dominanceSplit(80, 30)).toBeNull(); expect(dominanceSplit(null, 5)).toBeNull();
  });
});

describe("open interest (derived)", () => {
  it("keeps only clean pairs and ignores the absurd outliers CMC flags with exclusions", () => {
    const oi = parseOpenInterest(fx("btc-derivatives-pairs"))!;
    expect(oi.totalPairs).toBe(182);
    expect(oi.perpetual.pairs + oi.skipped).toBe(182);
    expect(oi.perpetual.usd).toBeGreaterThan(1e9);
    expect(oi.perpetual.usd).toBeLessThan(5e11); // the 41-trillion WOO X pair carries exclusions and is dropped
    expect(oi.futures.pairs).toBe(0);
  });
  it("sums coins and returns null with no data", () => {
    const a = { perpetual: { usd: 5, pairs: 1 }, futures: { usd: 0, pairs: 0 }, skipped: 1, totalPairs: 2 };
    expect(sumOpenInterest([a, a, null])?.perpetual).toEqual({ usd: 10, pairs: 2 });
    expect(sumOpenInterest([null])).toBeNull();
    expect(parseOpenInterest({})).toBeNull();
  });
  it("skips outlier-flagged and negative rows", () => {
    const d = { market_pairs: [
      { category: "perpetual", outlier_detected: true, exclusions: [], quotes: [{ open_interest: 9 }] },
      { category: "perpetual", outlier_detected: false, exclusions: [], quotes: [{ open_interest: -1 }] },
      { category: "futures", outlier_detected: false, exclusions: [], quotes: [{ open_interest: 7 }] },
    ] };
    const o = parseOpenInterest(d)!;
    expect(o.perpetual.usd).toBe(0); expect(o.futures.usd).toBe(7); expect(o.skipped).toBe(2);
  });
});

describe("ETF net flow (website data-api)", () => {
  it("parses string timestamps, sums the window and keeps the latest day", () => {
    const e = parseEtf(fx("etf-netflow"))!;
    expect(e.days.length).toBeGreaterThan(10);
    expect(e.latest.t).toBe(Math.max(...e.days.map((d) => d.t)));
    expect(e.sum).toBeCloseTo(e.days.reduce((s, d) => s + d.total, 0));
    expect(parseEtf({ points: [] })).toBeNull(); expect(parseEtf(null)).toBeNull();
  });
});

describe("Volmex implied volatility (website data-api)", () => {
  it("returns BTC/ETH values, our own change over the window, and a downsampled series", () => {
    const v = parseVolmex(fx("volmex"), 40)!;
    expect(v.btc).toBeGreaterThan(0); expect(v.eth).toBeGreaterThan(0);
    expect(v.points.length).toBeLessThanOrEqual(41);
    expect(v.windowDays).toBeGreaterThan(5);
    expect(v.btcChg).toBeCloseTo(((v.btc / v.points[0].btc) - 1) * 100, 0);
    expect(parseVolmex({ points: [] })).toBeNull();
  });
});

describe("helpers", () => {
  it("maps Fear & Greed to a gauge angle", () => { expect(gaugeAngle(0)).toBe(-90); expect(gaugeAngle(50)).toBe(0); expect(gaugeAngle(100)).toBe(90); expect(gaugeAngle(250)).toBe(90); });
  it("formats age and compact USD", () => {
    expect(fmtAgo(7)).toBe("7s"); expect(fmtAgo(75)).toBe("1m 15s"); expect(fmtAgo(7300)).toBe("2h");
    expect(compactUsd(1_934_000_000_000)).toBe("$1.93T"); expect(compactUsd(87_490_000_000)).toBe("$87.49B"); expect(compactUsd(-196_720_000)).toBe("-$196.72M"); expect(compactUsd(null)).toBe("—");
  });
});
