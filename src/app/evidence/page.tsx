import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import Link from "next/link";
import { getLang } from "@/lib/lang";
import { recentReceipts } from "@/lib/cmc";
import { getKeyInfo } from "@/lib/coin";
import type { Metadata } from "next";
import { pageMetadata } from "@/lib/meta";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  return pageMetadata(lang === "id"
    ? { title: "Bukti: request CoinMarketCap API dan matriks endpoint — Check The Market", description: "Setiap request CoinMarketCap yang dibuat server ini (key disamarkan) beserta matriks endpoint yang diizinkan atau ditolak oleh key hackathon.", path: "/evidence" }
    : { title: "Evidence: CoinMarketCap API requests and endpoint matrix — Check The Market", description: "Every CoinMarketCap request this server made (key redacted) plus the endpoint matrix of what the hackathon key allows and refuses.", path: "/evidence" });
}

export default async function EvidencePage() {
  const lang = await getLang();
  const L = (en: string, id: string) => (lang === "id" ? id : en);
  const key = await getKeyInfo();
  const live = recentReceipts();
  const f = path.join(process.cwd(), "docs/evidence/endpoint-matrix.json");
  const matrix = existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null;
  return (
    <div className="section">
      <h1 style={{ marginTop: 24 }}>{L("Evidence", "Bukti")}</h1>
      <p className="muted" style={{ maxWidth: 760 }}>{L("Two lists. First, every CoinMarketCap request this server made since it started (key redacted, newest first). Second, the committed probe of every endpoint we tried on the hackathon key, including the ones the plan refuses.", "Dua daftar. Pertama, setiap request CoinMarketCap yang dibuat server ini sejak berjalan (key disensor, terbaru dulu). Kedua, hasil probe yang di-commit untuk setiap endpoint yang kami coba dengan key hackathon, termasuk yang ditolak paket.")}</p>

      <div className="card section">
        <h2>{L("API key: plan and credits", "Key API: paket dan kredit")}</h2>
        {key.ok ? (
          <p>{L("Monthly limit", "Batas bulanan")} <b>{key.data.plan.credit_limit_monthly}</b> · {L("used this month", "terpakai bulan ini")} <b>{key.data.usage.current_month.credits_used}</b> · {L("left", "sisa")} <b>{key.data.usage.current_month.credits_left}</b> · {L("rate limit", "batas laju")} <b>{key.data.plan.rate_limit_minute}/min</b> · {L("resets", "reset")} {key.data.plan.credit_limit_monthly_reset_timestamp}</p>
        ) : <p className="muted">{L("Key info unavailable", "Info key tidak tersedia")} (HTTP {key.receipt.httpStatus}).</p>}
        <pre className="curl">{key.receipt.curl}</pre>
      </div>

      <div className="card section">
        <h2>{L("Live requests from this server", "Request live dari server ini")} ({live.length})</h2>
        {live.length === 0 ? <div className="empty">{L("No requests yet. Open a coin page, then come back.", "Belum ada request. Buka halaman koin lalu kembali.")}</div> : (
          <div style={{ overflowX: "auto" }}>
            <table className="table-ev">
              <thead><tr><th>{L("When (UTC)", "Waktu (UTC)")}</th><th>{L("What", "Apa")}</th><th>{L("Request", "Request")}</th><th>HTTP</th><th>{L("credits", "kredit")}</th><th>sha256</th></tr></thead>
              <tbody>{live.slice(0, 80).map((r) => (
                <tr key={r.id}><td className="small">{r.fetchedAt.replace("T", " ").slice(0, 19)}{r.cached ? " ·c" : ""}{r.fixture ? " ·f" : ""}</td><td className="small">{r.label}</td><td><code>GET {r.endpoint}{Object.keys(r.params).length ? `?${new URLSearchParams(r.params).toString()}` : ""}</code></td><td className={r.httpStatus === 200 ? "up" : "down"}>{r.httpStatus}{r.errorCode && r.errorCode !== 0 && r.errorCode !== "0" ? ` / ${r.errorCode}` : ""}</td><td>{r.creditCount ?? "—"}</td><td className="mono small">{r.sha256.slice(0, 12)}</td></tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </div>

      {matrix && (
        <div className="card section" id="matrix">
          <h2>{L("Endpoint matrix: what the hackathon key allows", "Matriks endpoint: apa yang diizinkan key hackathon")}</h2>
          <p className="muted small">{L("Captured", "Diambil")} {matrix.captured_at} · <code>npm run evidence</code> · {L("full JSON in", "JSON lengkap di")} <code>docs/evidence/endpoint-matrix.json</code></p>
          <div style={{ overflowX: "auto" }}>
            <table className="table-ev">
              <thead><tr><th>{L("Purpose", "Tujuan")}</th><th>Request</th><th>HTTP</th><th>error</th><th>{L("credits", "kredit")}</th><th>{L("Message", "Pesan")}</th></tr></thead>
              <tbody>{matrix.rows.map((m: any, i: number) => (
                <tr key={i}><td className="small">{m.purpose}</td><td><code>GET {m.endpoint}</code></td><td className={m.http_status === 200 ? "up" : "down"}>{m.http_status}</td><td>{String(m.error_code)}</td><td>{m.credit_count ?? "—"}</td><td className="small muted">{m.error_message ? String(m.error_message).slice(0, 120) : ""}</td></tr>
              ))}</tbody>
            </table>
          </div>
        </div>
      )}
      <p className="small"><Link href="/judge">← {L("Back to the judge walkthrough", "Kembali ke panduan juri")}</Link></p>
    </div>
  );
}
