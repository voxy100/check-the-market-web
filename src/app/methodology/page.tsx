import { getLang } from "@/lib/lang";
import type { Metadata } from "next";
import { pageMetadata } from "@/lib/meta";

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  return pageMetadata(lang === "id"
    ? { title: "Metodologi: cara return bulanan dihitung — Check The Market", description: "Rumus return bulanan, sumber harga penutupan harian (Pro API vs arsip situs CoinMarketCap), cek silang antar sumber, serta jadwal dan event yang dikurasi.", path: "/methodology" }
    : { title: "Methodology: how monthly returns are computed — Check The Market", description: "Monthly return formula, daily-close sources (Pro API vs the CoinMarketCap website archive), the cross-check between them, and how events and schedules are curated.", path: "/methodology" });
}

export default async function Methodology() {
  const lang = await getLang();
  const id = lang === "id";
  return (
    <div className="section prose">
      <h1 style={{ marginTop: 24 }}>{id ? "Metodologi" : "Methodology"}</h1>
      <h2 id="returns">{id ? "Return bulanan" : "Monthly returns"}</h2>
      <p>{id ? "Untuk setiap bulan kalender M (UTC):" : "For each calendar month M (UTC):"}</p>
      <pre className="curl">{`close(M)  = last daily close in month M
return(M) = close(M) / close(M − 1) − 1`}</pre>
      <ul>
        <li>{id ? "Sebuah bulan dihitung hanya jika penutupan bulan sebelumnya jatuh pada hari terakhir bulan itu. Bulan berjalan ditampilkan sebagai month-to-date (miring) dan tidak masuk rata-rata/median." : "A month is computed only if the previous month's close is on its last calendar day. The current month is shown as month-to-date (italic) and is left out of averages and medians."}</li>
        <li>{id ? "Kolom Tahun = gabungan (compounded) bulan yang tersedia di tahun itu." : "The Year column compounds the available months of that year."}</li>
        <li>{id ? "Semua return dalam USD. Return dalam Rupiah akan berbeda karena kurs USD/IDR ikut bergerak." : "All returns are in USD. Rupiah returns would differ because USD/IDR moves too."}</li>
      </ul>
      <h2>{id ? "Harga penutupan harian" : "Daily closes"}</h2>
      <table>
        <thead><tr><th>{id ? "Tag" : "Tag"}</th><th>{id ? "Sumber" : "Source"}</th><th>{id ? "Definisi" : "Definition"}</th></tr></thead>
        <tbody>
          <tr><td>Pro API</td><td><code>GET /v3/cryptocurrency/quotes/historical?interval=daily&convert=USD</code></td><td>{id ? "Harga pada 00:00 UTC hari D+1 dipakai sebagai penutupan hari D. Live, cache 6 jam, jendela 12 bulan (batas paket)." : "The price at 00:00 UTC on day D+1 is used as the close of day D. Live, cached 6 hours, 12-month window (plan limit)."}</td></tr>
          <tr><td>{id ? "Arsip situs CMC" : "CMC website archive"}</td><td><code>api.coinmarketcap.com/data-api/v3/cryptocurrency/historical</code></td><td>{id ? "Penutupan harian UTC dari grafik situs CoinMarketCap. Diambil sekali oleh scripts/fetch-archive.mjs, di-commit di data/archive/. Bukan Pro API; ditandai garis putus di heatmap." : "Daily UTC close from CoinMarketCap's own website chart. Fetched once by scripts/fetch-archive.mjs and committed under data/archive/. Not the Pro API; shown dashed in the heatmap."}</td></tr>
        </tbody>
      </table>
      <p>{id ? "Pada hari yang tumpang tindih, nilai Pro API menggantikan arsip. Di setiap akhir bulan yang tumpang tindih kedua sumber berselisih maksimal 0,17% (docs/crosscheck.md)." : "On overlapping days the Pro API value replaces the archive. On every overlapping month-end the two sources differ by at most 0.17% (docs/crosscheck.md)."}</p>
      <h2>{id ? "Mengapa ada arsip?" : "Why an archive?"}</h2>
      <p>{id ? "Key hackathon (paket Startup) hanya mengizinkan 12 bulan riwayat. Request lebih lama dijawab HTTP 400: \"Your plan allows 12 months of historical access\". OHLCV historis ditolak (403 / 1006). Tanpa arsip, return bulanan Bitcoin hanya 11 bulan. Pada paket dengan riwayat lebih panjang, scripts/refresh-pro-window.mjs bisa membangun ulang semuanya dari Pro API." : "The hackathon key (Startup plan) allows 12 months of history. Older requests return HTTP 400: \"Your plan allows 12 months of historical access\". OHLCV history is refused (403 / 1006). Without an archive, Bitcoin's monthly returns would cover 11 months. On a plan with longer history, scripts/refresh-pro-window.mjs can rebuild everything from the Pro API."}</p>
      <h2>{id ? "Event dan jadwal" : "Events and schedule"}</h2>
      <ul>
        <li>{id ? "Event kurasi hanya dimasukkan bila dicek ke sumber resmi (block explorer, kode sumber klien, ethereum.org). Setiap item punya tautan sumber." : "Curated events are included only when checked against an official source (block explorer, client source code, ethereum.org). Every item links its source."}</li>
        <li>{id ? "Tanggal halving mendatang adalah PERKIRAAN: (tinggi target − tinggi sekarang) × waktu blok target. Tinggi blok sekarang dari block explorer publik, bukan CMC." : "Future halving dates are ESTIMATES: (target height − current height) × target block time. Current height comes from a public block explorer, not CMC."}</li>
        <li>{id ? "Upgrade tanpa tanggal mainnet ditandai Belum pasti." : "Upgrades without a mainnet date are marked Unconfirmed."}</li>
        <li>{id ? "Untuk koin lain: tanggal dari CMC (date_added, date_launched). Tidak ada event yang dikarang." : "For other coins: dates from CMC (date_added, date_launched). Nothing is made up."}</li>
      </ul>
      <h2>{id ? "Batasan" : "Limits"}</h2>
      <ul>
        <li>{id ? "Return masa lalu bukan prediksi. Bukan nasihat keuangan." : "Past returns are not a prediction. Not financial advice."}</li>
        <li>{id ? "Simbol ganda (mis. banyak token bernama PEPE) diarahkan ke koin aktif dengan peringkat tertinggi; gunakan ID CMC untuk yang lain." : "Shared symbols (e.g. many tokens called PEPE) go to the highest-ranked active coin; use the CMC ID for others."}</li>
      </ul>
    </div>
  );
}
