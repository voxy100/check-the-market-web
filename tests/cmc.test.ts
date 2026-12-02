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
