import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { compactNum, EMPTY_FEED, engagementScore, extractTickers, filterByAccount, fmtUtc, isSafePostUrl, parseFeed, previewPosts, rankPosts, scannedAccountCount, timeAgo, topTickers, truncateText } from "@/lib/news";

const mk = (id: string, handle: string, at: string, extra: any = {}) => ({ id, author: { id: "1", handle, name: handle, avatar: null }, text: "t " + id, lang: null, created_at: at, metrics: { likes: 1, reposts: 0, replies: 0, quotes: 0, views: 0 }, media: null, link_title: null, url: `https://x.com/${handle}/status/${id}`, ...extra });
const feed = parseFeed({
  generated_at: "2026-12-03T06:00:00Z", window_hours: 48, source: "s", unresolved: [],
  accounts: [{ id: "1", handle: "a", name: "A", avatar: null, count: 9 }, { id: "2", handle: "b", name: "B", avatar: null, count: 9 }],
  posts: [mk("10001", "a", "2026-12-03T01:00:00Z"), mk("10002", "a", "2026-12-03T03:00:00Z"), mk("10003", "a", "2026-12-03T04:00:00Z"), mk("10004", "b", "2026-12-03T02:00:00Z")],
});

describe("parseFeed", () => {
  it("sorts newest first and recounts per account", () => {
    expect(feed.posts.map((p) => p.id)).toEqual(["10003", "10002", "10004", "10001"]);
    expect(feed.accounts.map((a) => a.count)).toEqual([3, 1]);
  });
  it("returns an empty feed for junk input", () => {
    expect(parseFeed(null)).toEqual(EMPTY_FEED);
    expect(parseFeed({ posts: "no" }).posts).toEqual([]);
    expect(parseFeed({}).generated_at).toBe("");
  });
  it("drops posts whose link is not that post's own x.com url", () => {
    const f = parseFeed({ posts: [mk("10005", "a", "2026-12-03T01:00:00Z", { url: "https://evil.example/x" }), mk("10006", "a", "2026-12-03T01:00:00Z", { url: "https://x.com/a/status/99999" }), mk("10007", "a", "2026-12-03T01:00:00Z", { url: "https://x.com/other/status/10007" }), mk("10008", "a", "2026-12-03T01:00:00Z")] });
    expect(f.posts.map((p) => p.id)).toEqual(["10008"]);
  });
  it("drops unsafe image hosts but keeps the post", () => {
    const f = parseFeed({ posts: [mk("10009", "a", "2026-12-03T01:00:00Z", { media: { type: "photo", url: "https://evil.example/i.jpg", count: 1 }, author: { id: "1", handle: "a", name: "A", avatar: "http://x.y/z.jpg" } })] });
    expect(f.posts[0].media).toBeNull();
    expect(f.posts[0].author.avatar).toBeNull();
  });
  it("drops posts with an invalid handle", () => {
    expect(parseFeed({ posts: [mk("10010", "bad handle!", "2026-12-03T01:00:00Z")] }).posts).toEqual([]);
  });
  it("isSafePostUrl checks handle case-insensitively", () => {
    expect(isSafePostUrl(mk("10011", "Abc", "2026-12-03T01:00:00Z", { url: "https://x.com/abc/status/10011" }))).toBe(true);
  });
});

describe("filters and previews", () => {
  it("filters by account, and shows everything for an unknown handle", () => {
    expect(filterByAccount(feed, "B").map((p) => p.id)).toEqual(["10004"]);
    expect(filterByAccount(feed, "nobody")).toHaveLength(4);
    expect(filterByAccount(feed, null)).toHaveLength(4);
  });
  it("preview caps posts per account", () => {
    expect(previewPosts(feed, 6, 2).map((p) => p.id)).toEqual(["10003", "10002", "10004"]);
    expect(previewPosts(feed, 2, 2)).toHaveLength(2);
  });
  it("an empty feed gives empty results", () => {
    expect(previewPosts(EMPTY_FEED)).toEqual([]);
    expect(filterByAccount(EMPTY_FEED, "a")).toEqual([]);
  });
});

describe("formatting", () => {
  const now = Date.parse("2026-12-03T06:00:00Z");
  it("time ago in English and Bahasa Indonesia", () => {
    expect(timeAgo("2026-12-03T05:59:40Z", now)).toBe("just now");
    expect(timeAgo("2026-12-03T05:15:00Z", now)).toBe("45m ago");
    expect(timeAgo("2026-12-03T01:00:00Z", now)).toBe("5h ago");
    expect(timeAgo("2026-12-01T05:00:00Z", now)).toBe("2d ago");
    expect(timeAgo("2026-12-03T05:15:00Z", now, "id")).toBe("45 mnt lalu");
    expect(timeAgo("2026-12-03T01:00:00Z", now, "id")).toBe("5 jam lalu");
    expect(timeAgo("2026-12-01T05:00:00Z", now, "id")).toBe("2 hari lalu");
    expect(timeAgo("garbage", now)).toBe("");
  });
  it("UTC label", () => { expect(fmtUtc("2026-12-03T05:42:47.000Z")).toBe("2026-12-03 05:42 UTC"); });
  it("compact numbers", () => { expect(compactNum(52829)).toBe("52.8K"); expect(compactNum(0)).toBe("0"); });
  it("truncates at a word boundary", () => {
    expect(truncateText("short")).toBe("short");
    const out = truncateText("word ".repeat(200), 50);
    expect(out.length).toBeLessThanOrEqual(51);
    expect(out.endsWith("…")).toBe(true);
  });
});

