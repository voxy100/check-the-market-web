import type { Lang } from "@/lib/format";
import { compactNum, fmtUtc, timeAgo, truncateText, type NewsPost } from "@/lib/news";
import { t } from "@/lib/i18n";

const ICON = {
  reply: "M3 5.5A2.5 2.5 0 0 1 5.5 3h9A2.5 2.5 0 0 1 17 5.5v5a2.5 2.5 0 0 1-2.5 2.5H9l-3.5 3v-3h0A2.5 2.5 0 0 1 3 10.5z",
  repost: "M4 8V7a3 3 0 0 1 3-3h7m0 0-2.5-2.5M14 4l-2.5 2.5M16 12v1a3 3 0 0 1-3 3H6m0 0 2.5 2.5M6 16l2.5-2.5",
  like: "M10 16.5S3 12.5 3 7.9A3.4 3.4 0 0 1 6.4 4.5c1.4 0 2.6.8 3.6 2 1-1.2 2.2-2 3.6-2A3.4 3.4 0 0 1 17 7.9c0 4.6-7 8.6-7 8.6z",
  views: "M2 10s3-5.5 8-5.5S18 10 18 10s-3 5.5-8 5.5S2 10 2 10zM10 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
};
function Metric({ d, n, label, lang }: { d: string; n: number; label: string; lang: Lang }) {
  return (
    <span className="news-metric" title={`${n.toLocaleString(lang === "id" ? "id-ID" : "en-US")} ${label}`}>
      <svg viewBox="0 0 20 20" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
      <span>{compactNum(n, lang)}</span><span className="sr-only"> {label}</span>
    </span>
  );
}

/** One post. Text is untrusted: rendered as escaped plain text. The only link is the post's own x.com URL. */
export function NewsCard({ post, lang, now, compact = false, rank, score }: { post: NewsPost; lang: Lang; now: number; compact?: boolean; rank?: number; score?: number }) {
  const L = (en: string, id: string) => (lang === "id" ? id : en);
  const a = post.author;
  const text = compact ? truncateText(post.text, 220) : truncateText(post.text, 600);
  return (
    <article className={`news-card${compact ? " compact" : ""}`}>
      {rank != null && (
        <div className="news-rank"><span className="news-rank-n">#{rank}</span>{score != null && <span className="muted small" title={lang === "id" ? "Skor = suka + 2 × repost + balasan" : "Score = likes + 2 × reposts + replies"}>{lang === "id" ? "skor" : "score"} {compactNum(score, lang)}</span>}</div>
      )}
      <header className="news-head">
        {a.avatar ? <img className="news-avatar" src={a.avatar} alt="" width={40} height={40} loading="lazy" referrerPolicy="no-referrer" /> : <span className="news-avatar news-avatar-fallback" aria-hidden="true">{a.name.slice(0, 1).toUpperCase()}</span>}
        <div className="news-who">
          <b className="news-name">{a.name}</b>
          <span className="muted small">@{a.handle}</span>
        </div>
        <time className="news-time muted small" dateTime={post.created_at} title={fmtUtc(post.created_at)}>{timeAgo(post.created_at, now, lang)}</time>
      </header>
      <p className="news-text">{text}</p>
      {post.media && (
        <a className="news-media" href={post.url} target="_blank" rel="noopener noreferrer nofollow" aria-label={t(lang, "newsViewOnX")}>
          <img src={post.media.url} alt={L(`Image from @${a.handle}'s post`, `Gambar dari postingan @${a.handle}`)} loading="lazy" referrerPolicy="no-referrer" />
          {post.media.type === "video" && <span className="news-badge">▶ {L("Video", "Video")}</span>}
          {post.media.type === "animated_gif" && <span className="news-badge">GIF</span>}
          {post.media.count > 1 && <span className="news-badge news-badge-r">1/{post.media.count}</span>}
        </a>
      )}
      {!compact && post.link_title && <div className="news-link-title muted small">{post.link_title}</div>}
      <footer className="news-foot">
        <span className="news-metrics">
          <Metric d={ICON.reply} n={post.metrics.replies} label={L("replies", "balasan")} lang={lang} />
          <Metric d={ICON.repost} n={post.metrics.reposts} label={L("reposts", "repost")} lang={lang} />
          <Metric d={ICON.like} n={post.metrics.likes} label={L("likes", "suka")} lang={lang} />
          {post.metrics.views > 0 && <Metric d={ICON.views} n={post.metrics.views} label={L("views", "tayangan")} lang={lang} />}
        </span>
        <a className="news-view" href={post.url} target="_blank" rel="noopener noreferrer nofollow">{t(lang, "newsViewOnX")} ↗</a>
      </footer>
    </article>
  );
}
