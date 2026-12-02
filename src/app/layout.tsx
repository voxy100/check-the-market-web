import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";
import { getLang } from "@/lib/lang";
import { Toggles } from "@/components/Toggles";
import { t } from "@/lib/i18n";
import { hasKey } from "@/lib/cmc";

export const metadata: Metadata = {
  title: "Check The Market — every coin's price, monthly returns and history (USD + IDR)",
  description: "Search any CoinMarketCap-listed coin: live price in USD and Rupiah, monthly returns heatmap, halvings and network upgrades on the chart, and a converter. Every number links to its CoinMarketCap API request.",
  icons: { icon: "/icon.svg" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: [{ media: "(prefers-color-scheme: dark)", color: "#0b0e14" }, { color: "#ffffff" }] };

const themeScript = `try{var t=localStorage.getItem('theme');if(!t){t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}document.documentElement.dataset.theme=t}catch(e){}`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  return (
    <html lang={lang} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body>
        <header className="top">
          <div className="wrap top-in">
            <Link href="/" className="brand"><img src="/icon.svg" alt="" width={26} height={26} /> <span className="brand-full">Check The Market</span><span className="brand-short">CTM</span></Link>
            <nav>
              <Link href="/convert">{t(lang, "convertTitle")}</Link>
              <Link href="/methodology">{t(lang, "methodology")}</Link>
              <Link href="/evidence">{t(lang, "evidence")}</Link>
              <Link href="/judge" className="judge-link">{t(lang, "judge")}</Link>
            </nav>
            <Toggles lang={lang} />
          </div>
        </header>
        {!hasKey() && <div className="banner">{lang === "id" ? "Mode fixture: tidak ada CMC_API_KEY. Angka berasal dari respons CoinMarketCap asli yang disimpan di fixtures/live/." : "Fixture mode: no CMC_API_KEY is set. Numbers come from real CoinMarketCap responses committed in fixtures/live/."}</div>}
        <main className="wrap">{children}</main>
        <footer className="foot">
          <div className="wrap">
            <p className="nfa"><b>NFA · DYOR.</b> {t(lang, "nfa")}</p>
            <p className="muted small">{lang === "id" ? "Data: CoinMarketCap API (Pro) dan arsip grafik situs CoinMarketCap untuk tahun sebelum jendela 12 bulan. Event: dataset kurasi dengan sumber resmi per item. Tidak berafiliasi dengan CoinMarketCap." : "Data: CoinMarketCap API (Pro), plus CoinMarketCap's website chart archive for years before the 12-month API window. Events: curated dataset with an official source per item. Not affiliated with CoinMarketCap."} · <Link href="/methodology">{t(lang, "methodology")}</Link> · <a href="https://coinmarketcap.com/api/" target="_blank" rel="noreferrer">Powered by CoinMarketCap API</a> · #BuildwithCMC</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
