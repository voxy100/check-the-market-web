import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { searchRows, resolveCoin } from "@/lib/search";

const map = JSON.parse(readFileSync("data/map.json", "utf8"));
describe("search over the committed CMC map", () => {
  it("has thousands of active coins", () => expect(map.rows.length).toBeGreaterThan(5000));
  it("exact symbol wins, then by CMC rank", () => {
    expect(searchRows(map.rows, "btc")[0].id).toBe(1);
    expect(searchRows(map.rows, "$ETH")[0].id).toBe(1027);
    expect(searchRows(map.rows, "sol")[0].id).toBe(5426);
  });
  it("finds by name prefix and by CMC id", () => {
    expect(searchRows(map.rows, "ethere")[0].id).toBe(1027);
    expect(searchRows(map.rows, "5426")[0].id).toBe(5426);
  });
  it("resolves route segments", () => {
    expect(resolveCoin(map.rows, "bitcoin")![0]).toBe(1);
    expect(resolveCoin(map.rows, "1027")![0]).toBe(1027);
    expect(resolveCoin(map.rows, "doge")![0]).toBe(74);
    expect(resolveCoin(map.rows, "999999999")).toBeNull();
  });
});
