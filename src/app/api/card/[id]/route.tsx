import { ImageResponse } from "next/og";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { loadMap } from "@/lib/data";
import { resolveCoin } from "@/lib/search";
import { getHistory, getInfo, getLatest } from "@/lib/coin";
import { computeMonthlyReturns, downsample } from "@/lib/returns";
import { bestAndWorstMonths, coinPageUrl } from "@/lib/share";
import { fmtMoney, fmtPct, type Lang } from "@/lib/format";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function asDataUri(src: string | Buffer | null | undefined, mime = "image/png"): Promise<string | null> {
  try {
    if (!src) return null;
    if (Buffer.isBuffer(src)) return `data:${mime};base64,${src.toString("base64")}`;
    if (typeof src === "string" && src.startsWith("http")) {
      const res = await fetch(src, { cache: "no-store" });
      if (!res.ok) return null;
      const buf = Buffer.from(await res.arrayBuffer());
      const ct = res.headers.get("content-type") || mime;
      return `data:${ct};base64,${buf.toString("base64")}`;
    }
  } catch { /* leave the slot empty */ }
  return null;
}

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: seg } = await params;
  const url = new URL(req.url);
  const lang: Lang = url.searchParams.get("lang") === "id" ? "id" : "en";
  const download = url.searchParams.get("download") === "1";
  const row = resolveCoin(loadMap().rows, seg);
  if (!row) {
    return new ImageResponse(
      <div style={{ width: 1200, height: 675, display: "flex", alignItems: "center", justifyContent: "center", background: "#0b0e14", color: "#e9edf5", fontSize: 40 }}>Coin not found</div>,
      { width: 1200, height: 675 },
    );
  }
  const [id, name, symbol, slug] = row;
  const [usd, idr, info, hist] = await Promise.all([getLatest(id, "USD"), getLatest(id, "IDR"), getInfo(id), getHistory(id)]);
  const q = usd.listing?.quote, qi = idr.listing?.quote;
  const table = computeMonthlyReturns(hist.points);
  const { best, worst } = bestAndWorstMonths(table, lang);
  const logoPath = path.join(process.cwd(), "public/logo.png");
  const ctmLogo = existsSync(logoPath) ? await asDataUri(readFileSync(logoPath)) : null;
  const coinLogo = await asDataUri(info.info?.logo ?? `https://s2.coinmarketcap.com/static/img/coins/128x128/${id}.png`);
  const spark = downsample(hist.points.slice(-180), 48).map((p) => p[1]).filter((n) => n > 0);
  const up = (spark.length >= 2 ? spark[spark.length - 1] >= spark[0] : (q?.percent_change_7d ?? 0) >= 0);
  const chart = sparkline(spark, up ? "#16c784" : "#ea3943");
  const L = (en: string, idn: string) => (lang === "id" ? idn : en);
  const ch24 = q?.percent_change_24h ?? null;
  const ch7 = q?.percent_change_7d ?? null;

  const jsx = (
    <div style={{ width: 1200, height: 675, display: "flex", flexDirection: "column", background: "#0b0e14", color: "#e9edf5", padding: "36px 48px 28px", fontFamily: "Inter, ui-sans-serif, sans-serif" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {ctmLogo ? <img src={ctmLogo} width={48} height={48} alt="" /> : null}
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 24, fontWeight: 800, letterSpacing: -0.5 }}>Check The Market</div>
            <div style={{ fontSize: 16, color: "#8f9bb3" }}>CTM</div>
          </div>
        </div>
        <div style={{ fontSize: 20, color: "#8f9bb3" }}>checkthemarket.xyz</div>
      </div>

      <div style={{ display: "flex", gap: 36, marginTop: 28, flex: 1 }}>
        <div style={{ display: "flex", flexDirection: "column", width: 620 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            {coinLogo ? <img src={coinLogo} width={88} height={88} alt="" style={{ borderRadius: 44 }} /> : null}
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ fontSize: 40, fontWeight: 800, letterSpacing: -1 }}>{name}</div>
              <div style={{ fontSize: 22, color: "#8f9bb3", fontWeight: 700 }}>{symbol}</div>
            </div>
          </div>
          <div style={{ fontSize: 64, fontWeight: 800, letterSpacing: -2, marginTop: 16 }}>{fmtMoney(q?.price, "USD", lang)}</div>
          <div style={{ fontSize: 28, color: "#8f9bb3", fontWeight: 700 }}>{fmtMoney(qi?.price, "IDR", lang)}</div>
          <div style={{ display: "flex", gap: 24, marginTop: 16, fontSize: 22, fontWeight: 700 }}>
            <div style={{ display: "flex", color: ch24 != null && ch24 >= 0 ? "#16c784" : "#ea3943" }}>24h {fmtPct(ch24, lang, 2)}</div>
            <div style={{ display: "flex", color: ch7 != null && ch7 >= 0 ? "#16c784" : "#ea3943" }}>7d {fmtPct(ch7, lang, 2)}</div>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "space-between" }}>
          <div style={{ display: "flex", flexDirection: "column", background: "#121722", borderRadius: 20, padding: 20, height: 220 }}>
            <div style={{ fontSize: 14, color: "#8f9bb3", fontWeight: 700, marginBottom: 8 }}>{L("Price (180 days)", "Harga (180 hari)")}</div>
            {chart}
          </div>
          <div style={{ display: "flex", gap: 12, marginTop: 16 }}>
            <div style={{ display: "flex", flexDirection: "column", flex: 1, background: "#121722", borderRadius: 16, padding: "14px 16px" }}>
              <div style={{ fontSize: 13, color: "#8f9bb3", fontWeight: 700 }}>{L("Best month", "Bulan terbaik")}</div>
              <div style={{ fontSize: 20, fontWeight: 800, color: "#16c784" }}>{best ? fmtPct(best.pct, lang, 1) : "—"}</div>
              <div style={{ fontSize: 14, color: "#8f9bb3" }}>{best?.label ?? L("Not enough complete months", "Bulan lengkap belum cukup")}</div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", flex: 1, background: "#121722", borderRadius: 16, padding: "14px 16px" }}>
              <div style={{ fontSize: 13, color: "#8f9bb3", fontWeight: 700 }}>{L("Worst month", "Bulan terburuk")}</div>
              <div style={{ fontSize: 20, fontWeight: 800, color: "#ea3943" }}>{worst ? fmtPct(worst.pct, lang, 1) : "—"}</div>
              <div style={{ fontSize: 14, color: "#8f9bb3" }}>{worst?.label ?? "—"}</div>
            </div>
          </div>
        </div>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 18, color: "#8f9bb3", fontSize: 16 }}>
        <div>{coinPageUrl(slug)}</div>
        <div>NFA · DYOR</div>
      </div>
    </div>
  );

  const res = new ImageResponse(jsx, { width: 1200, height: 675 });
  if (download) {
    res.headers.set("Content-Disposition", `attachment; filename="check-the-market-${symbol.toLowerCase()}.png"`);
    res.headers.set("Content-Type", "image/png");
  }
  return res;
}

function sparkline(values: number[], color: string) {
  const w = 480, h = 140, p = 4;
  if (values.length < 2) {
    return <div style={{ display: "flex", color: "#8f9bb3" }}>—</div>;
  }
  const min = Math.min(...values), max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => {
    const x = p + (i / (values.length - 1)) * (w - 2 * p);
    const y = p + (1 - (v - min) / span) * (h - 2 * p);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
      <polyline points={pts} fill="none" stroke={color} strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
