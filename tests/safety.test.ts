import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { isNativeCoin, lookalikesFromSearch, parseSecurity, primaryContract } from "@/lib/safety";

function fixture(name: string) {
  return JSON.parse(readFileSync(`fixtures/live/${name}.json`, "utf8")).response.data;
}

const btc = fixture("v2-cryptocurrency-info__id=1")["1"];
const eth = fixture("v2-cryptocurrency-info__id=1027")["1027"];
const pepe = fixture("v2-cryptocurrency-info__id=24478")["24478"];

describe("isNativeCoin / primaryContract", () => {
  it("treats BTC as a native coin with no contract to scan", () => {
    expect(isNativeCoin(btc)).toBe(true);
    expect(primaryContract(btc)).toBeNull();
  });
  it("treats ETH as a native coin even though wrapped contracts are listed", () => {
    expect(eth.platform.token_address.toLowerCase()).toMatch(/^0xe+$/);
    expect(isNativeCoin(eth)).toBe(true);
    expect(primaryContract(eth)).toBeNull();
    expect(Array.isArray(eth.contract_address) && eth.contract_address.length > 0).toBe(true);
  });
  it("reads PEPE's Ethereum contract from platform.token_address", () => {
    expect(isNativeCoin(pepe)).toBe(false);
    const c = primaryContract(pepe);
    expect(c).toMatchObject({ platformSlug: "ethereum", address: "0x6982508145454ce325ddbe47a25d4ec3d2311933" });
  });
});

describe("parseSecurity", () => {
  const contract = primaryContract(pepe)!;
  const search = fixture("v1-dex-search__limit=8&q=PEPE");
  it("uses CMC's securityLevel as the verdict and lists raw flags", () => {
    const r = parseSecurity(fixture("v1-dex-security-detail__address=0x6982508145454ce325ddbe47a25d4ec3d2311933&platformName=ethereum"), contract, search);
    expect(r.status).toBe("ok");
    expect(r.verdict).toBe("Safe");
    expect(r.source).toBe("BINANCE");
    expect(r.buyTax).toBe("0");
    expect(r.hits.some((h) => h.riskCode === "blacklist_function")).toBe(true);
    expect(r.flags.find((f) => f.key === "honeypotStatus")?.value).toBe("Unknown");
  });
  it("surfaces lookalikes from DEX search with a different contract", () => {
    const r = parseSecurity(fixture("v1-dex-security-detail__address=0x6982508145454ce325ddbe47a25d4ec3d2311933&platformName=ethereum"), contract, search);
    expect(r.lookalikes.length).toBeGreaterThan(0);
    expect(r.lookalikes.every((x) => x.address.toLowerCase() !== contract.address.toLowerCase())).toBe(true);
    expect(r.lookalikes.some((x) => /jason furie/i.test(x.name))).toBe(true);
    expect(r.warnings.some((w) => /other token/i.test(w))).toBe(true);
  });
  it("does not invent a verdict when the API returns nothing", () => {
    expect(parseSecurity(null, contract).verdict).toBeNull();
    expect(parseSecurity([], contract).status).toBe("no-data");
    expect(parseSecurity([{ tokenContractAddress: contract.address, exist: false }], contract).status).toBe("no-data");
    expect(parseSecurity([{ tokenContractAddress: contract.address }], contract).status).toBe("no-data");
  });
});

describe("lookalikesFromSearch", () => {
  it("drops the scanned contract itself", () => {
    const list = lookalikesFromSearch(fixture("v1-dex-search__limit=8&q=PEPE"), "0x6982508145454ce325ddbe47a25d4ec3d2311933");
    expect(list.every((x) => x.address.toLowerCase() !== "0x6982508145454ce325ddbe47a25d4ec3d2311933")).toBe(true);
  });
});
