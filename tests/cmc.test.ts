import { describe, it, expect, vi, beforeEach } from "vitest";
import { cmcGet, fixtureName, isPlanRefusal } from "@/lib/cmc";
import { normalizePost } from "@/lib/coin";

const FAKE_KEY = "0123456789abcdef0123456789abcdef";

describe("cmcGet", () => {
  beforeEach(() => { process.env.CMC_API_KEY = FAKE_KEY; vi.restoreAllMocks(); });
  it("sends the key as a header only and never puts it in the receipt", async () => {
    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ status: { error_code: 0, credit_count: 1, timestamp: "2026-12-02T00:00:00Z" }, data: { ok: 1, echo: FAKE_KEY } }), { status: 200 }));
    const r = await cmcGet("/v1/test/a", { id: 1 }, { ttlSeconds: 60, label: "t" });
    const [url, init] = spy.mock.calls[0] as [string, RequestInit];
    expect(url).not.toContain(FAKE_KEY);
    expect((init.headers as Record<string, string>)["X-CMC_PRO_API_KEY"]).toBe(FAKE_KEY);
    expect(JSON.stringify(r.receipt)).not.toContain(FAKE_KEY);
    expect(r.receipt.curl).toContain("$CMC_API_KEY");
    expect(r.receipt.creditCount).toBe(1);
    expect(r.ok).toBe(true);
  });
  it("caches by URL", async () => {
    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ status: { error_code: 0 }, data: 1 }), { status: 200 }));
    await cmcGet("/v1/test/b", { id: 2 }, { ttlSeconds: 60, label: "t" });
    const second = await cmcGet("/v1/test/b", { id: 2 }, { ttlSeconds: 60, label: "t" });
    expect(spy).toHaveBeenCalledTimes(1);
    expect(second.receipt.cached).toBe(true);
  });
  it("recognises a plan refusal (403 / 1006)", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ status: { error_code: 1006, error_message: "Your API Key subscription plan doesn't support this endpoint." } }), { status: 403 }));
    const r = await cmcGet("/v1/content/posts/latest", { id: 1 }, { ttlSeconds: 60, label: "t" });
    expect(r.ok).toBe(false);
    expect(isPlanRefusal(r)).toBe(true);
  });
  it("serves committed fixtures without a key", async () => {
    delete process.env.CMC_API_KEY;
    const spy = vi.spyOn(globalThis, "fetch");
    const r = await cmcGet("/v2/tools/price-conversion", { amount: 2, id: 1, convert: "IDR" }, { ttlSeconds: 60, label: "t" });
    expect(spy).not.toHaveBeenCalled();
    expect(r.receipt.fixture).toBe(true);
    expect(r.ok).toBe(true);
    expect((r.data as any).quote.IDR.price).toBeGreaterThan(1e8);
  });
});

describe("fixtureName", () => {
  it("is stable, sorted and ignores the time window", () => {
    expect(fixtureName("/v3/cryptocurrency/quotes/historical", { time_start: "x", id: "1", interval: "daily", convert: "USD" }))
      .toBe("v3-cryptocurrency-quotes-historical__convert=USD&id=1&interval=daily");
  });
});

describe("normalizePost", () => {
  it("maps the documented Content API fields and builds the CMC link", () => {
    const p = normalizePost({ post_id: "381188703", owner: { nickname: "alice" }, text_content: "BTC to the moon", post_time: "1764633600000", like_count: "12", comment_count: "3", bullish: true });
    expect(p).toMatchObject({ id: "381188703", author: "alice", tag: "Bullish", likes: 12, comments: 3, url: "https://coinmarketcap.com/community/post/381188703/" });
    expect(p.time).toBe("2025-12-02T00:00:00.000Z");
  });
  it("leaves engagement null when CMC does not send it", () => {
    expect(normalizePost({ post_id: "1" })).toMatchObject({ likes: null, comments: null, tag: null });
  });
});

