import type { Metadata } from "next";

/** Same image as the root layout. One static file, so social crawlers never trigger a CoinMarketCap call. */
const OG_IMAGE = { url: "/og.png", width: 1200, height: 630, alt: "Check The Market — any coin's price, monthly returns and history, in Rupiah too." };

/**
 * Per-page metadata. Next replaces (not merges) `openGraph` and `twitter`, so the image is repeated here.
 * `path` is the canonical path on this site (metadataBase from the root layout makes it absolute).
 */
export function pageMetadata(opts: { title: string; description: string; path: string; noindex?: boolean }): Metadata {
  const { title, description, path, noindex } = opts;
  return {
    title,
    description,
    alternates: { canonical: path },
    ...(noindex ? { robots: { index: false, follow: true } } : {}),
    openGraph: { title, description, url: path, siteName: "Check The Market", type: "website", images: [OG_IMAGE] },
    twitter: { card: "summary_large_image", title, description, images: [OG_IMAGE.url] },
  };
}
