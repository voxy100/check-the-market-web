import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { buildMoversView, looksPegged, MIN_MARKET_CAP_USD, MIN_VOLUME_USD, parseMovers, rankMovers, type Mover } from "@/lib/movers";

const m = (id: number, symbol: string, c24: number | null, c7: number | null, over: Partial<Mover> = {}): Mover => ({
  id, name: symbol, symbol, slug: symbol.toLowerCase(), rank: id, priceUsd: 1, priceIdr: 16000, volumeUsd: 5e6, volumeIdr: 8e10, marketCapUsd: 1e9, change1h: 0, change24h: c24, change7d: c7, stable: false, ...over,
});
const rows = [m(1, "A", 5, -2), m(2, "B", 12, 30), m(3, "C", -9, 4), m(4, "D", -1, -20), m(5, "E", 50, 90, { volumeUsd: 500_000 }), m(6, "F", 40, 1, { marketCapUsd: 1e6 }), m(7, "G", null, null), m(8, "H", 0, 0), m(9, "I", 12, -5)];

describe("rankMovers", () => {
  it("gainers: highest first, only positive, noise removed, ties go to the larger coin", () => {
    expect(rankMovers(rows, "24h", "gainers").map((r) => r.symbol)).toEqual(["B", "I", "A"]);
  });
  it("losers: most negative first, only negative", () => {
    expect(rankMovers(rows, "24h", "losers").map((r) => r.symbol)).toEqual(["C", "D"]);
    expect(rankMovers(rows, "7d", "losers").map((r) => r.symbol)).toEqual(["D", "I", "A"]);
  });
  it("7d window uses the 7d change", () => { expect(rankMovers(rows, "7d", "gainers").map((r) => r.symbol)).toEqual(["B", "C"]); });
  it("drops tiny volume and tiny market cap (E and F would otherwise lead)", () => {
    expect(rankMovers(rows, "24h", "gainers").map((r) => r.symbol)).not.toContain("E");
    expect(rankMovers(rows, "24h", "gainers").map((r) => r.symbol)).not.toContain("F");
    expect(rankMovers(rows, "24h", "gainers", { minVolumeUsd: 0, minMarketCapUsd: 0 })[0].symbol).toBe("E");
  });
  it("ignores missing and zero changes, honours the limit, never mutates input", () => {
    const copy = [...rows];
    expect(rankMovers(rows, "24h", "gainers", { limit: 1 })).toHaveLength(1);
    expect(rankMovers([m(1, "Z", null, null), m(2, "Y", 0, 0)], "24h", "gainers")).toEqual([]);
    expect(rows).toEqual(copy);
  });
  it("buildMoversView is ranked by 24h only, default 7 per side", () => {
    const v = buildMoversView(rows);
    expect(v.gainers[0].symbol).toBe("B");
    expect(v.losers[0].symbol).toBe("C");
    expect(v.gainers).toHaveLength(3);
    const many = Array.from({ length: 12 }, (_, i) => m(100 + i, "G" + i, 20 - i, 1));
    expect(buildMoversView(many).gainers).toHaveLength(7);
    expect(buildMoversView(many).losers).toHaveLength(0);
    expect(buildMoversView(many, 5).gainers).toHaveLength(5);
  });
});

describe("stablecoins", () => {
  it("are never ranked as movers", () => {
    const withStable = [...rows, m(20, "USDX", 0.9, 1.5, { stable: true })];
    expect(rankMovers(withStable, "24h", "gainers").map((r) => r.symbol)).not.toContain("USDX");
  });
  it("looksPegged: about $1 and barely moving only", () => {
    expect(looksPegged(1.0004, 0.01, 0.1)).toBe(true);
    expect(looksPegged(1.0, 4, 0)).toBe(false);     // depeg wobble is real news
    expect(looksPegged(3644, 1.4, 2.4)).toBe(false); // gold token, not $1
    expect(looksPegged(null, 0, 0)).toBe(false);
  });
  it("parseMovers reads the stablecoin tag, with or without a pegged price", () => {
    const usd = [{ id: 1, name: "X", symbol: "X", slug: "x", cmc_rank: 5, tags: ["stablecoin"], quote: [{ symbol: "USD", price: 5, volume_24h: 5e6, market_cap: 1e9, percent_change_24h: 9, percent_change_7d: 9 }] }];
    expect(parseMovers(usd, [])[0].stable).toBe(true);
    expect(parseMovers([{ ...usd[0], tags: [] }], [])[0].stable).toBe(false);
  });
});

describe("parseMovers on the committed top-200 fixtures", () => {
  const load = (c: string) => JSON.parse(readFileSync(`fixtures/live/v3-cryptocurrency-listings-latest__convert=${c}&limit=200.json`, "utf8")).response.data;
  const movers = parseMovers(load("USD"), load("IDR"));
  it("joins 200 coins with USD and IDR prices", () => {
    expect(movers).toHaveLength(200);
    expect(movers[0]).toMatchObject({ id: 1, symbol: "BTC", rank: 1 });
    expect(movers[0].priceIdr! / movers[0].priceUsd!).toBeGreaterThan(10000); // an IDR price, not USD multiplied twice or missing
    expect(movers.every((r) => r.change24h != null)).toBe(true);
    expect(movers.filter((r) => r.stable).length).toBeGreaterThan(5); // USDT, USDC and friends are flagged
    expect(movers.find((r) => r.symbol === "USDT")!.stable).toBe(true);
  });
  it("ranks real data into at most 7 rows per side, by 24h change", () => {
    const v = buildMoversView(movers);
    expect(v.gainers.length).toBeLessThanOrEqual(7);
    expect(v.losers.length).toBeLessThanOrEqual(7);
    for (let i = 1; i < v.gainers.length; i++) expect(v.gainers[i - 1].change24h!).toBeGreaterThanOrEqual(v.gainers[i].change24h!);
    for (let i = 1; i < v.losers.length; i++) expect(v.losers[i - 1].change24h!).toBeLessThanOrEqual(v.losers[i].change24h!);
    for (const r of [...v.gainers, ...v.losers]) { expect(r.volumeUsd!).toBeGreaterThanOrEqual(MIN_VOLUME_USD); expect(r.marketCapUsd!).toBeGreaterThanOrEqual(MIN_MARKET_CAP_USD); expect(r.stable).toBe(false); }
  });
  it("tolerates junk input", () => { expect(parseMovers(null, undefined)).toEqual([]); expect(parseMovers([{ foo: 1 }], [])).toEqual([]); });
});
