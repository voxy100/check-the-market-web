"use client";
import { useEffect, useState } from "react";

interface Resp { ok: boolean; error?: string; amount?: number; from?: { symbol: string; name: string; id: number }; to?: { symbol: string; name: string; id: number }; result?: number; lastUpdated?: string; receipt?: any }

export function Converter({ lang, initial = "2 BTC to IDR", compact = false, bare = false, examples: ex }: { lang: "en" | "id"; initial?: string; compact?: boolean; bare?: boolean; examples?: string[] }) {
  const [q, setQ] = useState(initial);
  const [r, setR] = useState<Resp | null>(null);
  const [busy, setBusy] = useState(false);
  const loc = lang === "id" ? "id-ID" : "en-US";
  const fmt = (v: number, sym?: string) => {
    const abs = Math.abs(v);
    const frac = sym === "IDR" ? (abs >= 100 ? 0 : 6) : abs >= 1000 ? 2 : abs >= 1 ? 6 : 10;
    const s = new Intl.NumberFormat(loc, { maximumFractionDigits: frac }).format(v);
    return sym === "IDR" ? `Rp ${s}` : sym === "USD" ? `$${s}` : `${s} ${sym ?? ""}`;
  };
  const run = async (query = q) => {
    setBusy(true);
    try { const res = await fetch(`/api/convert?q=${encodeURIComponent(query)}`); setR(await res.json()); }
    catch { setR({ ok: false, error: "network" }); }
    setBusy(false);
  };
  useEffect(() => { run(initial); /* show a real result on first paint */ // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const examples = ex ?? (lang === "id" ? ["2 BTC ke IDR", "1jt IDR ke ETH", "10 SOL ke BTC", "500 USD ke IDR"] : ["2 BTC to IDR", "1jt IDR to ETH", "10 SOL to BTC", "500 USD to IDR"]);
  return (
    <div className={`converter card ${compact ? "compact" : ""} ${bare ? "bare" : ""}`} data-testid="converter">
      <form onSubmit={(e) => { e.preventDefault(); run(); }} className="conv-form">
        <input value={q} onChange={(e) => setQ(e.target.value)} aria-label="conversion" placeholder={lang === "id" ? "mis. 2 BTC ke IDR" : "e.g. 2 BTC to IDR"} data-testid="convert-input" />
        <button className="btn primary" disabled={busy}>{busy ? "…" : lang === "id" ? "Konversi" : "Convert"}</button>
      </form>
      <div className="chips">
        {examples.map((ex) => <button key={ex} className="chip" onClick={() => { setQ(ex); run(ex); }}>{ex}</button>)}
      </div>
      {r && r.ok && r.result != null && (
        <div className="conv-result" data-testid="convert-result">
          <div className="conv-line"><span className="muted">{fmt(r.amount!, r.from!.symbol)} =</span></div>
          <div className="conv-big">{fmt(r.result, r.to!.symbol)}</div>
          <div className="muted small">1 {r.from!.symbol} = {fmt(r.result / r.amount!, r.to!.symbol)} · 1 {r.to!.symbol} = {fmt(r.amount! / r.result, r.from!.symbol)}</div>
          <div className="muted small">CoinMarketCap, {lang === "id" ? "diperbarui" : "updated"} {r.lastUpdated ? new Date(r.lastUpdated).toISOString().replace("T", " ").slice(0, 16) + " UTC" : "—"}</div>
          {r.receipt && (
            <details className="evidence inline">
              <summary><span className="ev-dot" /> {lang === "id" ? "Lihat buktinya" : "See the evidence"}</summary>
              <pre className="curl">{r.receipt.curl}</pre>
              <div className="muted small">HTTP {r.receipt.httpStatus} · credit_count {r.receipt.creditCount ?? "—"} · sha256 {String(r.receipt.sha256).slice(0, 16)}… {r.receipt.cached ? (lang === "id" ? "· dari cache" : "· cached") : ""}{r.receipt.fixture ? " · fixture" : ""}</div>
            </details>
          )}
        </div>
      )}
      {r && !r.ok && <div className="conv-error" role="alert">{r.error}</div>}
    </div>
  );
}
