import Link from "next/link";
import type { Metadata } from "next";
import { getLang } from "@/lib/lang";
import { getMoversListings } from "@/lib/coin";
import { parseMovers } from "@/lib/movers";
import { HEAT_COUNTS, HEAT_WINDOWS, wibClock, type HeatCount, type HeatWindow } from "@/lib/heatmap";
import { HeatmapView } from "@/components/HeatmapView";
import { Evidence } from "@/components/Evidence";
import { pageMetadata } from "@/lib/meta";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  return pageMetadata(lang === "id"
    ? { title: "Heatmap Kripto Hari Ini — Check The Market", description: "Treemap 50, 100 atau 200 koin teratas: ukuran kotak = kapitalisasi pasar, warna = perubahan harga 1 jam, 24 jam atau 7 hari. Dari CoinMarketCap listings/latest, dengan bukti request.", path: "/heatmap" }
    : { title: "Today's Crypto Heatmap — Check The Market", description: "Treemap of the top 50, 100 or 200 coins: tile size is market cap, colour is the 1h, 24h or 7d price change. From CoinMarketCap listings/latest, with the request receipt.", path: "/heatmap" });
}

export default async function HeatmapPage({ searchParams }: { searchParams: Promise<{ w?: string; n?: string; nostable?: string }> }) {
  const lang = await getLang();
  const L = (en: string, id: string) => (lang === "id" ? id : en);
  const sp = await searchParams;
  const w = (HEAT_WINDOWS as string[]).includes(sp.w ?? "") ? (sp.w as HeatWindow) : "24h";
  const n = (HEAT_COUNTS as readonly number[]).includes(Number(sp.n)) ? (Number(sp.n) as HeatCount) : 100;
  // Same two cached calls as the home page (Market Movers): no extra credits.
  const [usd, idr] = await Promise.all([getMoversListings("USD"), getMoversListings("IDR")]);
  const movers = parseMovers(usd.data, idr.data);
  const stamp = wibClock(usd.receipt.cmcTimestamp ?? usd.receipt.fetchedAt);
  return (
    <div className="section hm-page">
      <div className="hm-head">
        <span className="eyebrow">CoinMarketCap API · USD + IDR</span>
        <h1>{L("Today's Crypto Heatmap", "Heatmap Kripto Hari Ini")}</h1>
        <p className="muted hm-sub">{L("See the whole market at a glance. Bigger tile = bigger coin, greener = up, redder = down. Click a tile to open the coin.", "Lihat seluruh pasar sekilas. Kotak lebih besar = koin lebih besar, lebih hijau = naik, lebih merah = turun. Klik kotak untuk membuka koin.")}</p>
        <p className="small muted hm-meta">
          <span className="live-stamp"><span className="live-dot" aria-hidden="true" /> {stamp ? `${L("Updated", "Diperbarui")} ${stamp} WIB` : L("Update time unavailable", "Waktu pembaruan tidak tersedia")}</span>
          {" · "}{L("Source", "Sumber")}: CoinMarketCap listings/latest (top 200) · <Link href="/#movers">{L("Market Movers", "Pergerakan Pasar")}</Link>
        </p>
      </div>
      {movers.length > 0 ? <HeatmapView movers={movers} lang={lang} initial={{ w, n, stable: sp.nostable === "1", nExplicit: (HEAT_COUNTS as readonly number[]).includes(Number(sp.n)) }} /> : (
        <div className="empty">{L("CoinMarketCap returned no listings just now, so there is nothing to draw. We do not guess; try again in a few minutes.", "CoinMarketCap tidak mengembalikan daftar koin barusan, jadi belum ada yang bisa digambar. Kami tidak menebak; coba lagi beberapa menit lagi.")}</div>
      )}
      <p className="tiny muted hm-note">
        {L(
          "Tile area is each coin's market cap in USD; colour is percent_change_1h, percent_change_24h or percent_change_7d from the same response. The cap-weighted average and the up/down counts are derived here from the coins shown, not a CoinMarketCap index. Stablecoins are the ones CMC tags as stablecoin, plus coins pinned near $1 that barely move. Coins without a market cap cannot be sized and are left out. Not financial advice.",
          "Luas kotak adalah kapitalisasi pasar tiap koin dalam USD; warna dari percent_change_1h, percent_change_24h atau percent_change_7d pada respons yang sama. Rata-rata berbobot kapitalisasi dan jumlah naik/turun dihitung di sini dari koin yang tampil, bukan indeks CoinMarketCap. Stablecoin adalah koin yang ditandai CMC sebagai stablecoin, ditambah koin yang menempel di sekitar $1 dan nyaris tidak bergerak. Koin tanpa kapitalisasi pasar tidak bisa diukur dan dikeluarkan. Bukan nasihat keuangan.",
        )}
      </p>
      <Evidence
        lang={lang}
        receipts={[usd.receipt, idr.receipt]}
        note={L("The same two requests as Market Movers on the home page: the top 200 listings in USD and in IDR (one convert per request on this key), 1 credit each when the key is used, cached for 10 minutes and shared with the home page, so opening this page adds no credits. The 50 / 100 / 200 switch and the timeframe only filter data already in the response.", "Dua request yang sama dengan Pergerakan Pasar di beranda: 200 listing teratas dalam USD dan IDR (satu convert per request di key ini), 1 kredit masing-masing bila memakai key, di-cache 10 menit dan dipakai bersama beranda, jadi membuka halaman ini tidak menambah kredit. Pilihan 50 / 100 / 200 dan jangka waktu hanya menyaring data yang sudah ada di respons.")}
      />
    </div>
  );
}
