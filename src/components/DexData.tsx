import type { Receipt } from "@/lib/cmc";
import type { Lang } from "@/lib/format";
import { fmtMoney, fmtNum, fmtPct } from "@/lib/format";
import { Evidence } from "@/components/Evidence";
import type { DexPair, DexTokenSummary } from "@/lib/dexdata";

export function DexData({
  lang, native, token, pairs, receipts,
}: {
  lang: Lang;
  native: boolean;
  token: DexTokenSummary | null;
  pairs: DexPair[];
  receipts: Receipt[];
}) {
  const L = (en: string, id: string) => (lang === "id" ? id : en);
  return (
    <section id="dex" className="section card">
      <div className="section-head">
        <h2>{L("DEX data", "Data DEX")}</h2>
        <span className="muted small">{L("Source: CoinMarketCap DEX API", "Sumber: API DEX CoinMarketCap")}</span>
      </div>
      {native && <div className="empty">{L("Native coin, no contract to query on DEX.", "Koin native, tidak ada kontrak untuk ditanya di DEX.")}</div>}
      {!native && !token && pairs.length === 0 && (
        <div className="empty">{L("CoinMarketCap returned no DEX token or pool data for this contract.", "CoinMarketCap tidak mengembalikan data token atau pool DEX untuk kontrak ini.")}</div>
      )}
      {!native && token && (
        <div className="kpis">
          <div className="kpi"><span>{L("DEX price", "Harga DEX")}</span><b>{fmtMoney(token.priceUsd, "USD", lang)}</b><i>{token.chain || "—"}</i></div>
          <div className="kpi"><span>24h</span><b className={token.change24h != null && token.change24h >= 0 ? "up" : "down"}>{fmtPct(token.change24h, lang, 2)}</b></div>
          <div className="kpi"><span>{L("DEX volume (24h)", "Volume DEX (24 jam)")}</span><b>{fmtMoney(token.volume24h, "USD", lang, { compact: true })}</b></div>
          <div className="kpi"><span>{L("Liquidity", "Likuiditas")}</span><b>{fmtMoney(token.liquidityUsd, "USD", lang, { compact: true })}</b><i>{token.poolCount != null ? L(`${fmtNum(token.poolCount, lang, 0)} pools`, `${fmtNum(token.poolCount, lang, 0)} pool`) : ""}</i></div>
        </div>
      )}
      {!native && pairs.length > 0 && (
        <>
          <h3 style={{ marginTop: 16 }}>{L("Pairs", "Pasangan")}</h3>
          <table className="table-ev dex-table">
            <thead>
              <tr>
                <th>{L("Pair", "Pasangan")}</th>
                <th>{L("DEX", "DEX")}</th>
                <th>{L("Chain", "Rantai")}</th>
                <th>{L("Liquidity", "Likuiditas")}</th>
                <th>{L("Volume 24h", "Volume 24j")}</th>
                <th>{L("Pool", "Pool")}</th>
              </tr>
            </thead>
            <tbody>
              {pairs.slice(0, 10).map((p) => (
                <tr key={p.pool}>
                  <td><b>{p.base}/{p.quote}</b></td>
                  <td>{p.dex || "—"}</td>
                  <td>{p.chain || "—"}</td>
                  <td>{fmtMoney(p.liquidityUsd, "USD", lang, { compact: true })}</td>
                  <td>{fmtMoney(p.volume24h, "USD", lang, { compact: true })}</td>
                  <td><code title={p.pool}>{p.pool.slice(0, 10)}…{p.pool.slice(-4)}</code></td>
                </tr>
              ))}
            </tbody>
          </table>
          {pairs.length > 10 && <p className="small muted">{L(`Showing 10 of ${pairs.length} pools returned.`, `Menampilkan 10 dari ${pairs.length} pool yang dikembalikan.`)}</p>}
        </>
      )}
      <Evidence
        lang={lang}
        receipts={receipts}
        note={L("GET /v1/dex/token?platform=&address= and GET /v1/dex/token/pools?platform=&address= (1 credit each on Startup). Price, liquidity and volume are labelled as CoinMarketCap DEX API. We do not invent pairs when the response is empty.", "GET /v1/dex/token?platform=&address= dan GET /v1/dex/token/pools?platform=&address= (1 kredit masing-masing di Startup). Harga, likuiditas, dan volume dilabeli sebagai API DEX CoinMarketCap. Kami tidak mengarang pasangan jika respons kosong.")}
      />
    </section>
  );
}
