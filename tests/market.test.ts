import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fearGreedLabel, parseFearGreed, parseGlobalMetrics, parseListings, pickQuote } from "@/lib/market";

function fixture(name: string) {
  return JSON.parse(readFileSync(`fixtures/live/${name}.json`, "utf8")).response.data;
}

describe("parseFearGreed", () => {
  it("reads the committed live fixture", () => {
    const fg = parseFearGreed(fixture("v3-fear-and-greed-latest__"));
    expect(fg).toMatchObject({ value: 11, classification: "Extreme fear" });
    expect(fg?.updated).toBeTruthy();
  });
  it("returns null rather than inventing a reading", () => {
    expect(parseFearGreed(null)).toBeNull();
    expect(parseFearGreed({})).toBeNull();
    expect(parseFearGreed({ value: 50 })).toBeNull();
    expect(parseFearGreed({ value_classification: "Fear" })).toBeNull();
  });
  it("translates known CMC labels and leaves unknown ones alone", () => {
    expect(fearGreedLabel("Extreme fear", "id")).toBe("Ketakutan ekstrem");
    expect(fearGreedLabel("Mysterious Mood", "id")).toBe("Mysterious Mood");
  });
});

describe("parseGlobalMetrics", () => {
  it("reads USD fixture: cap, volume, dominance", () => {
    const g = parseGlobalMetrics(fixture("v1-global-metrics-quotes-latest__convert=USD"), "USD");
    expect(g?.marketCap).toBeGreaterThan(1e12);
    expect(g?.volume24h).toBeGreaterThan(1e9);
    expect(g?.btcDominance).toBeGreaterThan(10);
    expect(g?.ethDominance).toBeGreaterThan(1);
    expect(g?.activeCryptos).toBeGreaterThan(1000);
    expect(g?.activeExchanges).toBe(989);
  });
  it("reads active_exchanges from the same payload in IDR (currency-independent)", () => {
    const usd = parseGlobalMetrics(fixture("v1-global-metrics-quotes-latest__convert=USD"), "USD");
    const idr = parseGlobalMetrics(fixture("v1-global-metrics-quotes-latest__convert=IDR"), "IDR");
    expect(idr?.activeExchanges).toBe(usd?.activeExchanges);
    expect(idr?.activeExchanges).toBe(989);
  });
  it("does not invent activeExchanges or a DEX-pair total", () => {
    const g = parseGlobalMetrics({ btc_dominance: 50, quote: { USD: { total_market_cap: 1, total_volume_24h: 1 } } }, "USD");
    expect(g?.activeExchanges).toBeNull();
    expect(g).not.toHaveProperty("dexPairs");
    // The live global-metrics fixture has DEX *currencies* and all-market *pairs*,
    // but no field that is a DEX-pair count, so the parser must not invent one.
    const raw = fixture("v1-global-metrics-quotes-latest__convert=USD");
    expect(raw.active_exchanges).toBe(989);
    expect(raw).not.toHaveProperty("dex_pairs");
    expect(raw).not.toHaveProperty("active_dex_pairs");
    expect(typeof raw.total_crypto_dex_currencies).toBe("number");
    expect(typeof raw.active_market_pairs).toBe("number");
  });
  it("reads IDR fixture market cap", () => {
    const g = parseGlobalMetrics(fixture("v1-global-metrics-quotes-latest__convert=IDR"), "IDR");
    expect(g?.marketCap).toBeGreaterThan(1e15);
  });
  it("returns null on an empty payload", () => {
    expect(parseGlobalMetrics(null, "USD")).toBeNull();
    expect(parseGlobalMetrics({}, "USD")).toBeNull();
  });
});

describe("parseListings + pickQuote", () => {
  it("merges USD and IDR v3 listings by id", () => {
    const coins = parseListings(
      fixture("v3-cryptocurrency-listings-latest__convert=USD&limit=8"),
      fixture("v3-cryptocurrency-listings-latest__convert=IDR&limit=8"),
    );
    expect(coins.length).toBe(8);
    expect(coins[0]).toMatchObject({ id: 1, symbol: "BTC", slug: "bitcoin", rank: 1 });
    expect(coins[0].priceUsd).toBeGreaterThan(1000);
    expect(coins[0].priceIdr).toBeGreaterThan(1e7);
    expect(typeof coins[0].change24h).toBe("number");
  });
  it("picks a v3 array quote and a v1 object quote", () => {
    expect(pickQuote({ quote: [{ symbol: "USD", price: 1 }, { symbol: "IDR", price: 2 }] }, "IDR").price).toBe(2);
    expect(pickQuote({ quote: { USD: { price: 3 } } }, "USD").price).toBe(3);
    expect(pickQuote(null, "USD")).toBeNull();
  });
  it("skips malformed rows instead of inventing coins", () => {
    expect(parseListings([{ name: "no-id" }], null)).toEqual([]);
    expect(parseListings(null, null)).toEqual([]);
  });
});
