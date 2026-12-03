import type { Lang } from "./format";

export interface NewsAuthor { id: string; handle: string; name: string; avatar: string | null }
export interface NewsMedia { type: "photo" | "video" | "animated_gif" | "link"; url: string; width: number | null; height: number | null; count: number }
export interface NewsPost {
  id: string;
  author: NewsAuthor;
  text: string;
  lang: string | null;
  created_at: string;
  metrics: { likes: number; reposts: number; replies: number; quotes: number; views: number };
  media: NewsMedia | null;
  link_title: string | null;
  url: string;
}
export interface NewsAccount { id: string; handle: string; name: string; avatar: string | null; count: number }
export interface NewsFeed { generated_at: string; window_hours: number; source: string; accounts: NewsAccount[]; unresolved: string[]; posts: NewsPost[] }

export const EMPTY_FEED: NewsFeed = { generated_at: "", window_hours: 48, source: "", accounts: [], unresolved: [], posts: [] };

const HANDLE = /^[A-Za-z0-9_]{1,15}$/;
const POST_URL = /^https:\/\/x\.com\/([A-Za-z0-9_]{1,15})\/status\/(\d{5,25})$/;

/** Only https images on X's own media host are ever rendered. */
export function isSafeMediaUrl(u: unknown): u is string {
  if (typeof u !== "string") return false;
  try { const x = new URL(u); return x.protocol === "https:" && x.hostname === "pbs.twimg.com"; } catch { return false; }
}

/** The only link the UI ever renders from feed data: the post's own x.com URL. */
export function isSafePostUrl(post: Pick<NewsPost, "url" | "id" | "author">): boolean {
  const m = POST_URL.exec(post.url);
  return !!m && m[2] === post.id && m[1].toLowerCase() === post.author?.handle?.toLowerCase();
}

/** Defensive parse of the committed JSON: anything malformed is dropped, never rendered. */
export function parseFeed(input: unknown): NewsFeed {
  if (!input || typeof input !== "object") return EMPTY_FEED;
  const j = input as Record<string, any>;
  const posts: NewsPost[] = [];
  for (const p of Array.isArray(j.posts) ? j.posts : []) {
    if (!p || typeof p.id !== "string" || typeof p.text !== "string" || typeof p.created_at !== "string" || !Number.isFinite(Date.parse(p.created_at))) continue;
    if (!p.author || !HANDLE.test(String(p.author.handle))) continue;
    const post: NewsPost = {
      id: p.id,
      author: { id: String(p.author.id), handle: p.author.handle, name: String(p.author.name ?? p.author.handle), avatar: isSafeMediaUrl(p.author.avatar) ? p.author.avatar : null },
      text: p.text,
      lang: typeof p.lang === "string" ? p.lang : null,
      created_at: p.created_at,
      metrics: { likes: +p.metrics?.likes || 0, reposts: +p.metrics?.reposts || 0, replies: +p.metrics?.replies || 0, quotes: +p.metrics?.quotes || 0, views: +p.metrics?.views || 0 },
      media: p.media && isSafeMediaUrl(p.media.url) ? { type: p.media.type, url: p.media.url, width: p.media.width ?? null, height: p.media.height ?? null, count: +p.media.count || 1 } : null,
      link_title: typeof p.link_title === "string" ? p.link_title : null,
      url: String(p.url),
    };
    if (!isSafePostUrl(post)) continue;
    posts.push(post);
  }
  posts.sort((a, b) => b.created_at.localeCompare(a.created_at));
  const accounts: NewsAccount[] = (Array.isArray(j.accounts) ? j.accounts : [])
    .filter((a: any) => a && HANDLE.test(String(a.handle)))
    .map((a: any) => ({ id: String(a.id), handle: a.handle, name: String(a.name ?? a.handle), avatar: isSafeMediaUrl(a.avatar) ? a.avatar : null, count: posts.filter((p) => p.author.handle.toLowerCase() === String(a.handle).toLowerCase()).length }));
  return {
    generated_at: typeof j.generated_at === "string" && Number.isFinite(Date.parse(j.generated_at)) ? j.generated_at : "",
    window_hours: +j.window_hours || 48,
    source: typeof j.source === "string" ? j.source : "",
    accounts,
    unresolved: Array.isArray(j.unresolved) ? j.unresolved.filter((x: unknown) => typeof x === "string") : [],
    posts,
  };
}

