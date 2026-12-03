import type { Metadata } from "next";
import { getLang } from "@/lib/lang";
import { t } from "@/lib/i18n";
import { SearchBox } from "@/components/SearchBox";

export const metadata: Metadata = { title: "Page not found — Check The Market", robots: { index: false, follow: true } };

/** Rendered with HTTP 404 for unknown routes and for /coin/<unknown> (see notFound() in the coin page). */
export default async function NotFound() {
  const lang = await getLang();
  const id = lang === "id";
  return (
    <div className="section" style={{ padding: "40px 0" }}>
      <h1>{t(lang, "notFound")}</h1>
      <p className="muted">
        {id
          ? "Koin atau halaman ini tidak ada di peta CoinMarketCap (GET /v1/cryptocurrency/map) atau di situs ini. Coba cari dengan nama, simbol, atau ID CMC."
          : "This coin or page is not in the CoinMarketCap map (GET /v1/cryptocurrency/map) or on this site. Try searching by name, symbol or CMC ID."}
      </p>
      <SearchBox placeholder={t(lang, "searchPh")} lang={lang} />
    </div>
  );
}
