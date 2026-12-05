import type { Receipt } from "@/lib/cmc";
import type { Lang } from "@/lib/format";
import { fmtDate } from "@/lib/format";
import Link from "next/link";
import { MoversTables } from "@/components/MoversTables";
import { buildMoversView, MIN_MARKET_CAP_USD, MIN_VOLUME_USD, type Mover } from "@/lib/movers";

/** Market Movers Today: top 7 gainers and losers, ranked by 24h change from the top-200 listings page. */
export function MarketMovers({ lang, movers, receipts }: { lang: Lang; movers: Mover[]; receipts: Receipt[] }) {
  const L = (en: string, id: string) => (lang === "id" ? id : en);
  const view = buildMoversView(movers, 7);
  const has = movers.length > 0;
  const mv = (n: number) => (n >= 1e6 ? `$${n / 1e6}M` : `$${n}`);
  return (
    <section className="glass pcard mv-panel" id="movers">
      <div className="pcard-head">
        <h3>{L("Market Movers Today", "Pergerakan Pasar Hari Ini")}</h3>
        <span className="ptag">{L("derived · top 200", "turunan · 200 teratas")}</span>
      </div>
      <Link href="/heatmap" className="hm-cta">
        <span className="hm-cta-mini" aria-hidden="true"><i /><i /><i /><i /><i /><i /></span>
        <span className="hm-cta-t"><b>{L("Today's Crypto Heatmap", "Heatmap Kripto Hari Ini")}</b><span>{L("Top 100 coins on one map, sized by market cap", "100 koin teratas dalam satu peta, ukuran = kap. pasar")}</span></span>
        <span aria-hidden="true">→</span>
      </Link>
      <p className="muted tiny mv-sub">{L("Derived from CMC listings/latest (top 200), ranked by 24h change", "Turunan dari CMC listings/latest (200 teratas), diurutkan menurut perubahan 24 jam")}</p>
      {has ? <MoversTables gainers={view.gainers} losers={view.losers} lang={lang} /> : (
        <div className="empty">{L("CoinMarketCap returned no listings just now, so there are no movers to rank. We do not guess; try again in a few minutes.", "CoinMarketCap tidak mengembalikan daftar koin barusan, jadi belum ada pergerakan untuk diurutkan. Kami tidak menebak; coba lagi beberapa menit lagi.")}</div>
      )}
      <p className="tiny muted mv-note">
        {L(
          `Top 200 coins by market cap, ranked by 24h change (7 gainers and 7 losers). The 7d change is shown beside it, from the same response. Stablecoins and coins under ${mv(MIN_VOLUME_USD)} daily volume or ${mv(MIN_MARKET_CAP_USD)} market cap are left out as noise. CMC's own gainers/losers endpoint needs a higher plan, so we rank the listings ourselves.`,
          `200 koin teratas berdasarkan kapitalisasi pasar, diurutkan menurut perubahan 24 jam (7 kenaikan dan 7 penurunan). Perubahan 7 hari ditampilkan di sampingnya, dari respons yang sama. Stablecoin serta koin dengan volume harian di bawah ${mv(MIN_VOLUME_USD)} atau kapitalisasi di bawah ${mv(MIN_MARKET_CAP_USD)} dikeluarkan sebagai noise. Endpoint gainers/losers milik CMC butuh paket lebih tinggi, jadi kami mengurutkan sendiri dari listing.`,
        )}
        {receipts[0]?.cmcTimestamp ? ` ${L("Data", "Data")}: ${fmtDate(receipts[0].cmcTimestamp, lang, true)}.` : ""} {L("Not financial advice.", "Bukan nasihat keuangan.")}
      </p>
    </section>
  );
}