describe("scannedAccountCount", () => {
  it("is the accounts list length, including accounts with 0 posts", () => {
    expect(scannedAccountCount(feed)).toBe(2);
    expect(scannedAccountCount(EMPTY_FEED)).toBe(0);
    const zero = parseFeed({
      generated_at: "2026-12-03T06:00:00Z", window_hours: 48, source: "s",
      accounts: [{ id: "1", handle: "a", name: "A", avatar: null, count: 0 }, { id: "9", handle: "quiet", name: "Q", avatar: null, count: 0 }],
      posts: [],
    });
    expect(scannedAccountCount(zero)).toBe(2);
    expect(zero.accounts.every((a) => a.count === 0)).toBe(true);
  });
});

describe("committed snapshot data/news-feed.json", () => {
  const raw = JSON.parse(readFileSync("data/news-feed.json", "utf8"));
  const parsed = parseFeed(raw);
  it("has a generated_at and every post survives the safety parse", () => {
    expect(Number.isFinite(Date.parse(raw.generated_at))).toBe(true);
    expect(parsed.posts.length).toBe(raw.posts.length);
  });
  it("is sorted newest first with unique ids and no replies or t.co links", () => {
    const ids = parsed.posts.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (let i = 1; i < parsed.posts.length; i++) expect(parsed.posts[i - 1].created_at >= parsed.posts[i].created_at).toBe(true);
    for (const p of parsed.posts) expect(p.text).not.toMatch(/https:\/\/t\.co\//);
  });
  it("scanned account count comes from the snapshot accounts list, not a hard-coded number", () => {
    expect(scannedAccountCount(parsed)).toBe(parsed.accounts.length);
    expect(scannedAccountCount(parsed)).toBe(raw.accounts.length);
    expect(scannedAccountCount(parsed)).toBeGreaterThan(0);
    const withPosts = parsed.accounts.filter((a) => a.count > 0).length;
    expect(withPosts).toBeGreaterThan(0);
    expect(withPosts).toBeLessThanOrEqual(scannedAccountCount(parsed));
  });
});

describe("trending", () => {
  const m = (likes: number, reposts: number, replies: number) => ({ likes, reposts, replies, quotes: 99, views: 99999 });
  const f = parseFeed({
    generated_at: "2026-12-03T06:00:00Z",
    accounts: [{ id: "1", handle: "a", name: "A", avatar: null }],
    posts: [
      mk("20001", "a", "2026-12-03T05:00:00Z", { metrics: m(10, 0, 0), text: "$BTC up" }),   // 10
      mk("20002", "a", "2026-12-03T04:00:00Z", { metrics: m(1, 5, 2), text: "$btc and $ETH" }), // 13
      mk("20003", "a", "2026-12-02T05:00:00Z", { metrics: m(500, 0, 0) }),                   // 25h old
      mk("20004", "a", "2026-12-01T05:00:00Z", { metrics: m(900, 0, 0) }),                   // 49h old
      mk("20005", "a", "2026-12-03T03:00:00Z", { metrics: m(10, 0, 0) }),                    // tie with 20001, older
    ],
  });
  it("score is likes + 2 x reposts + replies", () => { expect(engagementScore({ metrics: m(1, 5, 2) })).toBe(13); });
  it("ranks by score within the window before the snapshot, ties to the newer post", () => {
    expect(rankPosts(f.posts, f.generated_at, 24).map((p) => p.id)).toEqual(["20002", "20001", "20005"]);
    expect(rankPosts(f.posts, f.generated_at, 48).map((p) => p.id)).toEqual(["20003", "20002", "20001", "20005"]);
    expect(rankPosts(f.posts, f.generated_at, 48, 2)).toHaveLength(2);
    expect(rankPosts(f.posts, f.generated_at, 24)[0].score).toBe(13);
  });
  it("handles bad reference time and empty input", () => {
    expect(rankPosts(f.posts, "nope")).toEqual([]);
    expect(rankPosts([], f.generated_at)).toEqual([]);
  });
  it("extracts explicit cashtags only", () => {
    expect(extractTickers("$BTC and $eth, also $BTC. Price $100,000 or $5m; bitcoin; a$b; US$XRP")).toEqual(["BTC", "ETH"]);
    expect(extractTickers("($SOL) $PEPE!")).toEqual(["SOL", "PEPE"]);
    expect(extractTickers("no tickers here")).toEqual([]);
  });
  it("counts each ticker once per post and sorts by count", () => {
    const tk = topTickers(rankPosts(f.posts, f.generated_at, 24, 100));
    expect(tk).toEqual([{ ticker: "BTC", count: 2 }, { ticker: "ETH", count: 1 }]);
  });
});

describe("src/config/news-accounts.json", () => {
  const cfg = JSON.parse(readFileSync("src/config/news-accounts.json", "utf8"));
  it("has valid unique handles and sane limits", () => {
    const hs = cfg.accounts.map((a: any) => String(a.handle).toLowerCase());
    expect(hs.length).toBeGreaterThan(0);
    expect(new Set(hs).size).toBe(hs.length);
    for (const h of hs) expect(h).toMatch(/^[a-z0-9_]{1,15}$/);
    expect(cfg.windowHours).toBeGreaterThan(0);
    expect(cfg.perAccount).toBeGreaterThan(0);
  });
  it("every account in the snapshot comes from the config", () => {
    const hs = new Set(cfg.accounts.map((a: any) => String(a.handle).toLowerCase()));
    for (const a of JSON.parse(readFileSync("data/news-feed.json", "utf8")).accounts) expect(hs.has(a.handle.toLowerCase())).toBe(true);
  });
});
