import Link from "next/link";
import { notFound } from "next/navigation";
import { pageMetadata } from "@/lib/meta";
import type { Metadata } from "next";
import { getLang } from "@/lib/lang";
import { t } from "@/lib/i18n";
import { loadMap } from "@/lib/data";
import { resolveCoin } from "@/lib/search";
import { getLatest, getInfo, getCategories, getHistory, getCommunity, buildTimeline, halvingEstimate, getDexSecurity, getDexSearch, getDexToken, getDexPools } from "@/lib/coin";
import { isNativeCoin, parseSecurity, primaryContract, securityEndpointParams } from "@/lib/safety";
import { TokenSafety } from "@/components/TokenSafety";
import { parseDexPools, parseDexToken } from "@/lib/dexdata";
import { DexData } from "@/components/DexData";
import { ShareCard } from "@/components/ShareCard";
import { bestAndWorstMonths, buildShareText, coinPageUrl } from "@/lib/share";
import { computeMonthlyReturns, downsample } from "@/lib/returns";
import { fmtMoney, fmtNum, fmtPct, fmtDate } from "@/lib/format";
import { Evidence } from "@/components/Evidence";
import { PriceChart } from "@/components/PriceChart";
import { ReturnsHeatmap } from "@/components/ReturnsHeatmap";
import { Community } from "@/components/Community";
import { Converter } from "@/components/Converter";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const seg = (await params).id;
  const row = resolveCoin(loadMap().rows, seg);
  const lang = await getLang();
  if (!row) return pageMetadata({ title: "Coin not found — Check The Market", description: "This coin is not in the CoinMarketCap map.", path: `/coin/${encodeURIComponent(decodeURIComponent(seg))}`, noindex: true });
  const [, name, symbol, slug] = row;
  return pageMetadata(lang === "id"
    ? { title: `${name} (${symbol}): harga, return bulanan dan sejarah — Check The Market`, description: `Harga ${name} (${symbol}) dalam USD dan Rupiah, statistik pasar, grafik harga 24 jam / 1 minggu / 1 bulan dan lebih panjang, heatmap return bulanan, serta event jaringan. Setiap angka terhubung ke request CoinMarketCap API.`, path: `/coin/${slug}` }
    : { title: `${name} (${symbol}) price, monthly returns and history — Check The Market`, description: `${name} (${symbol}) price in USD and Rupiah, market stats, 24H/1W/1M and longer price charts, monthly returns heatmap and network events. Every number links to its CoinMarketCap API request.`, path: `/coin/${slug}` });
}

