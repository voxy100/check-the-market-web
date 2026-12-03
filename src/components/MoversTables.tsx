import Link from "next/link";
import type { Mover } from "@/lib/movers";
import { fmtMoney, fmtPct, type Lang } from "@/lib/format";

/** Prices under $1 keep 3 significant digits so a tiny coin does not push the table wide. */
function price(v: number | null, cur: "USD" | "IDR", lang: Lang) {
  if (v != null && cur === "USD" && Math.abs(v) < 1) return "$" + new Intl.NumberFormat(lang === "id" ? "id-ID" : "en-US", { maximumSignificantDigits: 3, maximumFractionDigits: 10 }).format(v);
  return fmtMoney(v, cur, lang);
}

function Chip({ v, lang }: { v: number | null; lang: Lang }) {
  if (v == null) return <span className="muted">—</span>;
  return <span className={`mv-chip ${v >= 0 ? "up" : "down"}`}>{v >= 0 ? "▲" : "▼"} {fmtPct(Math.abs(v), lang, 2).replace(/^\+/, "")}</span>;
}

function Table({ title, tone, rows, lang }: { title: string; tone: "up" | "down"; rows: Mover[]; lang: Lang }) {
  const L = (en: string, id: string) => (lang === "id" ? id : en);
  const idr = lang === "id";
  return (
    <div className="card mv-card">
      <h3 className={`mv-title ${tone}`}>{tone === "up" ? "▲" : "▼"} {title}</h3>
      {rows.length === 0 ? <div className="empty">{L("No coin moved this way in the last 24 hours after filtering.", "Tidak ada koin yang bergerak ke arah ini dalam 24 jam terakhir setelah difilter.")}</div> : (
        <div className="mv-scroll">
          <table className="table-ev mv-table">
            <thead>
              <tr>
                <th>#</th>
                <th>{L("Coin", "Koin")}</th>
                <th className="r">{L("Price", "Harga")}</th>
                <th className="r">24h</th>
                <th className="r">7d</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((m, i) => (
                <tr key={m.id}>
                  <td className="muted">{i + 1}</td>
                  <td>
                    <Link href={`/coin/${m.slug || m.id}`} className="overview-coin">
                      <img src={`https://s2.coinmarketcap.com/static/img/coins/64x64/${m.id}.png`} alt="" width={22} height={22} loading="lazy" />
                      <span className="mv-name"><b>{m.name}</b><span className="muted small">{m.symbol}</span></span>
                    </Link>
                  </td>
                  <td className="r">
                    {price(m.priceUsd, "USD", lang)}
                    {idr && m.priceIdr != null && <div className="muted small">{fmtMoney(m.priceIdr, "IDR", lang)}</div>}
                  </td>
                  <td className="r"><Chip v={m.change24h} lang={lang} /></td>
                  <td className="r"><Chip v={m.change7d} lang={lang} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function MoversTables({ gainers, losers, lang }: { gainers: Mover[]; losers: Mover[]; lang: Lang }) {
  const L = (en: string, id: string) => (lang === "id" ? id : en);
  return (
    <div className="mv-grid" data-testid="movers">
      <Table title={L("Top gainers", "Kenaikan teratas")} tone="up" rows={gainers} lang={lang} />
      <Table title={L("Top losers", "Penurunan teratas")} tone="down" rows={losers} lang={lang} />
    </div>
  );
}
