/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  images: { unoptimized: true },
  // Render <title>/<meta>/OG inside <head> for every client. Without this Next streams metadata late for browsers,
  // so on dynamic pages the <title> can land after </head> (seen with Cookie: lang=id and on /news).
  htmlLimitedBots: /.*/,
  // data/ and fixtures/ are read at runtime from disk; make sure Vercel bundles them with the server functions.
  outputFileTracingIncludes: { "/**": ["./data/**/*", "./fixtures/**/*", "./assets/fonts/**/*"] },
  async headers() {
    const base = [{ key: "X-Content-Type-Options", value: "nosniff" }, { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" }];
    return [
      { source: "/(.*)", headers: base },
      // The header logo is a 96px copy (public/logo-96.png). The file name is versioned by size, so it is safe to cache for a year.
      { source: "/logo-96.png", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      // Same-named static brand files can change, so cache them for a day and revalidate after.
      ...["/logo.png", "/og.png", "/favicon.ico", "/favicon-32.png", "/icon-192.png", "/apple-touch-icon.png"].map((source) => ({
        source,
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
      })),
    ];
  },
};
export default nextConfig;
