"use client";
import { useState } from "react";
import type { CommunityResult } from "@/lib/coin";

export function Community({ latest, top, lang, slug, symbol }: { latest: CommunityResult; top: CommunityResult; lang: "en" | "id"; slug: string; symbol: string }) {
  const [tab, setTab] = useState<"latest" | "top">("latest");
  const cur = tab === "latest" ? latest : top;
  const L = (en: string, id: string) => (lang === "id" ? id : en);
  return (
    <div className="community">
      <div className="seg tabs">
        <button className={tab === "latest" ? "on" : ""} onClick={() => setTab("latest")}>{L("Latest", "Terbaru")}</button>
        <button className={tab === "top" ? "on" : ""} onClick={() => setTab("top")}>{L("Popular", "Populer")}</button>
      </div>
      <p className="muted small">
        {tab === "latest"
          ? L("Source: GET /v1/content/posts/latest (newest first, as returned by CMC).", "Sumber: GET /v1/content/posts/latest (terbaru dulu, sesuai urutan CMC).")
          : L("Source: GET /v1/content/posts/top. Ranking is CoinMarketCap's own 'top' order; likes and comments are shown as returned.", "Sumber: GET /v1/content/posts/top. Urutan 'top' dari CoinMarketCap; jumlah like dan komentar ditampilkan apa adanya.")}
      </p>
      {cur.status === "ok" && cur.posts.length > 0 && (
        <ul className="posts">
          {cur.posts.slice(0, 10).map((p) => (
            <li key={p.id} className="post">
              <div className="post-head"><b>{p.author}</b>{p.tag && <span className={`pill ${p.tag === "Bullish" ? "ok" : "bad"}`}>{p.tag}</span>}<span className="muted small">{p.time ? new Date(p.time).toISOString().replace("T", " ").slice(0, 16) + " UTC" : ""}</span></div>
              <p>{p.text}</p>
              <div className="muted small">{p.likes != null && `♥ ${p.likes}`} {p.comments != null && ` · 💬 ${p.comments}`} · <a href={p.url} target="_blank" rel="noreferrer">{L("Open on CMC", "Buka di CMC")}</a></div>
            </li>
          ))}
        </ul>
      )}
      {cur.status === "ok" && cur.posts.length === 0 && <div className="empty">{L("CoinMarketCap returned no posts for this coin.", "CoinMarketCap tidak mengembalikan postingan untuk koin ini.")}</div>}
      {cur.status === "plan" && (
        <div className="empty unavailable" data-testid="community-unavailable">
          <b>{L("Not available on this API plan.", "Tidak tersedia di paket API ini.")}</b>
          <p>{L(
            `CoinMarketCap answered HTTP 403, error 1006 ("Your API Key subscription plan doesn't support this endpoint") on the hackathon's Startup plan. We do not scrape Community pages instead: coinmarketcap.com/robots.txt disallows /community/post/* and /community/coins/*. Nothing is shown rather than anything made up. The code path is ready and lights up on a plan that includes the Content endpoints.`,
            `CoinMarketCap menjawab HTTP 403, error 1006 ("Your API Key subscription plan doesn't support this endpoint") di paket Startup hackathon. Kami tidak men-scrape halaman Community: robots.txt coinmarketcap.com melarang /community/post/* dan /community/coins/*. Lebih baik kosong daripada mengarang. Kodenya sudah siap dan otomatis aktif di paket yang mencakup endpoint Content.`)}</p>
          <a className="btn" href={`https://coinmarketcap.com/currencies/${slug}/`} target="_blank" rel="noreferrer">{L(`Read ${symbol} posts on CoinMarketCap ↗`, `Baca postingan ${symbol} di CoinMarketCap ↗`)}</a>
        </div>
      )}
      {cur.status === "error" && <div className="empty">{L("CoinMarketCap did not answer this request. Try again later.", "CoinMarketCap tidak menjawab request ini. Coba lagi nanti.")} (HTTP {cur.receipt.httpStatus})</div>}
    </div>
  );
}
