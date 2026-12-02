import Link from "next/link";
import type { Receipt } from "@/lib/cmc";
import type { Lang } from "@/lib/format";
import { Evidence } from "@/components/Evidence";
import type { SafetyReport } from "@/lib/safety";

export function TokenSafety({ lang, report, receipts }: { lang: Lang; report: SafetyReport; receipts: Receipt[] }) {
  const L = (en: string, id: string) => (lang === "id" ? id : en);
  const tone = (v: string | null) => {
    if (!v) return "";
    const s = v.toLowerCase();
    if (s.includes("high") || s.includes("critical") || s === "unsafe") return "bad";
    if (s.includes("medium") || s.includes("caution") || s.includes("low")) return "warn";
    if (s === "safe" || s.includes("low risk")) return "ok";
    return "";
  };
  return (
    <section id="safety" className="section card">
      <div className="section-head">
        <h2>{L("Token safety check", "Cek keamanan token")}</h2>
        <span className="muted small">{L("CoinMarketCap DEX security", "Keamanan DEX CoinMarketCap")}</span>
      </div>

      {report.status === "native" && (
        <div className="empty">{L("Native coin, no contract to scan.", "Koin native, tidak ada kontrak untuk dipindai.")}</div>
      )}
      {report.status === "no-contract" && (
        <div className="empty">{L("CoinMarketCap lists no contract address for this asset, so there is nothing to scan.", "CoinMarketCap tidak mencantumkan alamat kontrak untuk aset ini, jadi tidak ada yang dipindai.")}</div>
      )}
      {report.status === "no-data" && (
        <div className="empty">{L("CoinMarketCap returned no security scan for this contract. No verdict is shown.", "CoinMarketCap tidak mengembalikan hasil pemindaian keamanan untuk kontrak ini. Tidak ada vonis yang ditampilkan.")}</div>
      )}

      {report.status === "ok" && (
        <>
          <div className="safety-head">
            <div className={`verdict pill ${tone(report.verdict)}`}>{L("Verdict", "Vonis")}: <b>{report.verdict}</b></div>
            {report.categoryLevel && <span className="pill">{L("Category", "Kategori")}: {report.categoryLevel}</span>}
            {report.source && <span className="pill">{L("Source", "Sumber")}: {report.source}</span>}
          </div>
          {report.contract && (
            <p className="small muted" style={{ marginTop: 8 }}>
              {report.contract.platformName}: <code>{report.contract.address}</code>
            </p>
          )}
          {(report.buyTax != null || report.sellTax != null) && (
            <p className="small">{L("Buy tax", "Pajak beli")}: {report.buyTax ?? "—"} · {L("Sell tax", "Pajak jual")}: {report.sellTax ?? "—"}</p>
          )}
          {report.flags.length > 0 && (
            <div className="safety-flags">
              {report.flags.map((f) => (
                <div key={f.key} className="flag">
                  <span>{f.label}</span>
                  <b>{f.value}</b>
                </div>
              ))}
            </div>
          )}
          {report.hits.length > 0 && (
            <>
              <h3 style={{ marginTop: 14 }}>{L("Flags the scan hit", "Tanda yang terpicu")}</h3>
              <ul className="safety-hits">
                {report.hits.map((h, i) => (
                  <li key={i}><b>{h.code || h.riskCode}</b>{h.description ? <span className="muted"> — {h.description}</span> : null}</li>
                ))}
              </ul>
            </>
          )}
          {report.warnings.length > 0 && (
            <div className="safety-warn">
              <h3>{L("Lookalike / scam warnings from the API", "Peringatan lookalike / scam dari API")}</h3>
              <ul>{report.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
            </div>
          )}
          {report.lookalikes.length > 0 && (
            <>
              <h3 style={{ marginTop: 14 }}>{L("Other tokens CMC DEX search returned for this symbol", "Token lain yang dikembalikan pencarian DEX CMC untuk simbol ini")}</h3>
              <table className="table-ev">
                <thead><tr><th>{L("Name", "Nama")}</th><th>{L("Chain", "Rantai")}</th><th>{L("Contract", "Kontrak")}</th></tr></thead>
                <tbody>
                  {report.lookalikes.map((x) => (
                    <tr key={x.address + x.platform}>
                      <td>{x.cmcId ? <Link href={`/coin/${x.cmcId}`}>{x.name || x.symbol}</Link> : (x.name || x.symbol)} {x.symbol && <span className="muted">{x.symbol}</span>}</td>
                      <td>{x.platform || "—"}</td>
                      <td><code>{x.address}</code></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </>
      )}

      <p className="nfa-inline small muted">{L("This is a CoinMarketCap DEX security scan, not a guarantee. Not financial advice. Do your own research.", "Ini pemindaian keamanan DEX CoinMarketCap, bukan jaminan. Bukan nasihat keuangan (NFA). Lakukan riset sendiri (DYOR).")}</p>
      <Evidence
        lang={lang}
        receipts={receipts}
        note={L("Contract address comes from /v2/cryptocurrency/info (platform.token_address, lowercase). The scan is GET /v1/dex/security/detail?platformName=&address=. Lookalikes come from GET /v1/dex/search. If the API returns nothing, we show no verdict.", "Alamat kontrak dari /v2/cryptocurrency/info (platform.token_address, huruf kecil). Pemindaian: GET /v1/dex/security/detail?platformName=&address=. Lookalike dari GET /v1/dex/search. Jika API tidak mengembalikan data, kami tidak menampilkan vonis.")}
      />
    </section>
  );
}
