import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync } from "node:fs";

const calls: any[] = [];
let mode: "ok" | "403" | "500" = "ok";
let left: number | null = null;
vi.mock("@/lib/cmc", () => ({
  CREDIT_RESERVE: 3000,
  creditsLeft: () => left,
  cmcGet: async (endpoint: string, params: any, opts: any) => {
    calls.push({ endpoint, params, opts });
    const rc = (status: number) => ({ id: "r", label: "x", endpoint, params, url: "u", curl: "curl", httpStatus: status, errorCode: status === 200 ? 0 : 1006, errorMessage: null, creditCount: status === 200 ? 2 : 0, cmcTimestamp: null, fetchedAt: new Date().toISOString(), sha256: "", cached: false, fixture: false, source: "pro", responsePreview: "" });
    if (left != null && left <= 3000) return { ok: false, data: null, receipt: { ...rc(0), errorCode: "BUDGET_GUARD" }, status: {} };
    if (mode === "ok" && opts?.allowKey !== false) {
      const data = endpoint.includes("global-metrics") ? JSON.parse(readFileSync("tests/fixtures/overview/global-1h-sample.json", "utf8")) : JSON.parse(readFileSync("tests/fixtures/overview/coin-15m-sample.json", "utf8"));
      return { ok: true, data, receipt: rc(200), status: {} };
    }
    return { ok: false, data: null, receipt: rc(mode === "403" ? 403 : 500), status: {} };
  },
}));

beforeEach(() => { calls.length = 0; mode = "ok"; left = null; (globalThis as any).__intradayMem?.clear(); (globalThis as any).__intradaySpend = undefined; });

describe("intraday series (server)", () => {
  it("requests the right interval and a bucket-aligned window, then serves the cache without a second call", async () => {
    const { getMcapRange, getPriceRange } = await import("@/lib/intraday");
    const a = await getMcapRange("1w");
    expect(a.unavailable).toBeNull(); expect(a.points.length).toBe(16);
    expect(calls[0].endpoint).toBe("/v1/global-metrics/quotes/historical");
    expect(calls[0].params.interval).toBe("1h");
    expect(Date.parse(calls[0].params.time_end) % 3600_000).toBe(0);
    await getMcapRange("1w");
    expect(calls).toHaveLength(1);
    const p = await getPriceRange(1, "24h");
    expect(p.points[0][2]).toBe("p");
    expect(calls[1].endpoint).toBe("/v3/cryptocurrency/quotes/historical");
    expect(calls[1].params).toMatchObject({ id: 1, interval: "15m", convert: "USD" });
  });
  it("reports a plan refusal as unavailable (no fake data)", async () => {
    mode = "403";
    const { getPriceRange } = await import("@/lib/intraday");
    const r = await getPriceRange(1, "1m");
    expect(r.unavailable).toBe("plan"); expect(r.points).toEqual([]);
  });
  it("other upstream errors are 'error'", async () => {
    mode = "500";
    const { getMcapRange } = await import("@/lib/intraday");
    expect((await getMcapRange("24h")).unavailable).toBe("error");
  });
  it("reports 'reserve' when the credit guard refuses the key (keyless also unavailable)", async () => {
    left = 2900;
    const { getMcapRange } = await import("@/lib/intraday");
    expect((await getMcapRange("24h")).unavailable).toBe("reserve");
  });
  it("stops spending once today's budget is used and keeps serving the last good copy as stale", async () => {
    const { getPriceRange, INTRADAY_DAILY_CREDITS } = await import("@/lib/intraday");
    await getPriceRange(1, "1w"); // cached
    (globalThis as any).__intradaySpend = { day: new Date().toISOString().slice(0, 10), credits: INTRADAY_DAILY_CREDITS };
    const fresh = await getPriceRange(1, "1m"); // no copy yet -> asked keyless-only, which failed here
    expect(calls.at(-1).opts.allowKey).toBe(false);
    expect(fresh.unavailable).toBe("budget");
    mode = "500";
    const n = calls.length;
    // expire the 1w copy then ask again: refused refresh returns the stale copy
    const mem: Map<string, any> = (globalThis as any).__intradayMem;
    mem.get("price:1:1w").at -= 2 * 3600_000;
    const stale = await getPriceRange(1, "1w");
    expect(stale.stale).toBe(true); expect(stale.unavailable).toBeNull(); expect(stale.points.length).toBe(16);
    expect(calls).toHaveLength(n + 1);
  });
});
