import type { Receipt } from "@/lib/cmc";
import type { Lang } from "@/lib/format";

/** A "show your work" drawer: the exact CoinMarketCap request (key redacted) behind a section. No JS needed. */
export function Evidence({ receipts, lang, note }: { receipts: (Receipt | null | undefined)[]; lang: Lang; note?: string }) {
  const list = receipts.filter(Boolean) as Receipt[];
  if (!list.length) return null;
  return (
    <details className="evidence">
      <summary>
        <span className="ev-dot" aria-hidden /> {lang === "id" ? "Lihat buktinya" : "See the evidence"}
        <span className="ev-count">{list.length} {lang === "id" ? "request CMC" : list.length === 1 ? "CMC request" : "CMC requests"}</span>
      </summary>
      {note && <p className="ev-note">{note}</p>}
      {list.map((r) => (
        <div className="receipt" key={r.id + r.url}>
          <div className="receipt-head">
            <code className="ep">GET {r.endpoint}</code>
            <span className={`pill ${r.httpStatus === 200 ? "ok" : "bad"}`}>HTTP {r.httpStatus || "—"}{r.errorCode !== 0 && r.errorCode !== "0" && r.errorCode != null ? ` · error ${r.errorCode}` : ""}</span>
            {r.source === "keyless" && <span className="pill ok">{lang === "id" ? "API publik tanpa key · 0 kredit" : "keyless public API · 0 credits"}</span>}
            {r.source === "web" && <span className="pill">{lang === "id" ? "data-api situs CMC (bukan Pro API) · 0 kredit" : "CMC website data-api (not Pro API) · 0 credits"}</span>}
            {r.cached && <span className="pill">{lang === "id" ? "dari cache" : "cached"}</span>}
            {r.fixture && <span className="pill warn">{lang === "id" ? "fixture (tanpa key)" : "fixture (no key)"}</span>}
          </div>
          <div className="receipt-label">{r.label}</div>
          <pre className="curl">{r.curl}</pre>
          <dl className="receipt-meta">
            <div><dt>credit_count</dt><dd>{r.creditCount ?? "—"}</dd></div>
            <div><dt>status.timestamp</dt><dd>{r.cmcTimestamp ?? "—"}</dd></div>
            <div><dt>fetched</dt><dd>{r.fetchedAt}</dd></div>
            <div><dt>sha256</dt><dd className="mono">{r.sha256.slice(0, 16)}…</dd></div>
          </dl>
          {r.errorMessage && <p className="ev-err">{String(r.errorMessage)}</p>}
          <details className="raw"><summary>{lang === "id" ? "Respons mentah (awal)" : "Raw response (first 1.2 KB)"}</summary><pre>{r.responsePreview}</pre></details>
        </div>
      ))}
    </details>
  );
}
