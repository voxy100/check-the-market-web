import Link from "next/link";
import { DEMO_VIDEO_URL } from "@/lib/site";
import { getLang } from "@/lib/lang";
import { t } from "@/lib/i18n";
import { SearchBox } from "@/components/SearchBox";
import { Converter } from "@/components/Converter";
import { Sparkline } from "@/components/Sparkline";
import { CURATED_IDS, loadArchive, loadEvents, loadMap } from "@/lib/data";
import { computeMonthlyReturns } from "@/lib/returns";
import { getKeyInfo, getFearGreed, getGlobalMetrics, getMoversListings } from "@/lib/coin";
import { parseMovers } from "@/lib/movers";
import { MarketMovers } from "@/components/MarketMovers";
import { parseFearGreed, parseGlobalMetrics } from "@/lib/market";
import { MarketPulse } from "@/components/MarketPulse";
import { fmtDate, fmtNum, fmtPct } from "@/lib/format";
import { loadNewsFeed } from "@/lib/news-data";
import { previewPosts, fmtUtc } from "@/lib/news";
import { NewsCard } from "@/components/NewsCard";

export const dynamic = "force-dynamic";

export default async function Home() {
  const lang = await getLang();
  const map = loadMap();
  const tiles = CURATED_IDS.map((id) => {
    const a = loadArchive(id);
    if (!a) return null;
    const last = a.points.slice(-365);
    const tbl = computeMonthlyReturns(a.points as any);
    const months = tbl.cells.filter((c) => !c.partial).length;
    const yearAgo = last[0]?.[1], now = last[last.length - 1]?.[1];
    return { id, symbol: a.symbol, months, chg: yearAgo && now ? (now / yearAgo - 1) * 100 : null, spark: last.filter((_, i) => i % 5 === 0).map((p) => p[1]), since: a.points[0]?.[0]?.slice(0, 4) };
  }).filter(Boolean) as { id: number; symbol: string; months: number; chg: number | null; spark: number[]; since: string }[];
  const verified = CURATED_IDS.reduce((n, id) => n + (loadEvents(id)?.events.length ?? 0), 0);
  const monthsTotal = tiles.reduce((n, x) => n + x.months, 0);
  const [key, fgRaw, globUsd, globIdr, movUsd, movIdr] = await Promise.all([
    getKeyInfo(), getFearGreed(), getGlobalMetrics("USD"), getGlobalMetrics("IDR"),
    getMoversListings("USD"), getMoversListings("IDR"),
  ]);
  const used = key.data?.usage?.current_month?.credits_used;
  const L = (en: string, id: string) => (lang === "id" ? id : en);
  const overviewUsd = parseGlobalMetrics(globUsd.data, "USD");
  const overviewIdr = parseGlobalMetrics(globIdr.data, "IDR");
  const fearGreed = parseFearGreed(fgRaw.data);
  const movers = parseMovers(movUsd.data, movIdr.data);
  const newsFeed = loadNewsFeed();
  const newsPreview = previewPosts(newsFeed, 6, 2);
  const nowMs = Date.now();
  return (
    <>
      <section className="hero">
        <span className="eyebrow">CoinMarketCap API · USD + IDR</span>
        <h1>{t(lang, "tagline")}</h1>
        <p className="sub">{t(lang, "sub").replace("{n}", fmtNum(map.rows.length, lang, 0))}</p>
        <SearchBox placeholder={t(lang, "searchPh")} big lang={lang} />
        <div className="chips" style={{ justifyContent: "center" }}>
          {["BTC", "ETH", "SOL", "XRP", "DOGE", "PEPE", "HYPE"].map((s) => <Link key={s} className="chip" href={`/coin/${s.toLowerCase()}`}>${s}</Link>)}
        </div>
        <div className="stats">
          <div className="stat"><b>{fmtNum(map.rows.length, lang, 0)}</b><span>{L("coins searchable (CMC map, snapshot ", "koin bisa dicari (peta CMC, snapshot ")}{fmtDate(map.generated_at, lang)})</span></div>
          <div className="stat"><b>{fmtNum(monthsTotal, lang, 0)}</b><span>{L("monthly returns computed, 10 coins", "return bulanan dihitung, 10 koin")}</span></div>
          <div className="stat"><b>{verified}</b><span>{L("events, each with an official source", "event, masing-masing bersumber resmi")}</span></div>
          <div className="stat"><b>{used != null ? fmtNum(used, lang, 0) : "—"}</b><span>{L("CMC credits used this month", "kredit CMC terpakai bulan ini")} · <Link href="/evidence">{t(lang, "seeEvidence")}</Link></span></div>
        </div>
      </section>

      <MarketPulse lang={lang} usd={overviewUsd} idr={overviewIdr} fg={fearGreed} receipts={{ fg: [fgRaw.receipt], global: [globUsd.receipt, globIdr.receipt] }} />

      <section className="section">
        <div className="section-head"><h2>{L("Deep history: tap a coin", "Riwayat panjang: pilih koin")}</h2><span className="muted small">{L("Any other coin works too, with the 12 months the API allows.", "Koin lain juga bisa, dengan 12 bulan yang diizinkan API.")}</span></div>
        <div className="coins">
          {tiles.map((c) => (
            <Link key={c.id} href={`/coin/${c.id}`} className="coin-tile">
              <div className="row"><img src={`https://s2.coinmarketcap.com/static/img/coins/64x64/${c.id}.png`} alt="" width={22} height={22} /> {c.symbol}<span className={`chg ${c.chg != null && c.chg >= 0 ? "up" : "down"}`} style={{ marginLeft: "auto", fontSize: 12 }}>1Y {fmtPct(c.chg, lang)}</span></div>
              <Sparkline values={c.spark} />
              <div className="yr muted">{L(`${c.months} months since ${c.since}`, `${c.months} bulan sejak ${c.since}`)}</div>
            </Link>
          ))}
        </div>
      </section>

      <section className="section grid2">
        <div className="card">
          <h2 style={{ marginBottom: 10 }}>{L("Converter: any coin, any direction", "Konverter: koin apa pun, arah mana pun")}</h2>
          <Converter bare lang={lang} initial={lang === "id" ? "2 BTC ke IDR" : "2 BTC to IDR"} />
        </div>
        <div className="card">
          <h2 style={{ marginBottom: 10 }}>{L("What one search gives you", "Apa yang kamu dapat dari satu pencarian")}</h2>
          <ul className="small" style={{ paddingLeft: 18, margin: 0, lineHeight: 1.8 }}>
            <li>{L("Live price in USD and Rupiah, market cap, volume, supply, rank", "Harga live dalam USD dan Rupiah, market cap, volume, suplai, peringkat")}</li>
            <li>{L("Token safety check from CMC DEX security, or “native coin, no contract to scan”", "Cek keamanan token dari keamanan DEX CMC, atau “koin native, tidak ada kontrak untuk dipindai”")}</li>
            <li>{L("DEX price, liquidity, volume and pairs (chain and pool), labelled as CMC DEX API", "Harga, likuiditas, volume, dan pasangan DEX (rantai dan pool), dilabeli sebagai API DEX CMC")}</li>
            <li>{L("Share card (1200×675): copy link, download PNG, or a prefilled X draft you post yourself", "Kartu bagikan (1200×675): salin tautan, unduh PNG, atau draf X yang kamu posting sendiri")}</li>
            <li>{L("Price chart with halvings and network upgrades marked on it", "Grafik harga dengan halving dan upgrade jaringan ditandai")}</li>
            <li>{L("Monthly returns heatmap: every month, every year, average and median", "Heatmap return bulanan: tiap bulan, tiap tahun, rata-rata dan median")}</li>
            <li>{L("Upcoming: halving countdown and next upgrade, marked confirmed or not", "Akan datang: hitung mundur halving dan upgrade berikutnya, ditandai pasti atau belum")}</li>
            <li>{L("About, links, tags and categories straight from CoinMarketCap", "Deskripsi, tautan, tag, dan kategori langsung dari CoinMarketCap")}</li>
            <li>{L("A receipt on every section: the exact CMC request, status, credits and hash", "Bukti di setiap bagian: request CMC persis, status, kredit, dan hash")}</li>
          </ul>
          <p className="small muted" style={{ marginTop: 12 }}><Link href="/judge">{L("Judging? Start with the 3-minute walkthrough →", "Juri? Mulai dari panduan 3 menit →")}</Link> · <a href={DEMO_VIDEO_URL} target="_blank" rel="noopener noreferrer">{L("Demo video ↗", "Video demo ↗")}</a></p>
        </div>
      </section>

      <MarketMovers lang={lang} movers={movers} receipts={[movUsd.receipt, movIdr.receipt]} />

      {newsPreview.length > 0 && (
        <section className="section" id="news">
          <div className="section-head">
            <h2>{t(lang, "newsLatest")}</h2>
            <span className="muted small">{L("Snapshot", "Snapshot")} {fmtUtc(newsFeed.generated_at)} · <Link href="/news">{t(lang, "newsSeeAll")} →</Link></span>
          </div>
          <div className="news-grid news-preview">
            {newsPreview.map((p) => <NewsCard key={p.id} post={p} lang={lang} now={nowMs} compact />)}
          </div>
          <p className="small muted news-disclosure">{t(lang, "newsDisclosure")}</p>
        </section>
      )}
    </>
  );
}