export default async function CoinPage({ params }: { params: Promise<{ id: string }> }) {
  const lang = await getLang();
  const L = (en: string, id: string) => (lang === "id" ? id : en);
  const seg = (await params).id;
  const row = resolveCoin(loadMap().rows, seg);
  // Unknown coin: real HTTP 404 before any CoinMarketCap call (no credits).
  if (!row) notFound();
  const [id, name, symbol, slug] = row;
  const [usd, idr, info, cats, hist, cLatest, cTop] = await Promise.all([
    getLatest(id, "USD"), getLatest(id, "IDR"), getInfo(id), getCategories(id), getHistory(id), getCommunity(id, "latest"), getCommunity(id, "top"),
  ]);
  const l = usd.listing, q = l?.quote, qi = idr.listing?.quote;
  const ci = info.info;
  const native = isNativeCoin(ci);
  const contract = native ? null : primaryContract(ci);
  const [secRaw, searchRaw, dexTokRaw, dexPoolRaw] = contract
    ? await Promise.all([
        getDexSecurity(securityEndpointParams(contract).platformName, securityEndpointParams(contract).address),
        getDexSearch(symbol),
        getDexToken(contract.platformSlug, contract.address),
        getDexPools(contract.platformSlug, contract.address, 8),
      ])
    : [null, null, null, null];
  const safety = native
    ? { status: "native" as const, verdict: null, categoryLevel: null, flags: [], hits: [], items: [], tags: [], lookalikes: [], warnings: [], source: null, buyTax: null, sellTax: null, contract: null }
    : parseSecurity(secRaw?.data, contract, searchRaw?.data);
  const dexToken = parseDexToken(dexTokRaw?.data);
  const dexPairs = parseDexPools(dexPoolRaw?.data, dexToken?.chain ?? contract?.platformName ?? "");
  const table = computeMonthlyReturns(hist.points);
  const timeline = buildTimeline(id, ci, hist.points[0]?.[0]);
  const upcoming = await Promise.all(timeline.upcoming.map(async (u) => ({ u, est: await halvingEstimate(u) })));
  const chartPoints = downsample(hist.points, 400);
  const chartEvents = timeline.items.filter((e) => e.date).map((e) => ({ date: e.date!, title: e.title[lang], type: e.type }));
  const chg = (v?: number) => <b className={v != null && v >= 0 ? "up" : "down"}>{fmtPct(v ?? null, lang, 2)}</b>;
  const urlGroups: [string, string][] = [["website", "Website"], ["technical_doc", "Whitepaper"], ["source_code", "GitHub"], ["explorer", "Explorer"], ["twitter", "X"], ["reddit", "Reddit"], ["message_board", "Forum"], ["chat", "Chat"], ["announcement", "Announcements"]];
  const hasPro = hist.pro.points.length > 0;
  const firstProDay = hist.pro.points[0]?.[0];
  const monthHi = bestAndWorstMonths(table, lang);
  const pageUrl = coinPageUrl(slug);
  const shareText = buildShareText({
    lang, name, symbol, url: pageUrl,
    priceUsd: q?.price ?? null, priceIdr: qi?.price ?? null,
    change24h: q?.percent_change_24h ?? null, change7d: q?.percent_change_7d ?? null,
    best: monthHi.best, worst: monthHi.worst,
  });

  return (
    <>
      <div className="coin-head glass">
        <img src={ci?.logo ?? `https://s2.coinmarketcap.com/static/img/coins/64x64/${id}.png`} alt="" width={52} height={52} />
        <div className="coin-title">
          <h1>{name} <span className="muted" style={{ fontSize: 20 }}>{symbol}</span></h1>
          <div className="meta">
            {l?.cmc_rank && <span className="pill">#{l.cmc_rank}</span>}
            <span className="pill">CMC ID {id}</span>
            {ci?.category && <span className="pill">{ci.category}</span>}
            {l?.platform?.name && <span className="pill">{L("on", "di")} {l.platform.name}</span>}
          </div>
        </div>
        <div className="price-block" data-testid="price-block">
          <div className="price-usd">{fmtMoney(q?.price, "USD", lang)}</div>
          <div className="price-idr">{fmtMoney(qi?.price, "IDR", lang)}</div>
          <div className="small">{chg(q?.percent_change_24h)} <span className="muted">24h</span> · <span className="muted">{L("updated", "diperbarui")} {fmtDate(q?.last_updated, lang, true)}</span></div>
          <ShareCard lang={lang} id={id} name={name} symbol={symbol} pageUrl={pageUrl} shareText={shareText} best={monthHi.best} worst={monthHi.worst} />
        </div>
      </div>

      <nav className="subnav" aria-label="sections">
        <a href="#chart">{t(lang, "chart")}</a><a href="#stats">{L("Market", "Pasar")}</a><a href="#safety">{L("Safety", "Keamanan")}</a><a href="#dex">DEX</a><a href="#returns">{t(lang, "returns")}</a><a href="#events">{t(lang, "timeline")}</a><a href="#upcoming">{t(lang, "upcoming")}</a><a href="#convert">{t(lang, "convertTitle")}</a><a href="#about">{t(lang, "about")}</a><a href="#community">Community</a>
      </nav>

      <div className="coin-dash">
      <section id="chart" className="section card c-chart">
        <div className="section-head"><h2>{t(lang, "chart")} (USD)</h2>
          <span className="muted small">{hist.archive ? L(`Daily closes ${hist.points[0]?.[0]} → ${hist.points.at(-1)?.[0]}`, `Penutupan harian ${hist.points[0]?.[0]} → ${hist.points.at(-1)?.[0]}`) : hasPro ? L(`Daily, last 12 months (the API plan's limit), from ${firstProDay}`, `Harian, 12 bulan terakhir (batas paket API), mulai ${firstProDay}`) : ""}</span></div>
        <PriceChart points={chartPoints as any} events={chartEvents} lang={lang} coinId={id} />
        <Evidence lang={lang} receipts={[hist.pro.receipt]} note={hist.archive
          ? L(`Days from ${firstProDay} on come live from the Pro API (12-month limit). Earlier days come from the committed archive data/archive/${id}.json, built from CoinMarketCap's website chart data by scripts/fetch-archive.mjs (generated ${hist.archive.generated_at?.slice(0, 10)}). Pro and website closes agree within 0.17% on every overlapping month-end (docs/crosscheck.md).`, `Hari sejak ${firstProDay} diambil live dari Pro API (batas 12 bulan). Hari sebelumnya dari arsip data/archive/${id}.json, dibuat dari data grafik situs CoinMarketCap oleh scripts/fetch-archive.mjs (dibuat ${hist.archive.generated_at?.slice(0, 10)}). Penutupan Pro dan situs selisih maksimal 0,17% di setiap akhir bulan yang tumpang tindih (docs/crosscheck.md).`)
          : L("Every point is a Pro API daily snapshot at 00:00 UTC, used as the previous day's close. Deeper history is pre-built for 10 major coins only.", "Setiap titik adalah snapshot harian Pro API pukul 00:00 UTC, dipakai sebagai penutupan hari sebelumnya. Riwayat lebih panjang hanya untuk 10 koin besar.")} />
      </section>

      <section id="stats" className="section card c-stats">
        <div className="section-head"><h2>{L("Market stats", "Statistik pasar")}</h2><span className="muted small">USD · IDR</span></div>
        {!l ? <div className="empty">{L("CoinMarketCap returned no latest quote for this coin.", "CoinMarketCap tidak mengembalikan kuotasi terbaru untuk koin ini.")}</div> : (
          <>
            <div className="kpis">
              <div className="kpi"><span>{t(lang, "marketCap")}</span><b>{fmtMoney(q?.market_cap, "USD", lang, { compact: true })}</b><i>{fmtMoney(qi?.market_cap, "IDR", lang, { compact: true })}</i></div>
              <div className="kpi"><span>{t(lang, "volume")}</span><b>{fmtMoney(q?.volume_24h, "USD", lang, { compact: true })}</b><i>{fmtMoney(qi?.volume_24h, "IDR", lang, { compact: true })}</i></div>
              <div className="kpi"><span>{t(lang, "fdv")}</span><b>{fmtMoney(q?.fully_diluted_market_cap, "USD", lang, { compact: true })}</b><i>{fmtMoney(qi?.fully_diluted_market_cap, "IDR", lang, { compact: true })}</i></div>
              <div className="kpi"><span>{t(lang, "dominance")}</span><b>{q?.market_cap_dominance != null ? `${fmtNum(q.market_cap_dominance, lang, 2)}%` : "—"}</b><i>{t(lang, "pairs")}: {fmtNum(l.num_market_pairs, lang, 0)}</i></div>
              <div className="kpi"><span>{t(lang, "circ")}</span><b>{fmtNum(l.circulating_supply, lang, 0)} {symbol}</b>{l.max_supply ? <i>{fmtNum(((l.circulating_supply ?? 0) / l.max_supply) * 100, lang, 1)}% {L("of max", "dari maks")}</i> : null}</div>
              <div className="kpi"><span>{t(lang, "total")}</span><b>{fmtNum(l.total_supply, lang, 0)}</b></div>
              <div className="kpi"><span>{t(lang, "max")}</span><b>{l.max_supply ? fmtNum(l.max_supply, lang, 0) : l.infinite_supply ? "∞" : "—"}</b></div>
              <div className="kpi"><span>{t(lang, "rank")}</span><b>#{l.cmc_rank ?? "—"}</b><i>{L("added", "masuk")} {fmtDate(l.date_added, lang)}</i></div>
            </div>
            <div className="changes">
              <div>1h {chg(q?.percent_change_1h)}</div><div>24h {chg(q?.percent_change_24h)}</div><div>7d {chg(q?.percent_change_7d)}</div><div>30d {chg(q?.percent_change_30d)}</div>
              {q?.percent_change_60d != null && <div>60d {chg(q.percent_change_60d)}</div>}{q?.percent_change_90d != null && <div>90d {chg(q.percent_change_90d)}</div>}
              <div className="muted">{L("Trending status: not available on this API plan (trending endpoints answer 403).", "Status trending: tidak tersedia di paket API ini (endpoint trending menjawab 403).")}</div>
            </div>
          </>
        )}
        <Evidence lang={lang} receipts={[usd.receipt, idr.receipt]} note={L("Two calls because the Startup plan allows one convert currency per request. IDR figures come from convert=IDR, not from multiplying USD.", "Dua request karena paket Startup hanya mengizinkan satu mata uang convert per request. Angka IDR dari convert=IDR, bukan hasil kali USD.")} />
      </section>

      <div className="c-half"><TokenSafety lang={lang} report={safety} receipts={secRaw && searchRaw ? [secRaw.receipt, searchRaw.receipt, info.receipt] : [info.receipt]} /></div>

      <div className="c-half"><DexData lang={lang} native={native} token={dexToken} pairs={dexPairs} receipts={dexTokRaw && dexPoolRaw ? [dexTokRaw.receipt, dexPoolRaw.receipt] : []} /></div>

      <section id="returns" className="section card c-full">
        <div className="section-head"><h2>{t(lang, "returns")}</h2><Link className="small" href="/methodology#returns">{L("How we compute this", "Cara menghitung")}</Link></div>
        <p className="muted small" style={{ marginTop: -6 }}>{L("Return of a month = last daily close of the month ÷ last daily close of the previous month − 1 (UTC, USD). Tap a cell for the two prices behind it.", "Return bulan = penutupan harian terakhir bulan itu ÷ penutupan terakhir bulan sebelumnya − 1 (UTC, USD). Ketuk sel untuk melihat dua harga di baliknya.")}</p>
        <ReturnsHeatmap table={table} lang={lang} symbol="" />
        <Evidence lang={lang} receipts={[hist.pro.receipt]} />
      </section>

      <section id="events" className="section grid2">
        <div className="card">
          <div className="section-head"><h2>{t(lang, "timeline")}</h2>{timeline.verifiedAt && <span className="muted small">{L("verified", "diverifikasi")} {timeline.verifiedAt}</span>}</div>
          {!timeline.items.some((e) => e.origin === "curated") && <div className="empty" style={{ marginBottom: 12 }}>{t(lang, "noEvents")}</div>}
          {timeline.method && <p className="muted small">{timeline.method}</p>}
          <ul className="tl">
            {[...timeline.items].reverse().map((e, i) => (
              <li key={i} className={`t-${e.type}`}>
                <div className="when">{fmtDate(e.date, lang)}{e.time_utc ? ` · ${e.time_utc} UTC` : ""}{e.block != null ? ` · ${L("block", "blok")} ${fmtNum(e.block, lang, 0)}` : ""}</div>
                <div className="what">{e.title[lang]} <span className="pill ok">{t(lang, "confirmed")}</span>{e.origin === "cmc" && <span className="pill">CMC</span>}</div>
                <p>{e.desc[lang]}</p>
                <div className="src"><a href={e.source} target="_blank" rel="noreferrer">{t(lang, "source")} ↗</a>{e.source_2 && <> · <a href={e.source_2} target="_blank" rel="noreferrer">{L("protocol rule", "aturan protokol")} ↗</a></>}</div>
              </li>
            ))}
          </ul>
          <Evidence lang={lang} receipts={[info.receipt]} note={L("CMC-tagged items come from /v2/cryptocurrency/info. Curated items come from data/events/*.json with a source per line.", "Item bertanda CMC dari /v2/cryptocurrency/info. Item kurasi dari data/events/*.json dengan sumber per baris.")} />
        </div>
        <div className="card" id="upcoming">
          <div className="section-head"><h2>{t(lang, "upcoming")}</h2></div>
          {upcoming.length === 0 && <div className="empty">{t(lang, "noUpcoming")}</div>}
          {upcoming.map(({ u, est }, i) => (
            <div key={i} className="up-card" data-testid="upcoming">
              <div className="what"><b>{u.title[lang]}</b> <span className={`pill ${u.status === "confirmed" ? "ok" : "warn"}`}>{t(lang, u.status)}</span></div>
              {est && (
                <>
                  <div className="countdown">≈ {fmtDate(est.eta, lang)}</div>
                  <div className="small muted">{L(`${fmtNum(est.blocksLeft, lang, 0)} blocks to go (height ${fmtNum(est.height, lang, 0)} of ${fmtNum(u.target_block, lang, 0)}).`, `${fmtNum(est.blocksLeft, lang, 0)} blok lagi (tinggi ${fmtNum(est.height, lang, 0)} dari ${fmtNum(u.target_block, lang, 0)}).`)} {L("Block height from", "Tinggi blok dari")} <a href={est.source ?? "#"} target="_blank" rel="noreferrer">{est.source?.replace(/^https?:\/\//, "").split("/")[0]}</a> ({est.live ? L("live", "live") : L(`snapshot ${est.at.slice(0, 10)}`, `snapshot ${est.at.slice(0, 10)}`)}, {L("not CoinMarketCap", "bukan CoinMarketCap")}).</div>
                </>
              )}
              {!est && <div className="countdown">{L("Date not set", "Tanggal belum ditetapkan")}</div>}
              <p className="small">{u.desc[lang]}</p>
              <a className="small" href={u.source} target="_blank" rel="noreferrer">{t(lang, "source")} ↗</a>
            </div>
          ))}
          {upcoming.length > 0 && <p className="muted small">{L("Token unlocks, exchange listings and airdrops are not offered by the CoinMarketCap API on this plan (/v1/cryptocurrency/airdrops answers 403), so none are shown.", "Unlock token, listing exchange, dan airdrop tidak tersedia dari API CoinMarketCap di paket ini (/v1/cryptocurrency/airdrops menjawab 403), jadi tidak ditampilkan.")}</p>}
        </div>
      </section>

      <section id="convert" className="section card c-5">
        <div className="section-head"><h2>{t(lang, "convertTitle")}: {symbol}</h2></div>
        <Converter bare lang={lang} initial={lang === "id" ? `1 ${symbol} ke IDR` : `1 ${symbol} to IDR`} examples={lang === "id" ? [`1 ${symbol} ke IDR`, `1jt IDR ke ${symbol}`, `1 ${symbol} ke BTC`, `100 ${symbol} ke USD`] : [`1 ${symbol} to IDR`, `1jt IDR to ${symbol}`, `1 ${symbol} to BTC`, `100 ${symbol} to USD`]} />
      </section>

      <section id="about" className="section grid2">
        <div className="card">
          <h2 style={{ marginBottom: 8 }}>{t(lang, "about")} {name}</h2>
          {ci?.description ? <p className="desc">{ci.description}</p> : <div className="empty">{L("CoinMarketCap has no description for this coin.", "CoinMarketCap tidak punya deskripsi untuk koin ini.")}</div>}
          {ci?.notice && <p className="small" style={{ color: "var(--warn)" }}>⚠ {ci.notice}</p>}
          <h3 style={{ marginTop: 14 }}>{t(lang, "links")}</h3>
          <div className="linklist">
            {urlGroups.flatMap(([k, label]) => (ci?.urls?.[k] ?? []).slice(0, k === "explorer" ? 3 : 1).map((u, i) => <a key={k + i} href={u} target="_blank" rel="noreferrer nofollow">{label}{k === "explorer" && i ? ` ${i + 1}` : ""} ↗</a>))}
            <a href={`https://coinmarketcap.com/currencies/${slug}/`} target="_blank" rel="noreferrer">CoinMarketCap ↗</a>
          </div>
          {ci?.date_launched && <p className="small muted">{L("Launched", "Diluncurkan")}: {fmtDate(ci.date_launched, lang)}</p>}
          {l?.platform && <p className="small muted">{L("Contract", "Kontrak")} ({l.platform.name}): <code>{l.platform.token_address}</code></p>}
          <Evidence lang={lang} receipts={[info.receipt]} />
        </div>
        <div className="card">
          <h2 style={{ marginBottom: 8 }}>{t(lang, "categories")}</h2>
          {cats.categories.length ? (
            <table className="table-ev">
              <thead><tr><th>{L("Category", "Kategori")}</th><th>{L("Coins", "Koin")}</th><th>{L("Avg 24h", "Rata2 24j")}</th></tr></thead>
              <tbody>{[...cats.categories].sort((a: any, b: any) => (b.market_cap ?? 0) - (a.market_cap ?? 0)).slice(0, 10).map((c: any) => <tr key={c.id}><td>{c.name}</td><td>{fmtNum(c.num_tokens, lang, 0)}</td><td className={c.avg_price_change >= 0 ? "up" : "down"}>{fmtPct(c.avg_price_change, lang, 2)}</td></tr>)}</tbody>
            </table>
          ) : <div className="empty">{L("CoinMarketCap lists no categories for this coin.", "CoinMarketCap tidak mencantumkan kategori untuk koin ini.")}</div>}
          {l?.tags?.length ? (() => { const main = l.tags.filter((tg) => !/portfolio/i.test(tg.slug)); const port = l.tags.length - main.length; return <><h3 style={{ marginTop: 14 }}>Tags</h3><div className="taglist">{main.slice(0, 16).map((tg) => <span className="tag" key={tg.slug}>{tg.name}</span>)}{port > 0 && <span className="tag">+{port} {L("investor portfolio tags", "tag portofolio investor")}</span>}</div></>; })() : null}
          <Evidence lang={lang} receipts={[cats.receipt]} />
        </div>
      </section>

      <section id="community" className="section card c-7">
        <div className="section-head"><h2>{t(lang, "community")}</h2></div>
        <Community latest={cLatest} top={cTop} lang={lang} slug={slug} symbol={symbol} />
        <Evidence lang={lang} receipts={[cLatest.receipt, cTop.receipt]} />
      </section>
      </div>
    </>
  );
}
