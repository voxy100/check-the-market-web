import Link from "next/link";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { getLang } from "@/lib/lang";
import { loadArchive } from "@/lib/data";
import { computeMonthlyReturns } from "@/lib/returns";

export const dynamic = "force-dynamic";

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
      <p className="muted">{L("Check The Market answers one question for any coin: how has it actually behaved, month by month, and what happened to the network along the way? The home page leads with a live market overview (global cap and volume in USD + IDR, dominance, Fear & Greed, top coins) with receipts. Track: Data and Visualisation.", "Check The Market menjawab satu pertanyaan untuk koin apa pun: bagaimana perilakunya bulan demi bulan, dan apa yang terjadi pada jaringannya? The home page leads with a live market overview (global cap and volume in USD + IDR, dominance, Fear & Greed, top coins) with receipts. Track: Data and Visualisation.")}</p>
      <ol className="steps">
        <li><b>{L("Bitcoin since 2010.", "Bitcoin sejak 2010.")}</b> <Link href="/coin/1#returns">/coin/1</Link>. {L("The monthly returns heatmap covers every month since July 2010. Tap any cell: you get the two closes, the formula, and which source each close came from. Dashed cells use the CoinMarketCap website archive; solid cells use the Pro API.", "Heatmap return bulanan mencakup setiap bulan sejak Juli 2010. Ketuk sel mana pun: muncul dua harga penutupan, rumusnya, dan sumber tiap harga. Sel bergaris putus memakai arsip situs CoinMarketCap; sel penuh memakai Pro API.")}</li>
        <li><b>{L("Halvings on the chart.", "Halving di grafik.")}</b> {L("Same page, chart: orange markers are the four halvings, purple are SegWit and Taproot. Each timeline item links to the block on mempool.space and the Bitcoin Core rule. Upcoming shows the 5th halving as an estimate, never as a fixed date.", "Halaman yang sama, grafik: penanda oranye adalah empat halving, ungu adalah SegWit dan Taproot. Setiap item linimasa terhubung ke blok di mempool.space dan aturan Bitcoin Core. Bagian Akan datang menampilkan halving ke-5 sebagai perkiraan, bukan tanggal pasti.")}</li>
        <li><b>{L("Ethereum upgrades.", "Upgrade Ethereum.")}</b> <Link href="/coin/1027#events">/coin/1027</Link>. {L("17 forks and milestones from ethereum.org, from the whitepaper to Fusaka. Glamsterdam is listed as next, marked Unconfirmed because no mainnet date exists.", "17 fork dan tonggak dari ethereum.org, dari whitepaper sampai Fusaka. Glamsterdam tercantum sebagai berikutnya, ditandai Belum pasti karena belum ada tanggal mainnet.")}</li>
        <li><b>{L("Any coin works.", "Koin apa pun bisa.")}</b> {L("Search anything in the top bar, e.g.", "Cari apa saja, mis.")} <Link href="/coin/pepe">PEPE</Link>, <Link href="/coin/hype">HYPE</Link> {L("or a CMC ID. You get live USD and IDR, stats, a token safety check (or “native coin, no contract to scan” on BTC/ETH), 12 months of daily history and monthly returns, CMC metadata and categories. Coins without curated events say so plainly.", "atau ID CMC. Kamu dapat USD dan IDR live, statistik, cek keamanan token (atau “koin native, tidak ada kontrak untuk dipindai” pada BTC/ETH), 12 bulan riwayat harian dan return bulanan, metadata dan kategori CMC. Koin tanpa event kurasi mengatakannya dengan jelas.")}</li>
        <li><b>{L("Converter.", "Konverter.")}</b> <Link href="/convert">/convert</Link>: {L("type \"2 BTC to IDR\", \"1jt IDR ke ETH\" or \"10 SOL to BTC\". Open \"See the evidence\" under the result for the exact request.", "ketik \"2 BTC ke IDR\", \"1jt IDR ke ETH\" atau \"10 SOL ke BTC\". Buka \"Lihat buktinya\" di bawah hasil untuk request persisnya.")}</li>
        <li><b>{L("Every section has a receipt.", "Setiap bagian punya bukti.")}</b> {L("\"See the evidence\" shows the curl line (key redacted), HTTP status, credit_count, CMC's timestamp, a SHA-256 of the body and the first 1.2 KB of the raw response. The", "\"Lihat buktinya\" menampilkan baris curl (key disensor), status HTTP, credit_count, timestamp CMC, SHA-256 isi respons, dan 1,2 KB pertama respons mentah. Halaman")} <Link href="/evidence">/evidence</Link> {L("page lists every live request plus the endpoint matrix, refusals included.", "berisi setiap request live plus matriks endpoint, termasuk yang ditolak.")}</li>
        <li><b>{L("Honest gaps.", "Celah yang jujur.")}</b> {L("Scroll to CMC Community: the Startup plan answers 403 / 1006, and robots.txt disallows community pages, so the section says so instead of showing anything made up. Same for trending, unlocks and airdrops.", "Gulir ke CMC Community: paket Startup menjawab 403 / 1006, dan robots.txt melarang halaman community, jadi bagian ini mengatakannya, bukan mengarang. Sama untuk trending, unlock, dan airdrop.")}</li>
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
          <tr><td>{L("Community", "Community")}</td><td><code>GET /v1/content/posts/latest</code>, <code>/top</code> ({L("403 on this plan", "403 di paket ini")})</td></tr>
          <tr><td>{L("Credits", "Kredit")}</td><td><code>GET /v1/key/info</code></td></tr>
          <tr><td>{L("Events", "Event")}</td><td><code>data/events/*.json</code> {L("(curated, one official source per item) + CMC dates", "(kurasi, satu sumber resmi per item) + tanggal CMC")}</td></tr>
          <tr><td>{L("Halving countdown", "Hitung mundur halving")}</td><td>{L("Block height from mempool.space / litecoinspace.org (not CMC), labelled as an estimate", "Tinggi blok dari mempool.space / litecoinspace.org (bukan CMC), diberi label perkiraan")}</td></tr>
        </tbody>
      </table>
    </div>
  );
}