/** Accounts in the News feed snapshot that were scanned (including those with 0 posts in the window). */
export function scannedAccountCount(feed: NewsFeed): number {
  return feed.accounts.length;
}

/** ?a=handle filter. Unknown handles show everything. */
export function filterByAccount(feed: NewsFeed, handle: string | null | undefined): NewsPost[] {
  if (!handle) return feed.posts;
  const h = handle.toLowerCase();
  if (!feed.accounts.some((a) => a.handle.toLowerCase() === h)) return feed.posts;
  return feed.posts.filter((p) => p.author.handle.toLowerCase() === h);
}

/** Newest posts for the home preview, at most `perAccount` from one account so a busy bot does not fill it. */
export function previewPosts(feed: NewsFeed, n = 6, perAccount = 2): NewsPost[] {
  const count = new Map<string, number>();
  const out: NewsPost[] = [];
  for (const p of feed.posts) {
    const k = p.author.handle.toLowerCase();
    if ((count.get(k) ?? 0) >= perAccount) continue;
    count.set(k, (count.get(k) ?? 0) + 1);
    out.push(p);
    if (out.length >= n) break;
  }
  return out;
}

export function timeAgo(iso: string, now: number | Date, lang: Lang = "en"): string {
  const t = Date.parse(iso);
  const nowMs = typeof now === "number" ? now : now.getTime();
  if (!Number.isFinite(t)) return "";
  const s = Math.max(0, Math.round((nowMs - t) / 1000));
  const id = lang === "id";
  if (s < 60) return id ? "baru saja" : "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return id ? `${m} mnt lalu` : `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return id ? `${h} jam lalu` : `${h}h ago`;
  const d = Math.floor(h / 24);
  return id ? `${d} hari lalu` : `${d}d ago`;
}

/** "2026-12-03 05:42 UTC" */
export function fmtUtc(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  return new Date(t).toISOString().slice(0, 16).replace("T", " ") + " UTC";
}

export function compactNum(n: number, lang: Lang = "en"): string {
  if (!Number.isFinite(n)) return "0";
  return new Intl.NumberFormat(lang === "id" ? "id-ID" : "en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

/** Cut long posts at a word boundary. */
export function truncateText(s: string, max = 480): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const i = cut.lastIndexOf(" ");
  return (i > max * 0.6 ? cut.slice(0, i) : cut).replace(/[\s.,;:!?-]+$/, "") + "…";
}

/** Engagement score used by the Trending tab: likes + 2 x reposts + replies. Quotes and views are not counted. */
export function engagementScore(p: Pick<NewsPost, "metrics">): number {
  return p.metrics.likes + 2 * p.metrics.reposts + p.metrics.replies;
}

/**
 * Posts from the `hours` before `reference` (the snapshot time, so an old snapshot still has a window),
 * highest engagement first. Ties go to the newer post.
 */
export function rankPosts(posts: NewsPost[], reference: string | number, hours = 24, limit = 20): (NewsPost & { score: number })[] {
  const ref = typeof reference === "number" ? reference : Date.parse(reference);
  if (!Number.isFinite(ref)) return [];
  const from = ref - hours * 3600e3;
  return posts
    .filter((p) => { const t = Date.parse(p.created_at); return t >= from && t <= ref + 60e3; })
    .map((p) => ({ ...p, score: engagementScore(p) }))
    .sort((a, b) => b.score - a.score || b.created_at.localeCompare(a.created_at))
    .slice(0, limit);
}

const CASHTAG = /(?<![\w$])\$([A-Za-z][A-Za-z0-9]{1,9})(?![\w$])/g;
/** Explicit cashtags only ($BTC). Plain words like "bitcoin" or amounts like "$100" are never guessed at. Each coin counts once per post. */
export function extractTickers(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(CASHTAG)) out.add(m[1].toUpperCase());
  return [...out];
}

export function topTickers(posts: NewsPost[], limit = 12): { ticker: string; count: number }[] {
  const c = new Map<string, number>();
  for (const p of posts) for (const t of extractTickers(p.text)) c.set(t, (c.get(t) ?? 0) + 1);
  return [...c.entries()].map(([ticker, count]) => ({ ticker, count })).sort((a, b) => b.count - a.count || a.ticker.localeCompare(b.ticker)).slice(0, limit);
}
