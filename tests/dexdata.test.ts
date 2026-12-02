import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { parseDexPools, parseDexToken } from "@/lib/dexdata";

function fixture(name: string) {
  return JSON.parse(readFileSync(`fixtures/live/${name}.json`, "utf8")).response.data;
}

const token = fixture("v1-dex-token__address=0x6982508145454ce325ddbe47a25d4ec3d2311933&platform=ethereum");
const pools = fixture("v1-dex-token-pools__address=0x6982508145454ce325ddbe47a25d4ec3d2311933&limit=8&platform=ethereum");

describe("parseDexToken", () => {
  it("reads PEPE price, 24h volume, liquidity and chain from the live fixture", () => {
    const t = parseDexToken(token);
    expect(t).toMatchObject({ symbol: "PEPE", chain: "Ethereum", address: "0x6982508145454ce325ddbe47a25d4ec3d2311933" });
    expect(t!.priceUsd).toBeGreaterThan(0);
    expect(t!.priceUsd!).toBeLessThan(0.01);
    expect(t!.volume24h).toBeGreaterThan(1000);
    expect(t!.liquidityUsd).toBeGreaterThan(1000);
    expect(t!.change24h).not.toBeNull();
    // fraction -0.0277 becomes percent
    expect(Math.abs(t!.change24h!)).toBeGreaterThan(0.1);
    expect(Math.abs(t!.change24h!)).toBeLessThan(50);
  });
  it("returns null rather than inventing a token", () => {
    expect(parseDexToken(null)).toBeNull();
    expect(parseDexToken({})).toBeNull();
    expect(parseDexToken([])).toBeNull();
  });
});

describe("parseDexPools", () => {
  it("reads pool address, DEX name, pair and liquidity", () => {
    const rows = parseDexPools(pools, "Ethereum");
    expect(rows.length).toBeGreaterThan(0);
    const uni = rows.find((r) => /uniswap v2/i.test(r.dex));
    expect(uni).toBeTruthy();
    expect(uni!.pool).toMatch(/^0x/i);
    expect(uni!.base && uni!.quote).toBeTruthy();
    expect(uni!.liquidityUsd).toBeGreaterThan(1000);
    expect(uni!.chain).toBeTruthy();
  });
  it("returns an empty list when the API returns nothing", () => {
    expect(parseDexPools(null)).toEqual([]);
    expect(parseDexPools([])).toEqual([]);
  });
});
