// Pure helpers that turn raw X API v2 responses (fetched with the x tools) into data/news-feed.json.
// No network, no secrets. Post text is untrusted: we only copy it as data, never execute or follow it.

const HANDLE_RE = /^[A-Za-z0-9_]{1,15}$/;
const ID_RE = /^\d{5,25}$/;
const MEDIA_HOSTS = new Set(["pbs.twimg.com"]);

/** Tool output files wrap the JSON in a few text lines. Find the first line that is a JSON object with data/errors/meta. */
export function extractJson(text) {
  for (const line of String(text).split(/\r?\n/)) {
    const s = line.trim();
    if (!s.startsWith("{")) continue;
    try {
      const j = JSON.parse(s);
      if (j && typeof j === "object" && ("data" in j || "errors" in j || "meta" in j)) return j;
    } catch { /* not this line */ }
  }
  throw new Error("no JSON object found in input");
}

/** Only https images on X's own media host. Anything else is dropped. */
export function safeMediaUrl(u) {
  if (typeof u !== "string") return null;
  try {
    const url = new URL(u);
    if (url.protocol !== "https:" || !MEDIA_HOSTS.has(url.hostname)) return null;
    return url.toString();
  } catch { return null; }
}

/** X returns &amp; &lt; &gt; escaped in post text. Decode only those; the UI escapes everything again on render. */
export function decodeEntities(s) {
  return String(s).replace(/&(amp|lt|gt|quot|#39);/g, (_, e) => ({ amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" })[e]);
}

/** Plain text for display: t.co links become their visible form, media placeholders vanish. Nothing is made clickable. */
export function cleanText(text, entityUrls = []) {
  let out = String(text ?? "");
  for (const e of entityUrls) {
    if (!e || typeof e.url !== "string") continue;
    const isMedia = e.media_key || /\/(photo|video)\/\d+$/.test(e.expanded_url || "");
    out = out.split(e.url).join(isMedia ? "" : e.display_url || "");
  }
  return decodeEntities(out).replace(/https:\/\/t\.co\/\w+/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

export function bigAvatar(u) {
  const s = safeMediaUrl(u);
  return s ? s.replace("_normal.", "_bigger.") : null;
}

export function postUrl(handle, id) {
  if (!HANDLE_RE.test(handle) || !ID_RE.test(String(id))) return null;
  return `https://x.com/${handle}/status/${id}`;
}

function isReplyOrRetweet(p) {
  return (p.referenced_tweets ?? p.referenced_posts ?? []).some((r) => r.type === "replied_to" || r.type === "retweeted");
}

export function normalizePost(p, user, mediaByKey) {
  if (!p || !ID_RE.test(String(p.id)) || typeof p.created_at !== "string" || !Number.isFinite(Date.parse(p.created_at))) return null;
  const note = p.note_tweet || p.note_post;
  const full = note && typeof note.text === "string" && note.text ? note.text : p.text;
  const ents = [...(p.entities?.urls ?? []), ...(note?.entities?.urls ?? [])];
  const text = cleanText(full, ents);
  const keys = p.attachments?.media_keys ?? [];
  const media = keys.map((k) => mediaByKey.get(k)).filter(Boolean);
  const first = media.find((m) => safeMediaUrl(m.url || m.preview_image_url));
  let mediaOut = first ? { type: first.type === "photo" ? "photo" : first.type === "video" || first.type === "animated_gif" ? first.type : "photo", url: safeMediaUrl(first.url || first.preview_image_url), width: first.width ?? null, height: first.height ?? null, count: media.length } : null;
  let linkTitle = null;
  const card = ents.find((e) => e.title && Array.isArray(e.images) && e.images.length);
  if (card) {
    linkTitle = String(card.title).slice(0, 200);
    if (!mediaOut) {
      const img = card.images.find((i) => (i.width ?? 0) >= 300) || card.images[0];
      const u = safeMediaUrl(img?.url);
      if (u) mediaOut = { type: "link", url: u, width: img.width ?? null, height: img.height ?? null, count: 1 };
    }
  }
  const m = p.public_metrics ?? {};
  const n = (v) => (Number.isFinite(v) ? v : 0);
  const url = postUrl(user.username, p.id);
  if (!url) return null;
  return {
    id: String(p.id),
    author: { id: String(user.id), handle: user.username, name: String(user.name ?? user.username).slice(0, 80), avatar: bigAvatar(user.profile_image_url) },
    text,
    lang: typeof p.lang === "string" ? p.lang : null,
    created_at: new Date(p.created_at).toISOString(),
    metrics: { likes: n(m.like_count), reposts: n(m.retweet_count), replies: n(m.reply_count), quotes: n(m.quote_count), views: n(m.impression_count) },
    media: mediaOut,
    link_title: linkTitle,
    url,
  };
}

/**
 * raw = { fetched_at, users: [{id,name,username,profile_image_url}], responses: [{ user_id, data?, includes? }] }
 * config = { windowHours, perAccount, accounts: [{handle, enabled}] }
 */
export function buildFeed(raw, config, opts = {}) {
  const now = Date.parse(opts.now ?? raw.fetched_at ?? new Date().toISOString());
  const windowMs = (config.windowHours ?? 48) * 3600e3;
  const limit = config.perAccount ?? 15;
  const users = new Map((raw.users ?? []).map((u) => [String(u.username).toLowerCase(), u]));
  const byUser = new Map();
  for (const r of raw.responses ?? []) byUser.set(String(r.user_id), r);
  const seen = new Set();
  const posts = [];
  const accounts = [];
  const unresolved = [];
  for (const a of config.accounts ?? []) {
    if (a.enabled === false) continue;
    const user = users.get(String(a.handle).toLowerCase());
    if (!user) { unresolved.push(a.handle); continue; }
    const resp = byUser.get(String(user.id));
    const media = new Map((resp?.includes?.media ?? []).map((m) => [m.media_key, m]));
    const mine = [];
    for (const p of resp?.data ?? []) {
      if (isReplyOrRetweet(p)) continue;
      if (p.author_id && String(p.author_id) !== String(user.id)) continue;
      const t = Date.parse(p.created_at);
      if (!Number.isFinite(t) || t > now + 60e3 || now - t > windowMs) continue;
      if (seen.has(String(p.id))) continue;
      const np = normalizePost(p, user, media);
      if (!np || !np.text) continue;
      seen.add(np.id);
      mine.push(np);
    }
    mine.sort((x, y) => y.created_at.localeCompare(x.created_at));
    const kept = mine.slice(0, limit);
    posts.push(...kept);
    accounts.push({ id: String(user.id), handle: user.username, name: String(user.name ?? user.username).slice(0, 80), avatar: bigAvatar(user.profile_image_url), count: kept.length });
  }
  posts.sort((x, y) => (y.created_at === x.created_at ? y.id.localeCompare(x.id) : y.created_at.localeCompare(x.created_at)));
  return {
    generated_at: new Date(now).toISOString(),
    window_hours: config.windowHours ?? 48,
    source: "X API v2 via Grok Bot x tools (snapshot, no X key on the site)",
    accounts,
    unresolved,
    posts,
  };
}

/** Slim raw users to the fields we use and drop everything else (descriptions, etc.). */
export function slimUser(u) {
  return { id: String(u.id), name: u.name, username: u.username, profile_image_url: u.profile_image_url ?? null };
}
