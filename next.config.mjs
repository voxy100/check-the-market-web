/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  images: { unoptimized: true },
  // data/ and fixtures/ are read at runtime from disk; make sure Vercel bundles them with the server functions.
  outputFileTracingIncludes: { "/**": ["./data/**/*", "./fixtures/**/*", "./assets/fonts/**/*"] },
  async headers() {
    return [{ source: "/(.*)", headers: [{ key: "X-Content-Type-Options", value: "nosniff" }, { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" }] }];
  },
};
export default nextConfig;
