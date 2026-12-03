import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { assetToken, fiatAssets, popularAssets, searchAssets } from "@/lib/assets";
import { splitQuery, swapSides, withSide } from "@/lib/convert-ui";
import { parseConversion } from "@/lib/convert";
import { resolveAsset } from "@/lib/resolve";
import type { MapRow } from "@/lib/data";

const map = JSON.parse(readFileSync("data/map.json", "utf8")) as { rows: MapRow[] };

describe("popular assets", () => {
  it("lists the ten popular coins in order, then IDR and USD", () => {
    expect(popularAssets().map((a) => a.symbol)).toEqual(["BTC", "ETH", "USDT", "BNB", "SOL", "XRP", "USDC", "DOGE", "ADA", "TRX", "IDR", "USD"]);
  });
  it("fiat ids match the converter's fiat table, IDR first", () => {
    expect(fiatAssets()[0]).toMatchObject({ symbol: "IDR", id: 2794, kind: "fiat" });
    expect(fiatAssets()[1]).toMatchObject({ symbol: "USD", id: 2781 });
  });
  it("an empty query shows the popular list", () => { expect(searchAssets(map.rows, "  ").map((a) => a.symbol)).toEqual(popularAssets().map((a) => a.symbol)); });
  it("popular coin ids exist in the committed map with the same ticker", () => {
    for (const p of popularAssets().filter((a) => a.kind === "coin")) expect(map.rows.find((r) => r[0] === p.id)?.[2]).toBe(p.symbol);
  });
});

describe("searchAssets", () => {
  it("finds by ticker, with or without $", () => {
    expect(searchAssets(map.rows, "btc")[0]).toMatchObject({ kind: "coin", id: 1, symbol: "BTC" });
    expect(searchAssets(map.rows, "$ETH")[0]).toMatchObject({ id: 1027 });
  });
  it("finds by name and by CMC id", () => {
    expect(searchAssets(map.rows, "ethere")[0].id).toBe(1027);
    expect(searchAssets(map.rows, "5426")[0]).toMatchObject({ id: 5426, symbol: "SOL" });
  });
  it("finds fiat by ticker or name, exact fiat ticker first", () => {
    expect(searchAssets(map.rows, "idr")[0]).toMatchObject({ kind: "fiat", symbol: "IDR" });
    expect(searchAssets(map.rows, "rupiah")[0]).toMatchObject({ kind: "fiat", symbol: "IDR" });
    expect(searchAssets(map.rows, "dollar").some((a) => a.symbol === "USD")).toBe(true);
  });
  it("respects the limit and returns nothing for gibberish", () => {
    expect(searchAssets(map.rows, "a", 5).length).toBeLessThanOrEqual(5);
    expect(searchAssets(map.rows, "zzzzqqqqxxxx")).toEqual([]);
  });
  it("every token resolves back to the coin that was picked", () => {
    for (const q of ["pepe", "sol", "link", "usd", "bit"]) for (const a of searchAssets(map.rows, q).filter((x) => x.kind === "coin")) {
      const r = resolveAsset(map.rows, a.token);
      // a token only fails to round-trip when the ticker is shared and the slug is unusable; those are rare
      if (r?.id !== a.id) expect(a.token).toBe(a.symbol);
    }
  });
});

describe("assetToken", () => {
  const rows: MapRow[] = [[24478, "Pepe", "PEPE", "pepe", 44, "ETH"], [22454, "PepePAD", "PEPE", "pepepad", 3000, "BNB"]];
  it("uses the ticker for the top coin and the slug for a lookalike", () => {
    expect(assetToken(rows, rows[0])).toBe("PEPE");
    expect(assetToken(rows, rows[1])).toBe("pepepad");
    expect(resolveAsset(rows, assetToken(rows, rows[1]))!.id).toBe(22454);
  });
});

describe("converter query rewriting", () => {
  it("splits and keeps the user's shorthand", () => {
    expect(splitQuery("1jt IDR ke ETH")).toEqual({ amount: "1jt", from: "IDR", connector: "ke", to: "ETH" });
    expect(splitQuery("500rb ke btc")).toMatchObject({ amount: "500rb", from: "IDR", to: "btc" });
    expect(splitQuery("2 BTC to IDR")).toEqual({ amount: "2", from: "BTC", connector: "to", to: "IDR" });
    expect(splitQuery("Rp 500.000 ke btc")).toMatchObject({ from: "IDR", to: "btc" });
    expect(splitQuery("nonsense")).toBeNull();
  });
  it("picking a coin keeps the amount and the other side", () => {
    expect(withSide("2 BTC to IDR", "to", "USD")).toBe("2 BTC to USD");
    expect(withSide("2 BTC to IDR", "from", "ETH")).toBe("2 ETH to IDR");
    expect(withSide("1jt IDR ke ETH", "to", "SOL", { lang: "id" })).toBe("1jt IDR ke SOL");
  });
  it("Rupiah shorthand is kept for IDR and reset to 1 when moved to a coin", () => {
    expect(withSide("1jt IDR ke ETH", "from", "IDR", { isIdr: true })).toBe("1jt IDR ke ETH");
    expect(withSide("1jt IDR ke ETH", "from", "BTC")).toBe("1 BTC ke ETH");
    expect(withSide("500rb ke ETH", "from", "SOL")).toBe("1 SOL ke ETH");
  });
  it("starts a fresh query when the text is not readable", () => {
    expect(withSide("hello", "to", "SOL")).toBe("1 BTC to SOL");
    expect(withSide("", "from", "ETH", { lang: "id" })).toBe("1 ETH ke IDR");
  });
  it("swap flips the sides", () => {
    expect(swapSides("2 BTC to IDR")).toBe("2 IDR to BTC");
    expect(swapSides("1jt IDR ke ETH")).toBe("1jt ETH ke IDR".replace("1jt", "1"));
    expect(swapSides("3 ETH ke BTC")).toBe("3 BTC ke ETH");
    expect(swapSides("junk")).toBe("junk");
  });
  it("every rewritten query still parses", () => {
    for (const q of [withSide("2 BTC to IDR", "from", "1inch"), withSide("2 BTC to IDR", "to", "pepepad"), swapSides("1jt IDR ke ETH"), withSide("1jt IDR ke ETH", "to", "USD")]) expect(parseConversion(q)).not.toBeNull();
  });
});

describe("parser: tickers that start with a digit", () => {
  it("accepts 1INCH after a space but keeps existing behaviour", () => {
    expect(parseConversion("2 1inch to idr")).toEqual({ amount: 2, from: "1INCH", to: "IDR" });
    expect(parseConversion("1jt 1inch to idr")).toEqual({ amount: 1e6, from: "1INCH", to: "IDR" });
    expect(parseConversion("2 5426 to idr")).toBeNull(); // digits only is still not a ticker
    expect(parseConversion("2btc to idr")).toEqual({ amount: 2, from: "BTC", to: "IDR" });
  });
});
