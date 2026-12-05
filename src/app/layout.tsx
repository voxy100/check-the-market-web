import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";
import "./heatmap.css";
import { Inter, JetBrains_Mono } from "next/font/google";
import { getLang } from "@/lib/lang";
import { Toggles } from "@/components/Toggles";
import { t } from "@/lib/i18n";
import { hasKey } from "@/lib/cmc";
import { SITE_URL } from "@/lib/site";
import { getLiveSnapshot } from "@/lib/overview";
import { LiveProvider, LiveTicker, StatusBar } from "@/components/Live";
import { SearchBox } from "@/components/SearchBox";

const sans = Inter({ subsets: ["latin"], display: "swap", variable: "--font-sans" });
const mono = JetBrains_Mono({ subsets: ["latin"], weight: ["400", "500", "700"], display: "swap", variable: "--font-mono" });

const siteTitle = "Check The Market — every coin's price, monthly returns and history (USD + IDR)";
const siteDescription = "Search any CoinMarketCap-listed coin: live price in USD and Rupiah, monthly returns heatmap, halvings and network upgrades on the chart, and a converter. Every live CoinMarketCap API request is listed on the Evidence page.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: siteTitle,
  description: siteDescription,
  icons: {
    icon: [
      { url: "/favicon.ico" },
      { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
  openGraph: {
    title: "Check The Market",
    description: siteDescription,
    siteName: "Check The Market",
    type: "website",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "Check The Market — any coin's price, monthly returns and history, in Rupiah too." }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Check The Market",
    description: siteDescription,
    images: ["/og.png"],
  },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#05080c" };

// Default is the DARK terminal theme. Only an explicit saved choice (day/night toggle) switches to light. Runs before first paint, so no flash.
const themeScript = `var t='dark';try{var s=localStorage.getItem('theme');if(s==='dark'||s==='light')t=s}catch(e){}document.documentElement.dataset.theme=t;document.documentElement.style.colorScheme=t;`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  const live = await getLiveSnapshot().catch(() => null);
  return (
    <html lang={lang} data-theme="dark" className={`${sans.variable} ${mono.variable}`} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body>
        <LiveProvider initial={live?.snap ?? null}>
        <StatusBar lang={lang} />
        <header className="top">
          <div className="wrap top-in">
            <Link href="/" className="brand"><img src="/logo-96.png" alt="Check The Market" width={32} height={32} /> <span className="brand-full">Check The Market</span><span className="brand-short">CTM</span></Link>
            <div className="top-search"><SearchBox compact placeholder={lang === "id" ? "Cari koin: BTC, ethereum, 5426" : "Search coin: BTC, ethereum, 5426"} lang={lang} /></div>
            <nav>
              <Link href="/heatmap">{t(lang, "heatmap")}</Link>
              <Link href="/news">{t(lang, "news")}</Link>
              <Link href="/methodology">{t(lang, "methodology")}</Link>
              <Link href="/evidence">{t(lang, "evidence")}</Link>
              <Link href="/judge" className="judge-link">{t(lang, "judge")}</Link>
            </nav>
            <Link href="/convert" className="conv-short" title={t(lang, "convertTitle")}><span aria-hidden="true">⇄</span><span className="conv-short-l">{t(lang, "convertTitle")}</span></Link>
            <Toggles lang={lang} />
          </div>
        </header>
        <LiveTicker lang={lang} />
        {!hasKey() && <div className="banner">{lang === "id" ? "Tanpa CMC_API_KEY: data dari API publik keyless CoinMarketCap (0 kredit). Jika tidak menjawab, dipakai respons asli yang disimpan di fixtures/live/ (kecuali CMC_USE_FIXTURES=0)." : "No CMC_API_KEY: data comes from CoinMarketCap's keyless public API (0 credits). If it does not answer, real responses committed in fixtures/live/ are used (unless CMC_USE_FIXTURES=0)."}</div>}
        <main className="wrap">{children}</main>
        <footer className="foot">
          <div className="wrap">
            <p className="nfa"><b>NFA · DYOR.</b> {t(lang, "nfa")}</p>
            <p className="muted small">{lang === "id" ? "Data: CoinMarketCap API (Pro) dan arsip grafik situs CoinMarketCap untuk tahun sebelum jendela 12 bulan. Event: dataset kurasi dengan sumber resmi per item. Tidak berafiliasi dengan CoinMarketCap." : "Data: CoinMarketCap API (Pro), plus CoinMarketCap's website chart archive for years before the 12-month API window. Events: curated dataset with an official source per item. Not affiliated with CoinMarketCap."} · {lang === "id" ? "Semua request API CoinMarketCap:" : "All CoinMarketCap API requests:"} <Link href="/evidence">{t(lang, "evidence")}</Link> · <Link href="/methodology">{t(lang, "methodology")}</Link> · <a href="https://coinmarketcap.com/api/" target="_blank" rel="noreferrer">Powered by CoinMarketCap API</a> · #BuildwithCMC</p>
            <div className="foot-credit">
              <span>Built by <a href="https://x.com/0xVoxy" target="_blank" rel="noopener noreferrer">0xVoxy</a></span>
              <span className="muted small">{lang === "id" ? "Bukan nasihat keuangan" : "Not financial advice"} · © {new Date().getFullYear()} Check The Market</span>
            </div>
          </div>
        </footer>
        </LiveProvider>
      </body>
    </html>
  );
}