describe("cmcGet keyless-first", () => {
  const G = globalThis as any;
  beforeEach(() => { process.env.CMC_API_KEY = FAKE_KEY; vi.restoreAllMocks(); G.__cmcKeylessBlockedUntil = 0; G.__cmcCreditsLeft = undefined; G.__cmcKeylessHits = []; });
  it("stops trying keyless for 5 minutes after a 429 and goes straight to the key", async () => {
    const spy = vi.spyOn(globalThis, "fetch").mockImplementation(async (u: any) => String(u).includes("/public-api/")
      ? new Response(JSON.stringify({ status: { error_code: "1022" } }), { status: 429 })
      : new Response(JSON.stringify({ status: { error_code: 0, credit_count: 1 }, data: 1 }), { status: 200 }));
    await cmcGet("/v3/test/kl-c", {}, { ttlSeconds: 1, label: "t", keyless: true, fallbackTtlSeconds: 600 });
    await cmcGet("/v3/test/kl-d", {}, { ttlSeconds: 1, label: "t", keyless: true, fallbackTtlSeconds: 600 });
    const keylessCalls = spy.mock.calls.filter((c) => String(c[0]).includes("/public-api/")).length;
    expect(keylessCalls).toBe(1); // second request skipped keyless
  });
  it("keeps itself under the anonymous pool: after 9 keyless calls in a minute the next one goes to the key without trying", async () => {
    const spy = vi.spyOn(globalThis, "fetch").mockImplementation(async (u: any) => new Response(JSON.stringify({ status: { error_code: 0, credit_count: String(u).includes("/public-api/") ? 0 : 1 }, data: 1 }), { status: 200 }));
    for (let i = 0; i < 10; i++) await cmcGet(`/v3/test/kl-bucket-${i}`, {}, { ttlSeconds: 60, label: "t", keyless: true, fallbackTtlSeconds: 600 });
    const keyless = spy.mock.calls.filter((c) => String(c[0]).includes("/public-api/")).length;
    expect(keyless).toBe(9); expect(spy).toHaveBeenCalledTimes(10);
  });
  it("refuses the keyed fallback when fewer than the reserve credits are left, and says why", async () => {
    G.__cmcKeylessBlockedUntil = Date.now() + 60000; G.__cmcCreditsLeft = 100;
    const spy = vi.spyOn(globalThis, "fetch");
    const r = await cmcGet("/v3/test/kl-e", {}, { ttlSeconds: 60, label: "t", keyless: true, fallbackTtlSeconds: 600 });
    expect(spy).not.toHaveBeenCalled();
    expect(r.ok).toBe(false); expect(r.receipt.errorCode).toBe("BUDGET_GUARD"); expect(r.receipt.creditCount).toBe(0);
  });
  it("re-tries keyless after the normal ttl when the cached value came from the key, and keeps it if keyless is still down", async () => {
    G.__cmcKeylessBlockedUntil = Date.now() + 60000;
    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ status: { error_code: 0, credit_count: 1 }, data: 7 }), { status: 200 }));
    await cmcGet("/v3/test/kl-f", {}, { ttlSeconds: 0, label: "t", keyless: true, fallbackTtlSeconds: 600 });
    G.__cmcKeylessBlockedUntil = 0;
    spy.mockResolvedValue(new Response(JSON.stringify({ status: { error_code: "1022" } }), { status: 429 }));
    const again = await cmcGet("/v3/test/kl-f", {}, { ttlSeconds: 0, label: "t", keyless: true, fallbackTtlSeconds: 600 });
    expect(again.receipt.cached).toBe(true); expect(again.data).toBe(7);
    expect(spy).toHaveBeenCalledTimes(2); // 1 keyed + 1 failed keyless retry, no second keyed call
  });
  it("uses /public-api with no key header, reports 0 credits, and never calls the keyed URL", async () => {
    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ status: { error_code: 0, credit_count: 1 }, data: [1] }), { status: 200 }));
    const r = await cmcGet("/v3/test/kl-a", { limit: 10 }, { ttlSeconds: 60, label: "t", keyless: true });
    expect(spy).toHaveBeenCalledTimes(1);
    const [url, init] = spy.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/public-api/v3/test/kl-a");
    expect(JSON.stringify(init.headers)).not.toContain("X-CMC_PRO_API_KEY");
    expect(r.receipt.keyless).toBe(true); expect(r.receipt.creditCount).toBe(0);
    expect(r.receipt.curl).not.toContain("X-CMC_PRO_API_KEY");
  });
  it("falls back to the keyed call when keyless is refused, with the longer fallback cache", async () => {
    const spy = vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: { error_code: 429 } }), { status: 429 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: { error_code: 0, credit_count: 1 }, data: 2 }), { status: 200 }));
    const r = await cmcGet("/v3/test/kl-b", {}, { ttlSeconds: 1, label: "t", keyless: true, fallbackTtlSeconds: 900 });
    expect(spy).toHaveBeenCalledTimes(2);
    expect(((spy.mock.calls[1] as [string, RequestInit])[1].headers as Record<string, string>)["X-CMC_PRO_API_KEY"]).toBe(FAKE_KEY);
    expect(r.receipt.keyless).toBeUndefined(); expect(r.receipt.creditCount).toBe(1);
    const again = await cmcGet("/v3/test/kl-b", {}, { ttlSeconds: 1, label: "t", keyless: true, fallbackTtlSeconds: 900 });
    expect(again.receipt.cached).toBe(true); expect(spy).toHaveBeenCalledTimes(2);
  });
});

describe("webGet", () => {
  it("fetches the website data-api with no key, tags the receipt and caches", async () => {
    const { webGet } = await import("@/lib/cmc");
    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ data: { points: [] }, status: { error_code: "0", error_message: "SUCCESS" } }), { status: 200 }));
    const r = await webGet("/data-api/v3/etf/overview/netflow/chart?category=all&range=30d", { ttlSeconds: 60, label: "t" });
    expect(r.ok).toBe(true); expect(r.receipt.source).toBe("web"); expect(r.receipt.creditCount).toBe(0);
    expect(JSON.stringify(spy.mock.calls[0][1])).not.toContain(FAKE_KEY);
    await webGet("/data-api/v3/etf/overview/netflow/chart?category=all&range=30d", { ttlSeconds: 60, label: "t" });
    expect(spy).toHaveBeenCalledTimes(1);
  });
});
