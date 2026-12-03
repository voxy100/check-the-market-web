import Link from "next/link";
import type { Metadata } from "next";
import { getLang } from "@/lib/lang";
import { t } from "@/lib/i18n";
import { loadNewsFeed } from "@/lib/news-data";
import { loadMap } from "@/lib/data";
import { filterByAccount, fmtUtc, rankPosts, timeAgo, topTickers } from "@/lib/news";
import { NewsCard } from "@/components/NewsCard";
import { pageMetadata } from "@/lib/meta";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  return pageMetadata(lang === "id"
    ? { title: "Berita kripto dari X (snapshot) — Check The Market", description: "Postingan terbaru dan trending dari daftar akun kripto pilihan di X, disimpan sebagai snapshot (bukan live, bukan data CoinMarketCap). Setiap kartu terhubung ke postingan aslinya.", path: "/news" }
    : { title: "Crypto news from X (snapshot) — Check The Market", description: "Latest and trending posts from a hand-picked list of crypto accounts on X, saved as a snapshot (not live, not CoinMarketCap data). Every card links to the original post.", path: "/news" });
}

export default async function NewsPage({ searchParams }: { searchParams: Promise<{ a?: string; tab?: string; w?: string; n?: string }> }) {
  const lang = await getLang();
  const L = (en: string, id: string) => (lang === "id" ? id : en);
  const { a, tab, w, n } = await searchParams;
  const shown = Math.min(300, Math.max(60, Math.floor(Number(n) / 60) * 60 || 60));
  const trending = tab === "trending";
  const hours = w === "48" ? 48 : 24;
  const feed = loadNewsFeed();
  const sel = feed.accounts.find((x) => x.handle.toLowerCase() === String(a ?? "").toLowerCase())?.handle ?? null;
  const scoped = filterByAccount(feed, sel);
  const now = Date.now();
  const q = (o: { a?: string | null; tab?: string; w?: string; n?: number }) => {
    const p = new URLSearchParams();
    if (o.tab) p.set("tab", o.tab);
    if (o.w) p.set("w", o.w);
    if (o.a) p.set("a", o.a);
    if (o.n) p.set("n", String(o.n));
    const s = p.toString();
    return s ? `/news?${s}` : "/news";
  };
  const tabQ = trending ? "trending" : undefined;
  const wQ = trending && hours === 48 ? "48" : undefined;

  const ranked = trending ? rankPosts(scoped, feed.generated_at || now, hours, 20) : [];
  const inWindow = trending ? rankPosts(scoped, feed.generated_at || now, hours, 100000) : [];
  const tickers = trending ? topTickers(inWindow, 12) : [];
  const symbols = new Set(loadMap().rows.map((r) => r[2].toUpperCase()));
  const posts = trending ? [] : scoped.slice(0, shown);
  const more = !trending && scoped.length > shown;

  return (
    <div className="section">
      <div className="news-top">
        <h1 style={{ marginTop: 24, fontSize: "clamp(26px, 4.5vw, 38px)" }}>{t(lang, "newsTitle")}</h1>
        <p className="muted" style={{ margin: "0 0 6px" }}>{t(lang, "newsSub")}</p>
        {feed.generated_at && (
          <p className="small muted news-updated">
            {L("Updated", "Diperbarui")} <time dateTime={feed.generated_at} title={fmtUtc(feed.generated_at)}>{fmtUtc(feed.generated_at)}</time> ({timeAgo(feed.generated_at, now, lang)}) · {L("refreshed every few hours", "diperbarui setiap beberapa jam")} · {L(`last ${feed.window_hours}h of posts`, `postingan ${feed.window_hours} jam terakhir`)}
          </p>
        )}
      </div>

      <div className="news-tabs" role="tablist" aria-label={L("News views", "Tampilan berita")}>
        <Link href={q({ a: sel })} role="tab" aria-selected={!trending} className={`news-tab${trending ? "" : " on"}`}>{t(lang, "newsTabFeed")}</Link>
        <Link href={q({ a: sel, tab: "trending" })} role="tab" aria-selected={trending} className={`news-tab${trending ? " on" : ""}`}>{t(lang, "newsTabTrending")}</Link>
      </div>

      {feed.posts.length > 0 && (
        <div className="news-filters" role="group" aria-label={L("Filter by account", "Filter berdasarkan akun")}>
          <Link href={q({ tab: tabQ, w: wQ })} className={`chip${sel ? "" : " on"}`} aria-current={sel ? undefined : "page"}>{t(lang, "newsAll")} <span className="muted">{feed.posts.length}</span></Link>
          {feed.accounts.filter((x) => x.count > 0).map((x) => (
            <Link key={x.handle} href={q({ a: x.handle, tab: tabQ, w: wQ })} className={`chip${sel === x.handle ? " on" : ""}`} aria-current={sel === x.handle ? "page" : undefined}>
              {x.avatar && <img src={x.avatar} alt="" width={16} height={16} loading="lazy" referrerPolicy="no-referrer" />}@{x.handle} <span className="muted">{x.count}</span>
            </Link>
          ))}
        </div>
      )}

      {trending && feed.posts.length > 0 && (
        <div className="card news-rankbox">
          <div className="news-rankbar">
            <div>
              <h2>{t(lang, "newsTrendingTitle")}</h2>
              <p className="small muted" style={{ margin: "2px 0 0" }}>{t(lang, "newsRankedBy")} · {L(`posts from the ${hours}h before the snapshot`, `postingan ${hours} jam sebelum snapshot`)}</p>
            </div>
            <div className="seg" role="group" aria-label={L("Time window", "Rentang waktu")}>
              <Link href={q({ a: sel, tab: "trending" })} className={hours === 24 ? "on" : ""} aria-current={hours === 24 ? "true" : undefined}>24h</Link>
              <Link href={q({ a: sel, tab: "trending", w: "48" })} className={hours === 48 ? "on" : ""} aria-current={hours === 48 ? "true" : undefined}>48h</Link>
            </div>
          </div>
          {tickers.length > 0 && (
            <div className="news-tickers">
              <span className="small muted">{t(lang, "newsTickers")}</span>
              <div className="chips" style={{ marginTop: 6 }}>
                {tickers.map((k) => symbols.has(k.ticker)
                  ? <Link key={k.ticker} href={`/coin/${k.ticker.toLowerCase()}`} className="chip">${k.ticker} <span className="muted">{k.count}</span></Link>
                  : <span key={k.ticker} className="chip static">${k.ticker} <span className="muted">{k.count}</span></span>)}
              </div>
              <p className="small muted" style={{ margin: "6px 0 0" }}>{t(lang, "newsTickersNote")} {L(`Counted over ${inWindow.length} posts.`, `Dihitung dari ${inWindow.length} postingan.`)}</p>
            </div>
          )}
        </div>
      )}

      {(trending ? ranked.length === 0 : posts.length === 0) ? (
        <div className="empty">{feed.posts.length === 0 ? t(lang, "newsEmpty") : trending ? t(lang, "newsNoTrending") : t(lang, "newsNoneFor")}</div>
      ) : trending ? (
        <div className="news-grid">
          {ranked.map((p, i) => <NewsCard key={p.id} post={p} lang={lang} now={now} rank={i + 1} score={p.score} />)}
        </div>
      ) : (
        <div className="news-grid">
          {posts.map((p) => <NewsCard key={p.id} post={p} lang={lang} now={now} />)}
        </div>
      )}
      {more && <p style={{ textAlign: "center", margin: "18px 0 0" }}><Link className="btn" href={q({ a: sel, n: shown + 60 })}>{L(`Show more (${scoped.length - shown} left)`, `Tampilkan lebih banyak (${scoped.length - shown} lagi)`)}</Link></p>}

      <p className="small muted news-disclosure"><b>{t(lang, "newsDisclosure")}</b> {L("Posts are copied as plain text from X on a schedule; links go only to the original post. Not affiliated with the accounts shown.", "Postingan disalin sebagai teks biasa dari X secara berkala; tautan hanya ke postingan aslinya. Tidak berafiliasi dengan akun yang ditampilkan.")}</p>
    </div>
  );
}
