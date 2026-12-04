import Link from "next/link";
import type { Lang } from "@/lib/format";
import { fmtMoney, fmtNum, fmtDate } from "@/lib/format";
import { fearGreedLabel, type FearGreed } from "@/lib/market";
import type { Receipt } from "@/lib/cmc";
import { loadArchive, mapStats } from "@/lib/data";
import { getAltSeason, getCmc20, getEtf, getMcapHistory, getOpenInterest, getTop10, getVolmex } from "@/lib/overview";
import { getMcapRange } from "@/lib/intraday";
import { altSeasonLabel, compactUsd, dominanceSplit, gaugeAngle, type McapPoint } from "@/lib/overview-map";
import { Evidence } from "./Evidence";
import { LiveMiniCards, LiveStamp, LiveTop10, Sparkline2 } from "./Live";
import { McapChart } from "./McapChart";
import { MarketBrief } from "./MarketBrief";
import { rankMovers, type Mover } from "@/lib/movers";

type Glob = { marketCap: number | null; volume24h: number | null; marketCapChange24h: number | null; volumeChange24h?: number | null; btcDominance: number | null; ethDominance: number | null; btcDominanceChange24h: number | null; ethDominanceChange24h: number | null; activeCryptos: number | null; lastUpdated: string | null } | null;

function Unavailable({ lang, reason, what }: { lang: Lang; reason: "plan" | "error"; what: string }) {
  return (
    <div className="empty unavailable">
      <b>{reason === "plan" ? (lang === "id" ? "Tidak tersedia di paket API saat ini." : "Not available on current API plan.") : (lang === "id" ? "Sementara tidak tersedia." : "Temporarily unavailable.")}</b>{" "}
      {lang === "id" ? `Kami tidak menampilkan angka karangan untuk ${what}.` : `We show no made-up numbers for ${what}.`}
    </div>
  );
}

function CardShell({ title, tag, children, receipts, note, lang, className = "", id }: { title: string; tag?: string; children: React.ReactNode; receipts: Receipt[]; note?: string; lang: Lang; className?: string; id?: string }) {
  return (
    <div className={`glass pcard ${className}`} id={id}>
      <div className="pcard-head"><h3>{title}</h3>{tag && <span className="ptag">{tag}</span>}</div>
      {children}
      <Evidence receipts={receipts} lang={lang} note={note} />
    </div>
  );
}

const Chip = ({ v, d = 2, suffix = "" }: { v: number | null | undefined; d?: number; suffix?: string }) =>
  v == null ? null : <span className={`chip-chg ${v >= 0 ? "up" : "down"}`}>{v >= 0 ? "▲" : "▼"} {Math.abs(v).toFixed(d)}%{suffix}</span>;

/* ---- Fear & Greed gauge ---- */
function Gauge({ value, label, lang }: { value: number; label: string; lang: Lang }) {
  const R = 78, cx = 100, cy = 100;
  const seg = [["#ea3943", 0, 25], ["#f5841f", 25, 45], ["#f3c623", 45, 55], ["#9fd356", 55, 75], ["#16c784", 75, 100]] as const;
  const pt = (pct: number, r = R) => { const a = Math.PI * (1 - pct / 100); return [cx + r * Math.cos(a), cy - r * Math.sin(a)]; };
  const arc = (a: number, b: number) => { const [x1, y1] = pt(a), [x2, y2] = pt(b); return `M${x1.toFixed(2)},${y1.toFixed(2)}A${R},${R} 0 0 1 ${x2.toFixed(2)},${y2.toFixed(2)}`; };
  const ang = gaugeAngle(value);
  return (
    <div className="gauge">
      <svg viewBox="0 0 200 118" role="img" aria-label={`${lang === "id" ? "Fear & Greed" : "Fear and Greed"} ${value}: ${label}`}>
        {seg.map(([c, a, b], i) => <path key={i} d={arc(a + (i ? 0.6 : 0), b - (i < 4 ? 0.6 : 0))} stroke={c} strokeWidth="13" fill="none" strokeLinecap="butt" opacity="0.95" />)}
        <g transform={`rotate(${ang} ${cx} ${cy})`}><path d={`M${cx - 3},${cy} L${cx},${cy - R + 10} L${cx + 3},${cy} Z`} className="gauge-needle" /></g>
        <circle cx={cx} cy={cy} r="6" className="gauge-hub" />
      </svg>
      <div className="gauge-val num">{value}</div>
      <div className="gauge-label">{label}</div>
    </div>
  );
}

