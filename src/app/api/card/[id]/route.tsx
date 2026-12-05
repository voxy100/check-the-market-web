import { ImageResponse } from "next/og";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { loadMap } from "@/lib/data";
import { resolveCoin } from "@/lib/search";
import { getHistory, getInfo, getLatest } from "@/lib/coin";
import { computeMonthlyReturns } from "@/lib/returns";
import { bestAndWorstMonths, coinPageUrl } from "@/lib/share";
import { pickShareBg } from "@/lib/share-bg";
import { loadShareBgDataUri } from "@/lib/share-bg-file";
import { buildShareChart, rasterizeShareChart, shareCardLayout, windowDays, SHARE_CARD } from "@/lib/share-chart";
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
  const bgId = pickShareBg(url.searchParams.get("bg"));
  const bgUri = loadShareBgDataUri(bgId);
  const row = resolveCoin(loadMap().rows, seg);
  const L = (en: string, idn: string) => (lang === "id" ? idn : en);
  if (!row) {
    return new ImageResponse(
      <div style={{ width: 1200, height: 675, display: "flex", alignItems: "center", justifyContent: "center", background: SHARE_CARD.bg, color: SHARE_CARD.text, fontSize: 40 }}>Coin not found</div>,
      { width: 1200, height: 675, headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" } },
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

  const windowPts = hist.points.filter((p) => typeof p[1] === "number" && p[1] > 0).slice(-180);
  const days = windowDays(windowPts[0]?.[0], windowPts[windowPts.length - 1]?.[0]);
  const chartModel = buildShareChart(windowPts.map((p) => p[1]), { lang, days });
  const chartPng = await rasterizeShareChart(chartModel);
  const chartUri = `data:image/png;base64,${chartPng.toString("base64")}`;
  const layout = shareCardLayout();
  const ch24 = q?.percent_change_24h ?? null;
  const ch7 = q?.percent_change_7d ?? null;
  const usdText = fmtMoney(q?.price, "USD", lang);
  const idrText = fmtMoney(qi?.price, "IDR", lang);
  // Long meme-coin USD strings (e.g. PEPE) and long IDR lines need a little less type after the left column shrank.
  const usdSize = usdText.length >= 16 ? 56 : usdText.length >= 13 ? 64 : 76;
  const idrSize = idrText.length >= 20 ? 26 : 32;

  const chip = (label: string, v: number | null) => {
    const up = v != null && v >= 0;
    const color = v == null ? SHARE_CARD.muted : up ? SHARE_CARD.up : SHARE_CARD.down;
    const bg = v == null ? "rgba(143,155,179,0.22)" : up ? "rgba(22,199,132,0.28)" : "rgba(234,57,67,0.28)";
    return (
      <div style={{ display: "flex", alignItems: "center", background: bg, color, borderRadius: 14, padding: "10px 16px", fontSize: 24, fontWeight: 800, letterSpacing: -0.3 }}>
        {label} {fmtPct(v, lang, 2)}
      </div>
    );
  };

  const jsx = (
    <div style={{ width: 1200, height: 675, display: "flex", position: "relative", background: SHARE_CARD.bg, color: SHARE_CARD.text, fontFamily: "Inter, ui-sans-serif, sans-serif" }}>
      {bgUri ? <img src={bgUri} width={1200} height={675} alt="" style={{ position: "absolute", top: 0, left: 0, width: 1200, height: 675, objectFit: "cover" }} /> : null}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: 1200,
          height: 675,
          display: "flex",
          background: "linear-gradient(180deg, rgba(7,10,16,0.62) 0%, rgba(7,10,16,0.76) 48%, rgba(7,10,16,0.88) 100%)",
        }}
      />
      <div style={{ position: "relative", width: 1200, height: 675, display: "flex", flexDirection: "column", padding: `${SHARE_CARD.padTop}px ${SHARE_CARD.padX}px ${SHARE_CARD.padBottom}px` }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: SHARE_CARD.headerH }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            {ctmLogo ? <img src={ctmLogo} width={48} height={48} alt="" /> : null}
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ fontSize: 24, fontWeight: 800, letterSpacing: -0.5 }}>Check The Market</div>
              <div style={{ fontSize: 15, color: SHARE_CARD.muted }}>CTM</div>
            </div>
          </div>
          <div style={{ fontSize: 20, color: SHARE_CARD.muted }}>checkthemarket.xyz</div>
        </div>

        <div style={{ display: "flex", gap: SHARE_CARD.colGap, marginTop: SHARE_CARD.headerGap, height: layout.mainH }}>
          <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", width: SHARE_CARD.leftW, height: layout.mainH }}>
            <div style={{ display: "flex", alignItems: "center", gap: 18, width: SHARE_CARD.leftW }}>
              {coinLogo ? <img src={coinLogo} width={96} height={96} alt="" style={{ borderRadius: 48, flexShrink: 0 }} /> : null}
              <div style={{ display: "flex", flexDirection: "column", width: SHARE_CARD.leftW - 96 - 18 }}>
                <div style={{ fontSize: name.length > 28 ? 28 : name.length > 18 ? 34 : 44, fontWeight: 800, letterSpacing: -1.2, lineHeight: 1.15 }}>{name}</div>
                <div style={{ fontSize: 24, color: SHARE_CARD.muted, fontWeight: 700, marginTop: 4 }}>{symbol}</div>
              </div>
            </div>
            <div style={{ fontSize: usdSize, fontWeight: 800, letterSpacing: -2.5, marginTop: 22, lineHeight: 1 }}>{usdText}</div>
            <div style={{ fontSize: idrSize, color: SHARE_CARD.muted, fontWeight: 700, marginTop: 8 }}>{idrText}</div>
            <div style={{ display: "flex", gap: 12, marginTop: 24 }}>
              {chip("24h", ch24)}
              {chip("7d", ch7)}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", width: layout.rightW, height: layout.mainH }}>
            <img
              src={chartUri}
              width={layout.chartW}
              height={layout.chartH}
              alt=""
              style={{ width: layout.chartW, height: layout.chartH, borderRadius: 20 }}
            />
            <div style={{ display: "flex", gap: 12, marginTop: SHARE_CARD.tilesGap, height: SHARE_CARD.tilesH }}>
              <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", flex: 1, background: SHARE_CARD.glass, borderRadius: 16, padding: "12px 18px" }}>
                <div style={{ fontSize: 13, color: SHARE_CARD.muted, fontWeight: 700 }}>{L("Best month", "Bulan terbaik")}</div>
                <div style={{ fontSize: 24, fontWeight: 800, color: SHARE_CARD.up, marginTop: 2 }}>{best ? fmtPct(best.pct, lang, 1) : "—"}</div>
                <div style={{ fontSize: 14, color: SHARE_CARD.muted }}>{best?.label ?? L("Not enough complete months", "Bulan lengkap belum cukup")}</div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", flex: 1, background: SHARE_CARD.glass, borderRadius: 16, padding: "12px 18px" }}>
                <div style={{ fontSize: 13, color: SHARE_CARD.muted, fontWeight: 700 }}>{L("Worst month", "Bulan terburuk")}</div>
                <div style={{ fontSize: 24, fontWeight: 800, color: SHARE_CARD.down, marginTop: 2 }}>{worst ? fmtPct(worst.pct, lang, 1) : "—"}</div>
                <div style={{ fontSize: 14, color: SHARE_CARD.muted }}>{worst?.label ?? "—"}</div>
              </div>
            </div>
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: SHARE_CARD.footerGap, height: SHARE_CARD.footerH, color: SHARE_CARD.muted, fontSize: 16 }}>
          <div>{coinPageUrl(slug)}</div>
          <div>NFA · DYOR</div>
        </div>
      </div>
    </div>
  );

  const res = new ImageResponse(jsx, { width: 1200, height: 675 });
  // CDN cache per full URL (coin, lang, bg, download): repeat shares and crawlers re-use the PNG instead of re-rendering.
  // A card without a live price is cached only briefly so it is replaced as soon as data is back.
  res.headers.set("Cache-Control", q?.price != null ? "public, max-age=300, s-maxage=900, stale-while-revalidate=3600" : "public, max-age=0, s-maxage=60");
  if (download) {
    res.headers.set("Content-Disposition", `attachment; filename="check-the-market-${symbol.toLowerCase()}.png"`);
    res.headers.set("Content-Type", "image/png");
  }
  return res;
}
