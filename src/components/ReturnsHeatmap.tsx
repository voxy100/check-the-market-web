"use client";
import { useState } from "react";
import type { ReturnsTable, MonthCell } from "@/lib/returns";

const M = { en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], id: ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"] };

function alpha(r: number) { return Math.min(1, Math.abs(r) / 0.4) * 0.85 + 0.12; }
function bg(r: number | null): React.CSSProperties | undefined {
  if (r == null) return undefined;
  const a = alpha(r);
  return { background: r >= 0 ? `rgba(22, 199, 132, ${a.toFixed(2)})` : `rgba(234, 57, 67, ${a.toFixed(2)})`, color: a < 0.78 ? "var(--text)" : "#fff", textShadow: a < 0.78 ? "none" : undefined };
}
const pct = (r: number | null, lang: string) => r == null ? "" : `${r > 0 ? "+" : ""}${(r * 100).toLocaleString(lang === "id" ? "id-ID" : "en-US", { maximumFractionDigits: 1, minimumFractionDigits: 1 })}%`;
const usd = (v: number) => v >= 1 ? `$${v.toLocaleString("en-US", { maximumFractionDigits: 2 })}` : `$${v.toPrecision(4)}`;
const src = (s: string, lang: string) => s === "p" ? "Pro API /v3/cryptocurrency/quotes/historical" : lang === "id" ? "arsip situs CMC (data-api, bukan Pro API)" : "CMC website archive (data-api, not Pro API)";

export function ReturnsHeatmap({ table, lang, symbol }: { table: ReturnsTable; lang: "en" | "id"; symbol: string }) {
  const [sel, setSel] = useState<MonthCell | null>(table.cells.length ? table.cells[table.cells.length - 1] : null);
  const cell = (y: number, m: number) => table.cells.find((c) => c.year === y && c.month === m) ?? null;
  const years = [...table.years].reverse();
  const full = table.cells.filter((c) => !c.partial);
  const best = full.length ? full.reduce((a, b) => (b.ret > a.ret ? b : a)) : null;
  const worst = full.length ? full.reduce((a, b) => (b.ret < a.ret ? b : a)) : null;
  if (!table.cells.length) return <div className="empty">{lang === "id" ? "Belum ada bulan lengkap untuk dihitung." : "No complete month to compute yet."}</div>;
  return (
    <div className="heat">
      <div className="heat-summary">
        {best && <div><span className="muted small">{lang === "id" ? "Bulan terbaik" : "Best month"}</span><b className="up">{pct(best.ret, lang)}</b><span className="muted small">{M[lang][best.month - 1]} {best.year}</span></div>}
        {worst && <div><span className="muted small">{lang === "id" ? "Bulan terburuk" : "Worst month"}</span><b className="down">{pct(worst.ret, lang)}</b><span className="muted small">{M[lang][worst.month - 1]} {worst.year}</span></div>}
        <div><span className="muted small">{lang === "id" ? "Bulan dihitung" : "Months computed"}</span><b>{full.length}</b><span className="muted small">{table.years[0]}–{table.years[table.years.length - 1]}</span></div>
      </div>
      <div className="heat-scroll">
        <table className="heat-table">
          <thead><tr><th className="sticky">{lang === "id" ? "Tahun" : "Year"}</th>{M[lang].map((m) => <th key={m}>{m}</th>)}<th>{lang === "id" ? "Tahun" : "Year"}</th></tr></thead>
          <tbody>
            {years.map((y) => {
              const yr = table.byYear.find((b) => b.year === y);
              return (
                <tr key={y}>
                  <th className="sticky">{y}</th>
                  {Array.from({ length: 12 }, (_, i) => {
                    const c = cell(y, i + 1);
                    const isSel = sel && c && sel.year === c.year && sel.month === c.month;
                    return (
                      <td key={i} style={bg(c?.ret ?? null)} className={`${c ? "has" : "none"} ${c?.partial ? "partial" : ""} ${c && c.sources.includes("w") ? "src-w" : "src-p"} ${isSel ? "sel" : ""}`}
                        onClick={() => c && setSel(c)} title={c ? `${M[lang][i]} ${y}: ${pct(c.ret, lang)}` : ""}>
                        {c ? pct(c.ret, lang) : ""}
                      </td>
                    );
                  })}
                  <td className={`yr ${yr?.partial ? "partial" : ""}`} style={bg(yr?.ret ?? null)}>{yr?.ret != null ? pct(yr.ret, lang) : ""}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr><th className="sticky">{lang === "id" ? "Rata-rata" : "Average"}</th>{table.byMonth.map((b) => <td key={b.month} style={bg(b.avg)}>{pct(b.avg, lang)}</td>)}<td /></tr>
            <tr><th className="sticky">Median</th>{table.byMonth.map((b) => <td key={b.month} style={bg(b.median)}>{pct(b.median, lang)}</td>)}<td /></tr>
            <tr><th className="sticky">{lang === "id" ? "Naik" : "Up"}</th>{table.byMonth.map((b) => <td key={b.month} className="muted">{b.count ? `${b.positive}/${b.count}` : ""}</td>)}<td /></tr>
          </tfoot>
        </table>
      </div>
      {sel && (
        <div className="heat-detail" data-testid="heat-detail">
          <div><b>{M[lang][sel.month - 1]} {sel.year}: <span className={sel.ret >= 0 ? "up" : "down"}>{pct(sel.ret, lang)}</span></b>{sel.partial && <span className="pill warn">{lang === "id" ? "bulan berjalan" : "month to date"}</span>}</div>
          <code className="formula">{usd(sel.endClose)} / {usd(sel.startClose)} − 1 = {pct(sel.ret, lang)}</code>
          <ul className="small">
            <li>{lang === "id" ? "Penutupan akhir" : "End close"} {sel.endDate}: {usd(sel.endClose)} — {src(sel.sources[1], lang)}</li>
            <li>{lang === "id" ? "Penutupan bulan sebelumnya" : "Previous month-end close"} {sel.startDate}: {usd(sel.startClose)} — {src(sel.sources[0], lang)}</li>
          </ul>
        </div>
      )}
      <p className="muted small legend-line">
        <span className="sw sw-p" /> {lang === "id" ? "kedua penutupan dari Pro API" : "both closes from the Pro API"} · <span className="sw sw-w" /> {lang === "id" ? "minimal satu penutupan dari arsip situs CMC (garis putus)" : "at least one close from the CMC website archive (dashed)"} · {lang === "id" ? "Kolom Tahun = gabungan bulan yang ada. Dalam USD." : "Year column = compounded available months. In USD."} {symbol}
      </p>
    </div>
  );
}
