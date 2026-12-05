import Link from "next/link";
import { DEMO_VIDEO_URL } from "@/lib/site";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { getLang } from "@/lib/lang";
import { loadArchive } from "@/lib/data";
import { computeMonthlyReturns } from "@/lib/returns";
import type { Metadata } from "next";
import { pageMetadata } from "@/lib/meta";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  return pageMetadata(lang === "id"
    ? { title: "Untuk juri: panduan 3 menit — Check The Market", description: "Apa yang diklik dan apa yang akan terlihat: demo video, return bulanan Bitcoin sejak 2010, ringkasan pasar, Market Movers, berita X, konverter, dan bukti request CoinMarketCap.", path: "/judge" }
    : { title: "For judges: 3-minute walkthrough — Check The Market", description: "What to click and what you should see: demo video, Bitcoin monthly returns since 2010, market overview, market movers, X news snapshot, converter, and CoinMarketCap request receipts.", path: "/judge" });
}

/** No-login walkthrough for judges, plus a published check of our own numbers against an independent source. */
export default async function JudgePage() {
  const lang = await getLang();
  const L = (en: string, id: string) => (lang === "id" ? id : en);
  const btc = loadArchive(1);
  const tbl = btc ? computeMonthlyReturns(btc.points as any) : null;
  const cgFile = path.join(process.cwd(), "tests/fixtures/coinglass-btc-december.json");
  const cg = existsSync(cgFile) ? JSON.parse(readFileSync(cgFile, "utf8")) : null;
  const rows = (cg?.rows ?? []).map((r: any) => {
    const ours = tbl?.cells.find((c) => c.year === r.year && c.month === 12);
    const theirs = r.dec_close / r.nov_close - 1;
    return { year: r.year, ours: ours?.ret ?? null, theirs, diff: ours ? (ours.ret - theirs) * 100 : null };
  });
  const maxDiff = rows.reduce((m: number, r: any) => (r.diff == null ? m : Math.max(m, Math.abs(r.diff))), 0);
  const cross = existsSync(path.join(process.cwd(), "docs/crosscheck.md")) ? readFileSync(path.join(process.cwd(), "docs/crosscheck.md"), "utf8").match(/Largest absolute difference: ([\d.]+)%/)?.[1] : null;
  return (
    <div className="section prose" style={{ maxWidth: 900 }}>
      <span className="eyebrow" style={{ marginTop: 24 }}>{L("Judge walkthrough · no login · 3 minutes", "Panduan juri · tanpa login · 3 menit")}</span>
      <h1>{L("What to click, and what you should see", "Apa yang diklik, dan apa yang akan terlihat")}</h1>
      <p className="muted">{L("Check The Market answers one question for any coin: how has it actually behaved, month by month, and what happened to the network along the way? The home page leads with a live market overview (global cap and volume in USD + IDR, dominance, Fear & Greed, top coins). Every live CoinMarketCap API request is listed on /evidence. Track: Data and Visualisation.", "Check The Market menjawab satu pertanyaan untuk koin apa pun: bagaimana perilakunya bulan demi bulan, dan apa yang terjadi pada jaringannya? The home page leads with a live market overview (global cap and volume in USD + IDR, dominance, Fear & Greed, top coins). Every live CoinMarketCap API request is listed on /evidence. Track: Data and Visualisation.")}</p>
      <p className="demo-video"><b>{L("Demo video (about 3 minutes):", "Video demo (sekitar 3 menit):")}</b> <a href={DEMO_VIDEO_URL} target="_blank" rel="noopener noreferrer">{L("Watch on YouTube ↗", "Tonton di YouTube ↗")}</a></p>
      <ol className="steps">
        <li><b>{L("Bitcoin since 2010.", "Bitcoin sejak 2010.")}</b> <Link href="/coin/1#returns">/coin/1</Link>. {L("The monthly returns heatmap covers every month since July 2010. Tap any cell: you get the two closes, the formula, and which source each close came from. Dashed cells use the CoinMarketCap website archive; solid cells use the Pro API.", "Heatmap return bulanan mencakup setiap bulan sejak Juli 2010. Ketuk sel mana pun: muncul dua harga penutupan, rumusnya, dan sumber tiap harga. Sel bergaris putus memakai arsip situs CoinMarketCap; sel penuh memakai Pro API.")}</li>
        <li><b>{L("Halvings on the chart.", "Halving di grafik.")}</b> {L("Same page, chart: orange markers are the four halvings, purple are SegWit and Taproot. Each timeline item links to the block on mempool.space and the Bitcoin Core rule. Upcoming shows the 5th halving as an estimate, never as a fixed date.", "Halaman yang sama, grafik: penanda oranye adalah empat halving, ungu adalah SegWit dan Taproot. Setiap item linimasa terhubung ke blok di mempool.space dan aturan Bitcoin Core. Bagian Akan datang menampilkan halving ke-5 sebagai perkiraan, bukan tanggal pasti.")}</li>
        <li><b>{L("Ethereum upgrades.", "Upgrade Ethereum.")}</b> <Link href="/coin/1027#events">/coin/1027</Link>. {L("17 forks and milestones from ethereum.org, from the whitepaper to Fusaka. Glamsterdam is listed as next, marked Unconfirmed because no mainnet date exists.", "17 fork dan tonggak dari ethereum.org, dari whitepaper sampai Fusaka. Glamsterdam tercantum sebagai berikutnya, ditandai Belum pasti karena belum ada tanggal mainnet.")}</li>
        <li><b>{L("Any coin works.", "Koin apa pun bisa.")}</b> {L("Search anything in the top bar, e.g.", "Cari apa saja, mis.")} <Link href="/coin/pepe">PEPE</Link>, <Link href="/coin/hype">HYPE</Link> {L("or a CMC ID. You get live USD and IDR, stats, a token safety check (or “native coin, no contract to scan” on BTC/ETH), 12 months of daily history and monthly returns, CMC metadata and categories. Coins without curated events say so plainly.", "atau ID CMC. Kamu dapat USD dan IDR live, statistik, cek keamanan token (atau “koin native, tidak ada kontrak untuk dipindai” pada BTC/ETH), 12 bulan riwayat harian dan return bulanan, metadata dan kategori CMC. Koin tanpa event kurasi mengatakannya dengan jelas.")}</li>
        <li><b>{L("Converter.", "Konverter.")}</b> <Link href="/convert">/convert</Link>: {L("type \"2 BTC to IDR\", \"1jt IDR ke ETH\" or \"10 SOL to BTC\". The exact CoinMarketCap request is listed on", "ketik \"2 BTC ke IDR\", \"1jt IDR ke ETH\" atau \"10 SOL ke BTC\". Request CoinMarketCap persisnya tercatat di")} <Link href="/evidence">/evidence</Link>.</li>
        <li><b>{L("Market Overview.", "Ringkasan Pasar.")}</b> <Link href="/#overview">{L("Home page", "Beranda")}</Link>. {L("Fear & Greed, Altcoin Season, CMC20, BTC dominance and a market cap chart with 24H / 1W / 1M / 90D / 1Y ranges, all from the CoinMarketCap API. Two cards are labelled differently on purpose: ETF net flow and Volmex come from CoinMarketCap's own website data-api (not the Pro API), and Open Interest is derived by summing BTC and ETH perpetual open interest (not CMC's all-coins total).", "Fear & Greed, Altcoin Season, CMC20, dominasi BTC, dan grafik market cap dengan rentang 24H / 1W / 1M / 90D / 1Y, semuanya dari CoinMarketCap API. Dua kartu diberi label berbeda dengan sengaja: arus ETF dan Volmex berasal dari data-api situs CoinMarketCap (bukan Pro API), dan Open Interest adalah turunan dari penjumlahan open interest perpetual BTC dan ETH (bukan total semua koin versi CMC).")}</li>
        <li><b>{L("Live top 10 and 24H / 1W / 1M ranges.", "Top 10 live dan rentang 24H / 1W / 1M.")}</b> {L("The strip under the header and the Top 10 table refresh about once a minute from a shared snapshot of listings/latest (not tick by tick), keyless first with a key fallback and a credit guard (docs/CREDITS.md). On the market cap chart and on every coin's price chart, 24H, 1W and 1M use CMC 15-minute, hourly and 4-hour history, cached and credit-budgeted. If today's budget is used up the range says it is paused instead of showing guesses.", "Strip di bawah header dan tabel Top 10 diperbarui sekitar sekali semenit dari snapshot bersama listings/latest (bukan tick per tick), keyless dulu dengan cadangan key dan penjaga kredit (docs/CREDITS.md). Di grafik market cap dan grafik harga tiap koin, 24H, 1W, dan 1M memakai riwayat CMC 15 menit, per jam, dan 4 jam, di-cache dan dibatasi anggaran kredit. Jika jatah hari ini habis, rentang itu ditandai dijeda, bukan diisi tebakan.")}</li>
        <li><b>{L("Market Movers.", "Pergerakan Pasar.")}</b> <Link href="/#movers">{L("Home page", "Beranda")}</Link>. {L("Top 7 gainers and losers by 24h change, derived by us from GET /v3/cryptocurrency/listings/latest (top 200, USD and IDR). CMC's own gainers-losers endpoint answers 403 on this key, so this is not CMC's list; stablecoins and tiny coins are filtered out and the section says so.", "7 kenaikan dan 7 penurunan teratas menurut perubahan 24 jam, dihitung sendiri dari GET /v3/cryptocurrency/listings/latest (200 teratas, USD dan IDR). Endpoint gainers-losers milik CMC menjawab 403 di key ini, jadi ini bukan daftar resmi CMC; stablecoin dan koin kecil disaring dan bagian ini menyebutkannya.")}</li>
        <li><b>{L("News feed (X snapshot).", "Berita (snapshot X).")}</b> <Link href="/news">/news</Link>. {L("Posts from a hand-picked X list, saved as a snapshot. It is not live and it is not CoinMarketCap data: the site cannot call X at runtime, so the page shows when the snapshot was taken, and every card links to the original post.", "Postingan dari daftar X pilihan, disimpan sebagai snapshot. Ini bukan live dan bukan data CoinMarketCap: situs tidak bisa memanggil X saat berjalan, jadi halaman menampilkan kapan snapshot diambil, dan setiap kartu terhubung ke postingan aslinya.")}</li>
        <li><b>{L("Light / night theme and EN / ID.", "Tema terang / malam dan EN / ID.")}</b> {L("The toggles are top right. Night (the dark terminal look) is the default; your choice is saved in the browser.", "Tombolnya ada di kanan atas. Malam (tampilan terminal gelap) adalah default; pilihanmu disimpan di browser.")}</li>
        <li><b>{L("Every live request has a receipt.", "Setiap request live punya bukti.")}</b> {L("Open", "Buka")} <Link href="/evidence">/evidence</Link> {L("for the curl line (key redacted), HTTP status, credit_count, CMC's timestamp, a SHA-256 of the body and the first 1.2 KB of the raw response, plus the endpoint matrix, refusals included.", "untuk baris curl (key disensor), status HTTP, credit_count, timestamp CMC, SHA-256 isi respons, dan 1,2 KB pertama respons mentah, plus matriks endpoint, termasuk yang ditolak.")}</li>
        <li><b>{L("Honest gaps.", "Celah yang jujur.")}</b> {L("Scroll to CMC Community: the Startup plan answers 403 / 1006, and robots.txt disallows community pages, so the section says so instead of showing anything made up. The Upcoming section says the same for unlocks and airdrops.", "Gulir ke CMC Community: paket Startup menjawab 403 / 1006, dan robots.txt melarang halaman community, jadi bagian ini mengatakannya, bukan mengarang. Bagian Akan datang mengatakan hal yang sama untuk unlock dan airdrop.")}</li>
      </ol>

      <h2 id="check">{L("We check our own numbers", "Kami mengecek angka kami sendiri")}</h2>
      <p>{L("1) Pro API vs CoinMarketCap website closes on every overlapping month-end: largest difference", "1) Pro API vs penutupan situs CoinMarketCap di setiap akhir bulan yang tumpang tindih: selisih terbesar")} <b>{cross ?? "—"}%</b> (<code>docs/crosscheck.md</code>).</p>
      <p>{L("2) Our Bitcoin December returns vs an independent source (CoinGlass month-end closes, read 1 Dec 2026). Largest difference:", "2) Return Desember Bitcoin kami vs sumber independen (penutupan akhir bulan CoinGlass, dibaca 1 Des 2026). Selisih terbesar:")} <b>{maxDiff.toFixed(3)} {L("percentage points", "poin persentase")}</b>. {L("This comparison also runs as a unit test.", "Perbandingan ini juga dijalankan sebagai unit test.")}</p>
      <table>
        <thead><tr><th>{L("Year", "Tahun")}</th><th>{L("Check The Market (CMC data)", "Check The Market (data CMC)")}</th><th>CoinGlass</th><th>{L("Diff (pp)", "Selisih (pp)")}</th></tr></thead>
        <tbody>{rows.map((r: any) => <tr key={r.year}><td>Dec {r.year}</td><td>{r.ours != null ? `${(r.ours * 100).toFixed(2)}%` : "—"}</td><td>{(r.theirs * 100).toFixed(2)}%</td><td>{r.diff != null ? (Math.abs(r.diff) < 0.0005 ? "0.000" : r.diff.toFixed(3)) : "—"}</td></tr>)}</tbody>
      </table>

      <h2>{L("Where the data comes from", "Dari mana datanya")}</h2>
      <table>
        <thead><tr><th>{L("Section", "Bagian")}</th><th>{L("Source", "Sumber")}</th></tr></thead>
        <tbody>
          <tr><td>{L("Price, stats (USD + IDR)", "Harga, statistik (USD + IDR)")}</td><td><code>GET /v3/cryptocurrency/quotes/latest</code> ×2 (convert=USD, convert=IDR)</td></tr>
          <tr><td>{L("Daily history, 12 months", "Riwayat harian, 12 bulan")}</td><td><code>GET /v3/cryptocurrency/quotes/historical?interval=daily</code></td></tr>
          <tr><td>{L("History before that (10 coins)", "Riwayat sebelumnya (10 koin)")}</td><td>{L("Committed archive from CoinMarketCap's website chart data, labelled in the UI", "Arsip dari data grafik situs CoinMarketCap, diberi label di UI")}</td></tr>
          <tr><td>{L("About, links, launch date", "Tentang, tautan, tanggal peluncuran")}</td><td><code>GET /v2/cryptocurrency/info</code></td></tr>
          <tr><td>{L("Categories", "Kategori")}</td><td><code>GET /v1/cryptocurrency/categories?id=</code></td></tr>
          <tr><td>{L("Search / autocomplete", "Pencarian")}</td><td><code>GET /v1/cryptocurrency/map</code> ({L("committed index, 0 credits per keystroke", "indeks di-commit, 0 kredit per ketikan")})</td></tr>
          <tr><td>{L("Converter", "Konverter")}</td><td><code>GET /v2/tools/price-conversion</code></td></tr>
          <tr><td>{L("Market Overview", "Ringkasan Pasar")}</td><td><code>GET /v1/global-metrics/quotes/latest</code>, <code>GET /v3/fear-and-greed/latest</code>, {L("Altcoin Season, CMC20 (CMC API); ETF net flow and Volmex from CMC's website data-api (labelled); open interest derived from BTC + ETH derivatives pairs", "Altcoin Season, CMC20 (CMC API); arus ETF dan Volmex dari data-api situs CMC (diberi label); open interest turunan dari pasangan derivatif BTC + ETH")}</td></tr>
          <tr><td>{L("Live top 10", "Top 10 live")}</td><td><code>GET /v3/cryptocurrency/listings/latest</code> ({L("shared snapshot, about every 60 s", "snapshot bersama, sekitar tiap 60 dtk")})</td></tr>
          <tr><td>{L("Market Movers", "Pergerakan Pasar")}</td><td>{L("Derived from", "Turunan dari")} <code>GET /v3/cryptocurrency/listings/latest?limit=200</code> ({L("CMC gainers-losers is 403 on this plan", "gainers-losers CMC 403 di paket ini")})</td></tr>
          <tr><td>{L("News feed", "Berita")}</td><td>{L("Committed X snapshot (X API v2 via Grok Bot tools). Not CoinMarketCap data, not live.", "Snapshot X yang di-commit (X API v2 lewat tool Grok Bot). Bukan data CoinMarketCap, bukan live.")}</td></tr>
          <tr><td>{L("Community", "Community")}</td><td><code>GET /v1/content/posts/latest</code>, <code>/top</code> ({L("403 on this plan", "403 di paket ini")})</td></tr>
          <tr><td>{L("Credits", "Kredit")}</td><td><code>GET /v1/key/info</code></td></tr>
          <tr><td>{L("Events", "Event")}</td><td><code>data/events/*.json</code> {L("(curated, one official source per item) + CMC dates", "(kurasi, satu sumber resmi per item) + tanggal CMC")}</td></tr>
          <tr><td>{L("Halving countdown", "Hitung mundur halving")}</td><td>{L("Block height from mempool.space / litecoinspace.org (not CMC), labelled as an estimate", "Tinggi blok dari mempool.space / litecoinspace.org (bukan CMC), diberi label perkiraan")}</td></tr>
        </tbody>
      </table>
    </div>
  );
}
