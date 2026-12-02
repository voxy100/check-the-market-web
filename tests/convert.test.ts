import { describe, it, expect } from "vitest";
import { parseAmount, parseConversion } from "@/lib/convert";
import { resolveAsset } from "@/lib/resolve";
import type { MapRow } from "@/lib/data";

describe("parseAmount", () => {
  it.each([
    ["2", 2], ["0.5", 0.5], ["1,5", 1.5], ["1.000.000", 1_000_000], ["1,000,000", 1_000_000], ["1.000.000,25", 1_000_000.25],
    ["1jt", 1e6], ["2,5jt", 2.5e6], ["500rb", 5e5], ["1 juta", 1e6], ["Rp 1.000.000", 1e6], ["3k", 3000], ["1,234.5", 1234.5],
  ])("%s -> %d", (raw, want) => expect(parseAmount(raw)).toBeCloseTo(want, 6));
  it("rejects junk", () => { expect(parseAmount("abc")).toBeNull(); expect(parseAmount("0")).toBeNull(); });
});

describe("parseConversion", () => {
  it.each([
    ["2 BTC to IDR", { amount: 2, from: "BTC", to: "IDR" }],
    ["2 btc ke idr", { amount: 2, from: "BTC", to: "IDR" }],
    ["1jt IDR ke ETH", { amount: 1e6, from: "IDR", to: "ETH" }],
    ["Rp 500.000 ke btc", { amount: 5e5, from: "IDR", to: "BTC" }],
    ["10 $SOL in $BTC", { amount: 10, from: "SOL", to: "BTC" }],
    ["0.25 eth = usd", { amount: 0.25, from: "ETH", to: "USD" }],
    ["1jt ke eth", { amount: 1e6, from: "IDR", to: "ETH" }],
    ["1 juta to btc", { amount: 1e6, from: "IDR", to: "BTC" }],
    ["1k usdt to idr", { amount: 1000, from: "USDT", to: "IDR" }],
  ])("%s", (q, want) => expect(parseConversion(q)).toEqual(want));
  it("returns null without a target", () => expect(parseConversion("2 btc")).toBeNull());
});

describe("resolveAsset", () => {
  const rows: MapRow[] = [[1, "Bitcoin", "BTC", "bitcoin", 1, null], [24478, "Pepe", "PEPE", "pepe", 44, "ETH"], [22454, "PepePAD", "PEPE", "pepepad", 3000, "BNB"]];
  it("treats IDR / Rupiah as fiat 2794", () => {
    expect(resolveAsset(rows, "idr")).toMatchObject({ kind: "fiat", id: 2794 });
    expect(resolveAsset(rows, "rupiah")).toMatchObject({ kind: "fiat", id: 2794 });
  });
  it("picks the highest-ranked coin for a shared symbol", () => expect(resolveAsset(rows, "pepe")!.id).toBe(24478));
  it("returns null for unknown", () => expect(resolveAsset(rows, "zzzzzz")).toBeNull());
});
