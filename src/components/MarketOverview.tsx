import Link from "next/link";
import type { Receipt } from "@/lib/cmc";
import type { Lang } from "@/lib/format";
import { fmtMoney, fmtNum, fmtPct, fmtDate } from "@/lib/format";
import { Evidence } from "@/components/Evidence";
import { fearGreedLabel, type FearGreed, type GlobalMetrics, type TopCoin } from "@/lib/market";

export function MarketOverview({
  lang,
  usd,
  idr,
  fg,
  coins,
  receipts,
}: {
  lang: Lang;
  usd: (GlobalMetrics & { btcDominance: number | null; ethDominance: number | null; btcDominanceChange24h: number | null; ethDominanceChange24h: number | null; activeCryptos: number | null }) | null;
  idr: GlobalMetrics | null;
  fg: FearGreed | null;
  coins: TopCoin[];
  receipts: Receipt[];
}) {
  const L = (en: string, id: string) => (lang === "id" ? id : en);
  const chg = (v: number | null) => <b className={v != null && v >= 0 ? "up" : "down"}>{fmtPct(v, lang, 2)}</b>;
  const has = usd || idr || fg || coins.length;
  return (
    <section className="section" id="overview">
      <div className="section-head">
        <h2>{L("Market overview", "Ringkasan pasar")}</h2>
        <span className="muted small">{L("Live from the CoinMarketCap API, USD + IDR", "Langsung dari API CoinMarketCap, USD + IDR")}</span>
      </div>
      {!has ? (
        <div className="empty">{L("CoinMarketCap returned no market overview data.", "CoinMarketCap tidak mengembalikan data ringkasan pasar.")}</div>
      ) : (
        <div className="overview">
          <div className="card">
            <div className="kpis overview-kpis">
              <div className="kpi">
                <span>{L("Total market cap", "Kapitalisasi pasar total")}</span>
                <b>{fmtMoney(usd?.marketCap, "USD", lang, { compact: true })}</b>
                <i>{fmtMoney(idr?.marketCap, "IDR", lang, { compact: true })}</i>
                <i>{chg(usd?.marketCapChange24h ?? null)} 24h</i>
              </div>
              <div className="kpi">
                <span>{L("Volume (24h)", "Volume (24 jam)")}</span>
                <b>{fmtMoney(usd?.volume24h, "USD", lang, { compact: true })}</b>
                <i>{fmtMoney(idr?.volume24h, "IDR", lang, { compact: true })}</i>
                <i>{chg(usd?.volumeChange24h ?? null)} 24h</i>
              </div>
              <div className="kpi">
                <span>{L("BTC dominance", "Dominasi BTC")}</span>
                <b>{usd?.btcDominance != null ? `${fmtNum(usd.btcDominance, lang, 2)}%` : "—"}</b>
                <i>{chg(usd?.btcDominanceChange24h ?? null)} 24h</i>
              </div>
              <div className="kpi">
                <span>{L("ETH dominance", "Dominasi ETH")}</span>
                <b>{usd?.ethDominance != null ? `${fmtNum(usd.ethDominance, lang, 2)}%` : "—"}</b>
                <i>{chg(usd?.ethDominanceChange24h ?? null)} 24h</i>
              </div>
            </div>
            {usd?.activeCryptos != null && <p className="small muted" style={{ margin: "10px 0 0" }}>{L(`${fmtNum(usd.activeCryptos, lang, 0)} active cryptocurrencies`, `${fmtNum(usd.activeCryptos, lang, 0)} kripto aktif`)}{usd.lastUpdated ? ` · ${fmtDate(usd.lastUpdated, lang, true)}` : ""}</p>}
          </div>
          <div className="card fg-card">
            <span className="muted small">{L("Fear & Greed", "Fear & Greed")}</span>
            {fg ? (
              <>
                <div className={`fg-value fg-${fg.classification.toLowerCase().replace(/\s+/g, "-")}`}>{fmtNum(fg.value, lang, 0)}</div>
                <div className="fg-label">{fearGreedLabel(fg.classification, lang)}</div>
                <div className="fg-bar" aria-hidden>
                  <div className="fg-fill" style={{ width: `${Math.min(100, Math.max(0, fg.value))}%` }} />
                  <span className="fg-thumb" style={{ left: `${Math.min(100, Math.max(0, fg.value))}%` }} />
                </div>
                <p className="small muted">{L("CMC classification, shown as returned", "Klasifikasi CMC, ditampilkan apa adanya")}{fg.updated ? ` · ${fmtDate(fg.updated, lang, true)}` : ""}</p>
              </>
            ) : <div className="empty">{L("CoinMarketCap returned no Fear & Greed reading.", "CoinMarketCap tidak mengembalikan angka Fear & Greed.")}</div>}
          </div>
          <div className="card overview-table-wrap">
            <h3 style={{ marginBottom: 8 }}>{L("Top coins", "Koin teratas")}</h3>
            {coins.length ? (
              <table className="table-ev overview-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>{L("Coin", "Koin")}</th>
                    <th>USD</th>
                    <th>IDR</th>
                    <th>24h</th>
                  </tr>
                </thead>
                <tbody>
                  {coins.map((c) => (
                    <tr key={c.id}>
                      <td className="muted">{c.rank ?? "—"}</td>
                      <td>
                        <Link href={`/coin/${c.slug || c.id}`} className="overview-coin">
                          <img src={`https://s2.coinmarketcap.com/static/img/coins/64x64/${c.id}.png`} alt="" width={20} height={20} />
                          <b>{c.name}</b> <span className="muted">{c.symbol}</span>
                        </Link>
                      </td>
                      <td>{fmtMoney(c.priceUsd, "USD", lang)}</td>
                      <td>{fmtMoney(c.priceIdr, "IDR", lang)}</td>
                      <td className={c.change24h != null && c.change24h >= 0 ? "up" : "down"}>{fmtPct(c.change24h, lang, 2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <div className="empty">{L("CoinMarketCap returned no listings.", "CoinMarketCap tidak mengembalikan daftar koin.")}</div>}
          </div>
        </div>
      )}
      <Evidence
        lang={lang}
        receipts={receipts}
        note={L("Five requests: Fear & Greed, global metrics in USD, global metrics in IDR, and top listings in USD and in IDR (Startup allows one convert per request). Each costs 1 credit and is cached for 10 minutes. We do not invent a number when a call fails.", "Lima request: Fear & Greed, metrik global USD, metrik global IDR, dan listing teratas USD serta IDR (Startup hanya satu convert per request). Tiap request 1 kredit, di-cache 10 menit. Kami tidak mengarang angka jika request gagal.")}
      />
    </section>
  );
}