/* ---- ETF bars ---- */
function EtfBars({ days, lang }: { days: { t: number; total: number; btc: number; eth: number }[]; lang: Lang }) {
  const W = 560, H = 270, PT = 8, PB = 20, PL = 4, PR = 74;
  const max = Math.max(...days.map((d) => Math.max(d.btc + Math.max(0, d.eth), 0, d.total)), 1);
  const min = Math.min(...days.map((d) => Math.min(Math.min(d.btc, 0) + Math.min(d.eth, 0), d.total, 0)), -1);
  const y = (v: number) => PT + (1 - (v - min) / (max - min)) * (H - PT - PB);
  const bw = ((W - PL - PR) / days.length) * 0.66, step = (W - PL - PR) / days.length;
  const pos = (v: number) => v > 0 ? v : 0, neg = (v: number) => v < 0 ? v : 0;
  const tks = [max, max / 2, 0, min / 2, min].filter((v, i, a) => a.indexOf(v) === i);
  const dl = (t: number) => new Intl.DateTimeFormat(lang === "id" ? "id-ID" : "en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(t);
  return (
    <svg className="etf-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={lang === "id" ? "Arus bersih ETF kripto per hari" : "Crypto ETF net flow per day"}>
      {tks.map((v, i) => <g key={i}><line className="cb-grid" x1={PL} x2={W - PR} y1={y(v)} y2={y(v)} style={v === 0 ? { strokeOpacity: 0.9 } : undefined} /><text className="cb-axis" x={W - PR + 5} y={y(v) + 3}>{compactUsd(v, lang).replace(/[.,]\d+/, "")}</text></g>)}
      {days.map((d, i) => {
        const x = PL + i * step + (step - bw) / 2;
        const b = d.btc, e = d.eth;
        return (
          <g key={d.t}>
            <title>{`${dl(d.t)} · BTC ${compactUsd(b, lang)} · ETH ${compactUsd(e, lang)} · Σ ${compactUsd(d.total, lang)}`}</title>
            {pos(b) > 0 && <rect x={x} width={bw} y={y(pos(b))} height={y(0) - y(pos(b))} fill="#f7931a" />}
            {pos(e) > 0 && <rect x={x} width={bw} y={y(pos(b) + pos(e))} height={y(pos(b)) - y(pos(b) + pos(e))} fill="#2e86ff" />}
            {neg(b) < 0 && <rect x={x} width={bw} y={y(0)} height={y(neg(b)) - y(0)} fill="#f7931a" />}
            {neg(e) < 0 && <rect x={x} width={bw} y={y(neg(b))} height={y(neg(b) + neg(e)) - y(neg(b))} fill="#2e86ff" />}
          </g>
        );
      })}
      {[0, Math.floor(days.length / 2), days.length - 1].map((i, k) => <text key={k} className="cb-axis" textAnchor={k === 0 ? "start" : k === 2 ? "end" : "middle"} x={k === 0 ? PL : k === 2 ? W - PR : PL + i * step + step / 2} y={H - 5}>{dl(days[i].t)}</text>)}
    </svg>
  );
}

function MiniLine({ values, color }: { values: number[]; color: string }) {
  if (values.length < 2) return null;
  const lo = Math.min(...values), hi = Math.max(...values), W = 120, H = 34;
  const d = values.map((v, i) => `${i ? "L" : "M"}${((i / (values.length - 1)) * W).toFixed(1)},${(H - 3 - ((v - lo) / (hi - lo || 1)) * (H - 6)).toFixed(1)}`).join("");
  return <svg className="mini-spark" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden><path d={d} fill="none" stroke={color} strokeWidth="1.6" vectorEffect="non-scaling-stroke" /></svg>;
}

/** One KPI tile in the top dashboard row. Values are passed in from data already fetched above; nothing new is requested. */
function Kpi({ label, value, sub, href, tone }: { label: string; value: React.ReactNode; sub?: React.ReactNode; href: string; tone?: "up" | "down" | "" }) {
  return (
    <a href={href} className="glass kpi-card">
      <span className="kpi-label">{label}</span>
      <b className={`kpi-value num ${tone ?? ""}`}>{value}</b>
      <span className="kpi-sub">{sub ?? "\u00a0"}</span>
    </a>
  );
}

/**
 * Home dashboard body. Renders a fragment of grid panels (span-* classes) that sit in the page's `.dash` grid.
 * `movers` is slotted in beside the live top-10 so the dashboard rows line up; all data and receipts are unchanged.
 */
export async function MarketPulse({ lang, usd, idr, fg, receipts, movers, moverRows, moverReceipts }: { lang: Lang; usd: Glob; idr: Glob; fg: FearGreed | null; receipts: { fg: Receipt[]; global: Receipt[] }; movers?: React.ReactNode; moverRows?: Mover[]; moverReceipts?: Receipt[] }) {
  const L = (en: string, id: string) => (lang === "id" ? id : en);
  const [alt, c20, mcap, oi, etf, vol, live, m1] = await Promise.all([getAltSeason(), getCmc20(), getMcapHistory(), getOpenInterest(), getEtf(), getVolmex(), getTop10().catch(() => null), getMcapRange("1m").catch(() => null)]);

  // 30 daily closes per mini card from our committed archive (labelled 30d). No live fabrication.
  const spark: Record<number, number[]> = {};
  for (const id of [1, 1027, 1839, 5426, 52]) spark[id] = loadArchive(id)?.points.slice(-30).map((p) => p[1]) ?? [];

  // Market cap chart: the 365 daily points + today's real snapshot from global-metrics latest.
  let series: McapPoint[] = mcap.data ?? [];
  if (series.length && usd?.marketCap != null) {
    const bd = usd.btcDominance, ed = usd.ethDominance, cap = usd.marketCap;
    series = [...series, { t: Date.parse(usd.lastUpdated ?? "") || Date.now(), cap, vol: usd.volume24h, btc: bd != null ? cap * bd / 100 : null, eth: ed != null ? cap * ed / 100 : null, others: bd != null && ed != null ? cap * Math.max(0, 100 - bd - ed) / 100 : null }];
  }
  const dom = dominanceSplit(usd?.btcDominance ?? null, usd?.ethDominance ?? null);
  const fgLabel = fg ? fearGreedLabel(fg.classification, lang) : "";
  const altLbl = alt.data ? altSeasonLabel(alt.data.now.index) : null;
  const a = alt.data?.now;

  const topGainer = rankMovers(moverRows ?? [], "24h", "gainers", { limit: 1 })[0];
  const topLoser = rankMovers(moverRows ?? [], "24h", "losers", { limit: 1 })[0];
  const briefInput = {
    marketCap: usd?.marketCap, marketCapChange24h: usd?.marketCapChange24h, volume24h: usd?.volume24h, volumeChange24h: usd?.volumeChange24h,
    btcDominance: usd?.btcDominance, btcDominanceChange24h: usd?.btcDominanceChange24h, ethDominance: usd?.ethDominance,
    fearGreed: fg ? { value: fg.value, classification: fg.classification } : null,
    altSeasonIndex: a?.index, cmc20Change24h: c20.data?.now.chg24h,
    topGainer: topGainer?.change24h != null ? { symbol: topGainer.symbol, change24h: topGainer.change24h } : null,
    topLoser: topLoser?.change24h != null ? { symbol: topLoser.symbol, change24h: topLoser.change24h } : null,
  };

  return (
    <>
      <MarketBrief lang={lang} input={briefInput} updatedIso={usd?.lastUpdated ?? fg?.updated ?? null}
        receipts={[...receipts.global.slice(0, 1), ...receipts.fg, ...alt.receipts.slice(0, 1), ...c20.receipts.slice(0, 1), ...(moverRows?.length ? (moverReceipts ?? []).slice(0, 1) : [])]} />

      <div className="span-12 dash-head" id="overview">
        <div>
          <span className="eyebrow">{L("From zero to on-chain", "Dari nol ke on-chain")}</span>
          <h2 className="pulse-title">{L("Market Overview", "Ringkasan Pasar")}</h2>
          <p className="muted small pulse-sub">{L("Data: CoinMarketCap API", "Data: CoinMarketCap API")} · {L("USD", "USD")}{` · ${fmtNum(mapStats().count, lang, 0)} ${L("active coins in the CMC map", "koin aktif di peta CMC")} (${fmtDate(mapStats().generatedAt, lang)})`}</p>
        </div>
        <LiveStamp lang={lang} />
      </div>

      <div className="span-12 kpi-row" aria-label={L("Key market numbers", "Angka pasar utama")}>
        <Kpi href="#overview-chart" label={L("Market cap", "Kapitalisasi")} value={compactUsd(usd?.marketCap ?? null, lang)} sub={<Chip v={usd?.marketCapChange24h} suffix=" 24h" />} />
        <Kpi href="#overview-chart" label={L("Volume 24h", "Volume 24j")} value={compactUsd(usd?.volume24h ?? null, lang)} sub={<span className="muted">{L("global metrics", "metrik global")}</span>} />
        <Kpi href="#dominance" label={L("BTC dominance", "Dominasi BTC")} value={usd?.btcDominance != null ? `${usd.btcDominance.toFixed(1)}%` : "—"} sub={<Chip v={usd?.btcDominanceChange24h} suffix=" 24h" />} />
        <Kpi href="#fear-greed" label="Fear & Greed" value={fg ? fg.value : "—"} sub={<span className="muted">{fg ? fgLabel : L("unavailable", "tidak tersedia")}</span>} />
        <Kpi href="#alt-season" label={L("Altcoin Season", "Altcoin Season")} value={a ? <>{a.index}<span className="kpi-unit">/100</span></> : "—"} sub={<span className="muted">{altLbl === "altcoin" ? L("Altcoin season", "Musim altcoin") : altLbl === "bitcoin" ? L("Bitcoin season", "Musim Bitcoin") : altLbl ? L("Neutral zone", "Zona netral") : L("unavailable", "tidak tersedia")}</span>} />
        <Kpi href="#cmc20" label="CMC20" value={c20.data ? `$${c20.data.now.value.toFixed(2)}` : "—"} sub={c20.data ? <Chip v={c20.data.now.chg24h} suffix=" 24h" /> : <span className="muted">{L("unavailable", "tidak tersedia")}</span>} />
      </div>

      <div className="span-12"><LiveMiniCards lang={lang} spark={spark} /></div>

      <div className="span-8 dash-col dash-main">
          {series.length > 1 ? (
            <div className="pcard-chart" id="overview-chart">
              <McapChart points={series} initial1m={m1 && !m1.unavailable ? { points: m1.points, fetchedAt: m1.fetchedAt } : null} lang={lang} capNow={usd?.marketCap ?? null} volNow={usd?.volume24h ?? null} capChg24h={usd?.marketCapChange24h ?? null} />
              <div className="glass pcard pcard-flat"><Evidence receipts={[...receipts.global.slice(0, 1), ...(m1?.receipt ? [m1.receipt] : []), ...mcap.receipts]} lang={lang} note={L("Chart: /v1/global-metrics/quotes/historical. 1M = 4-hour points (2 credits, cached 4 h), 24H = 15-minute points (1 credit, cached 15 min), 1W = hourly (2 credits, cached 1 h), loaded when you open the tab. 90D and 1Y = 365 daily points (4 credits, cached 12 h). Header numbers: global-metrics latest (keyless). Today's point is appended from the latest snapshot.", "Grafik: /v1/global-metrics/quotes/historical. 1M = 30 hari, titik per 4 jam (2 kredit, cache 4 jam), 24H = titik per 15 menit (1 kredit, cache 15 menit), 1W = per jam (2 kredit, cache 1 jam), dimuat saat tab dibuka. 90D dan 1Y = 365 titik harian (4 kredit, cache 12 jam). Angka header: global-metrics latest (tanpa key). Titik hari ini ditambahkan dari snapshot terbaru.")} /></div>
            </div>
          ) : <CardShell lang={lang} title={L("Crypto Market Cap", "Kapitalisasi Pasar Kripto")} receipts={mcap.receipts}><Unavailable lang={lang} reason={mcap.unavailable ?? "error"} what={L("the market cap chart", "grafik kapitalisasi")} /></CardShell>}
          <CardShell lang={lang} id="dominance" title={L("Bitcoin Dominance", "Dominasi Bitcoin")} tag={L("global metrics", "metrik global")} receipts={receipts.global}>
            {dom ? (<>
              <div className="dom-bar" role="img" aria-label={`BTC ${dom.btc.toFixed(1)}%, ETH ${dom.eth.toFixed(1)}%`}>
                <span style={{ width: `${dom.btc}%`, background: "#f7931a" }} /><span style={{ width: `${dom.eth}%`, background: "#2e86ff" }} /><span style={{ width: `${dom.others}%`, background: "#7c8aa5" }} />
              </div>
              <div className="dom-legend num">
                <span><i style={{ background: "#f7931a" }} />Bitcoin <b>{dom.btc.toFixed(1)}%</b> <Chip v={usd?.btcDominanceChange24h} d={2} /></span>
                <span><i style={{ background: "#2e86ff" }} />Ethereum <b>{dom.eth.toFixed(1)}%</b> <Chip v={usd?.ethDominanceChange24h} d={2} /></span>
                <span><i style={{ background: "#7c8aa5" }} />{L("Others", "Lainnya")} <b>{dom.others.toFixed(1)}%</b></span>
              </div>
            </>) : <Unavailable lang={lang} reason="error" what={L("dominance", "dominasi")} />}
          </CardShell>
      </div>

      <div className="span-4 dash-col dash-side">
          <CardShell lang={lang} id="fear-greed" title={L("Fear & Greed", "Fear & Greed")} tag={L("CMC index", "Indeks CMC")} receipts={receipts.fg}>
            {fg ? <Gauge value={fg.value} label={fgLabel} lang={lang} /> : <Unavailable lang={lang} reason="error" what="Fear & Greed" />}
            {fg?.updated && <p className="muted tiny pcard-foot">{L("CMC classification, as returned · ", "Klasifikasi CMC, apa adanya · ")}{fmtDate(fg.updated, lang, true)}</p>}
          </CardShell>

          <CardShell lang={lang} id="alt-season" title={L("Altcoin Season Index", "Indeks Altcoin Season")} tag={L("CMC index", "Indeks CMC")} receipts={alt.receipts}>
            {a && altLbl ? (<>
              <div className="big-row"><b className="num big">{a.index}</b><span className="muted">/100</span><span className={`pill ${altLbl === "altcoin" ? "ok" : altLbl === "bitcoin" ? "warn" : ""}`}>{altLbl === "altcoin" ? L("Altcoin season", "Musim altcoin") : altLbl === "bitcoin" ? L("Bitcoin season", "Musim Bitcoin") : L("Neutral zone", "Zona netral")}</span></div>
              <div className="meter alt-meter" role="img" aria-label={`${a.index} / 100`}><span className="meter-dot" style={{ left: `${a.index}%` }} /></div>
              <div className="meter-labels"><span>{L("Bitcoin Season", "Musim Bitcoin")}</span><span>{L("Altcoin Season", "Musim Altcoin")}</span></div>
              <p className="muted tiny pcard-foot">{a.yearlyHigh != null && <>{L("1y high", "Tertinggi 1th")} <b className="num">{a.yearlyHigh}</b>{a.yearlyHighDate ? ` (${fmtDate(a.yearlyHighDate, lang)})` : ""} · </>}{a.yearlyLow != null && <>{L("low", "terendah")} <b className="num">{a.yearlyLow}</b>{a.yearlyLowDate ? ` (${fmtDate(a.yearlyLowDate, lang)})` : ""}</>}</p>
            </>) : <Unavailable lang={lang} reason={alt.unavailable ?? "error"} what={L("the Altcoin Season Index", "Indeks Altcoin Season")} />}
          </CardShell>

          <CardShell lang={lang} id="cmc20" title={L("CoinMarketCap 20 Index", "Indeks CoinMarketCap 20")} tag={L("CMC index", "Indeks CMC")} receipts={c20.receipts}>
            {c20.data ? (<>
              <div className="big-row"><b className="num big">${c20.data.now.value.toFixed(2)}</b><Chip v={c20.data.now.chg24h} suffix=" 24h" /></div>
              <MiniLine values={c20.data.hist.map((h) => h.v)} color={(c20.data.hist.at(-1)?.v ?? 0) >= (c20.data.hist[0]?.v ?? 0) ? "var(--up)" : "var(--down)"} />
              <p className="muted tiny pcard-foot">{L("Last 10 daily values · top weights: ", "10 nilai harian terakhir · bobot teratas: ")}{c20.data.now.constituents.slice(0, 3).map((c) => `${c.symbol} ${c.weight.toFixed(1)}%`).join(" · ")}</p>
            </>) : <Unavailable lang={lang} reason={c20.unavailable ?? "error"} what={L("the CMC20 index", "indeks CMC20")} />}
          </CardShell>
      </div>

      <div className="span-7 glass pcard live-card" id="live">
        <div className="pcard-head"><h3>{L("Live prices · Top 10", "Harga live · Top 10")}</h3><LiveStamp lang={lang} /></div>
        <LiveTop10 lang={lang} />
        <p className="muted tiny pcard-foot">{L("Near-live: one shared CoinMarketCap listings call, refreshed about once a minute (the data's own cadence) while this tab is open. Prices flash green/red when they change. IDR shown is derived at CMC's USD→IDR rate.", "Hampir live: satu panggilan listing CoinMarketCap bersama, diperbarui sekitar tiap menit (kadensi datanya) saat tab ini terbuka. Harga berkedip hijau/merah saat berubah. IDR adalah turunan dari kurs USD→IDR CMC.")}</p>
        <Evidence receipts={[live?.receipt]} lang={lang} note={L("One shared server call per 45 s cache window (CDN s-maxage 30 s); keyless public API first, 0 credits. Browsers poll /api/live/top10 every 60 s while the tab is visible.", "Satu panggilan server bersama per jendela cache 45 dtk (CDN s-maxage 30 dtk); API publik tanpa key lebih dulu, 0 kredit. Browser melakukan polling /api/live/top10 tiap 60 dtk saat tab terlihat.")} />
      </div>
      {movers && <div className="span-5 dash-col">{movers}</div>}

      <div className="span-7 dash-col">
        <CardShell lang={lang} className="etf-card" title={L("Crypto ETFs net flow", "Arus bersih ETF kripto")} tag={L("30 days · BTC + ETH", "30 hari · BTC + ETH")} receipts={etf.receipts} note={L("Source: CoinMarketCap's own website data-api (api.coinmarketcap.com/data-api/v3/etf/overview/netflow/chart). It is public and keyless but it is NOT the Pro API, so it is labelled separately.", "Sumber: data-api situs CoinMarketCap sendiri (api.coinmarketcap.com/data-api/v3/etf/overview/netflow/chart). Publik dan tanpa key tetapi BUKAN Pro API, jadi diberi label terpisah.")}>
          {etf.data ? (<>
            <div className="etf-top">
              <div><span className="muted tiny">{L("Latest day", "Hari terakhir")} · {fmtDate(new Date(etf.data.latest.t).toISOString(), lang)}</span><div className={`num big2 ${etf.data.latest.total >= 0 ? "up" : "down"}`}>{etf.data.latest.total >= 0 ? "+" : "−"}{compactUsd(Math.abs(etf.data.latest.total), lang)}</div></div>
              <div><span className="muted tiny">{L("30-day net", "Neto 30 hari")}</span><div className={`num big2 ${etf.data.sum >= 0 ? "up" : "down"}`}>{etf.data.sum >= 0 ? "+" : "−"}{compactUsd(Math.abs(etf.data.sum), lang)}</div></div>
              <div className="etf-legend"><span><i style={{ background: "#f7931a" }} />BTC</span><span><i style={{ background: "#2e86ff" }} />ETH</span></div>
            </div>
            <div className="etf-box"><EtfBars days={etf.data.days} lang={lang} /></div>
          </>) : <Unavailable lang={lang} reason={etf.unavailable ?? "error"} what={L("ETF net flow", "arus ETF")} />}
        </CardShell>
      </div>

        <div className="span-5 dash-col pulse-stack">
          <CardShell lang={lang} title={L("Open Interest", "Open Interest")} tag={L("derived · BTC + ETH", "turunan · BTC + ETH")} receipts={oi.receipts} note={L("DERIVED, not CMC's all-coins total: we sum open_interest (USD) over the BTC and ETH derivatives pairs CMC lists (/v5/cryptocurrency/derivatives/market-pairs/list/latest), keeping only pairs with no outlier flag and no data-quality exclusions. Cached 2 h.", "TURUNAN, bukan total semua koin dari CMC: kami menjumlahkan open_interest (USD) dari pasangan derivatif BTC dan ETH yang didaftar CMC (/v5/cryptocurrency/derivatives/market-pairs/list/latest), hanya pasangan tanpa tanda outlier dan tanpa pengecualian kualitas data. Cache 2 jam.")}>
            {oi.data ? (<>
              <div className="two-nums">
                <div><span className="muted tiny">{L("Perpetuals", "Perpetual")}</span><div className="num big2">{compactUsd(oi.data.perpetual.usd, lang)}</div><span className="muted tiny num">{oi.data.perpetual.pairs} {L("pairs", "pasangan")}</span></div>
                <div><span className="muted tiny">{L("Futures", "Futures")}</span><div className="num big2">{oi.data.futures.pairs ? compactUsd(oi.data.futures.usd, lang) : "—"}</div><span className="muted tiny num">{oi.data.futures.pairs} {L("pairs", "pasangan")}</span></div>
              </div>
              <p className="muted tiny pcard-foot">{L("BTC + ETH only. ", "Hanya BTC + ETH. ")}</p>
            </>) : <Unavailable lang={lang} reason={oi.unavailable ?? "error"} what={L("open interest", "open interest")} />}
          </CardShell>

          <CardShell lang={lang} title={L("Volmex Implied Volatility", "Volatilitas Implisit Volmex")} tag="BVIV · EVIV" receipts={vol.receipts} note={L("Source: CoinMarketCap's website data-api (api.coinmarketcap.com/data-api/v4/volmex-implied-volatility/chart), Volmex indices as shown on CMC. Not the Pro API. The % change is computed by us over the window returned.", "Sumber: data-api situs CoinMarketCap (api.coinmarketcap.com/data-api/v4/volmex-implied-volatility/chart), indeks Volmex seperti di CMC. Bukan Pro API. Persen perubahan dihitung sendiri pada jendela yang dikembalikan.")}>
            {vol.data ? (<>
              <div className="two-nums">
                <div><span className="muted tiny">Bitcoin (BVIV)</span><div className="num big2">{vol.data.btc.toFixed(2)}</div><Chip v={vol.data.btcChg} d={1} suffix={` ${vol.data.windowDays}d`} /><MiniLine values={vol.data.points.map((p) => p.btc)} color="#f7931a" /></div>
                <div><span className="muted tiny">Ethereum (EVIV)</span><div className="num big2">{vol.data.eth.toFixed(2)}</div><Chip v={vol.data.ethChg} d={1} suffix={` ${vol.data.windowDays}d`} /><MiniLine values={vol.data.points.map((p) => p.eth)} color="#2e86ff" /></div>
              </div>
            </>) : <Unavailable lang={lang} reason={vol.unavailable ?? "error"} what={L("implied volatility", "volatilitas implisit")} />}
          </CardShell>
        </div>
    </>
  );
}
