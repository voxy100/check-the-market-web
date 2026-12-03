import { getLang } from "@/lib/lang";
import { Converter } from "@/components/Converter";
import { FIATS } from "@/lib/convert";
import type { Metadata } from "next";
import { pageMetadata } from "@/lib/meta";

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  return pageMetadata(lang === "id"
    ? { title: "Konverter koin ke Rupiah dan sebaliknya — Check The Market", description: "Ketik seperti biasa: \"2 BTC ke IDR\", \"1jt IDR ke ETH\". Koin ke fiat, fiat ke koin, atau koin ke koin lewat CoinMarketCap API (price-conversion).", path: "/convert" }
    : { title: "Crypto converter, Rupiah shorthand — Check The Market", description: "Type it naturally: \"2 BTC to IDR\", \"1jt IDR to ETH\". Coin to fiat, fiat to coin, or coin to coin via the CoinMarketCap API price-conversion endpoint.", path: "/convert" });
}

export default async function ConvertPage() {
  const lang = await getLang();
  const L = (en: string, id: string) => (lang === "id" ? id : en);
  return (
    <div className="section prose" style={{ maxWidth: 760 }}>
      <h1 style={{ marginTop: 24 }}>{L("Converter", "Konverter")}</h1>
      <p className="muted">{L("Type it the way you would say it. Coin to fiat, fiat to coin, or coin to coin. Rupiah shorthand works: 1jt, 500rb, Rp 1.000.000.", "Ketik seperti biasa kamu bilang. Koin ke fiat, fiat ke koin, atau koin ke koin. Singkatan Rupiah bisa: 1jt, 500rb, Rp 1.000.000.")}</p>
      <Converter lang={lang} initial={lang === "id" ? "2 BTC ke IDR" : "2 BTC to IDR"} />
      <h2>{L("How it works", "Cara kerjanya")}</h2>
      <ul>
        <li>{L("One call to", "Satu request ke")} <code>GET /v2/tools/price-conversion</code> {L("per conversion (1 credit, cached 5 minutes).", "per konversi (1 kredit, cache 5 menit).")}</li>
        <li>{L("Fiat targets use", "Target fiat memakai")} <code>convert=IDR</code>; {L("coin targets use", "target koin memakai")} <code>convert_id</code>; {L("a fiat source uses its CMC fiat id (IDR = 2794) as", "sumber fiat memakai id fiat CMC (IDR = 2794) sebagai")} <code>id</code>.</li>
        <li>{L("A symbol shared by many tokens resolves to the highest-ranked active coin in the CMC map. Use the coin page converter for an exact coin.", "Simbol yang dipakai banyak token diarahkan ke koin aktif dengan peringkat tertinggi di peta CMC. Pakai konverter di halaman koin untuk koin yang tepat.")}</li>
        <li>{L("Supported fiat", "Fiat yang didukung")}: {Object.keys(FIATS).join(", ")}.</li>
      </ul>
    </div>
  );
}
