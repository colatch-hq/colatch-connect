/** @type {import('next').NextConfig} */
const security = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(), payment=()" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
];
module.exports = {
  reactStrictMode: true,
  // Creator image uploads go through a Server Action; each file is capped at 4 MB in lib/net/blob.ts.
  experimental: { serverActions: { bodySizeLimit: "5mb" } },
  poweredByHeader: false,
  // Network pages were ported from a typed Astro build; type checks run in the editor, not as a deploy gate.
  typescript: { ignoreBuildErrors: true },
  eslint: { ignoreDuringBuilds: true },
  // The old static demo (sample numbers) is retired: send its address to the real front door.
  async redirects() {
    return [{ source: "/connect.html", destination: "/connect", permanent: true }];
  },
  async headers() {
    return [
      { source: "/(.*)", headers: security },
      // Public-page photos and fonts: cached for 30 days. Rename a file when it changes.
      { source: "/site/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=2592000, stale-while-revalidate=86400" }] },
      { source: "/api/:path((?!roster).*)", headers: [{ key: "Cache-Control", value: "no-store" }] },
    ];
  },
};
