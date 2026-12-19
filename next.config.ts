import type { NextConfig } from "next";

// Standard browser safety headers on every page.
const securityHeaders = [
  // Nobody can load Amplo inside a hidden frame on another site (stops click-tricking).
  { key: "X-Frame-Options", value: "DENY" },
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
  },
  // Browsers must treat files as what they say they are.
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Don't leak full page addresses to other sites.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Always use HTTPS.
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  // Amplo never needs these.
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
];

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  experimental: {
    serverActions: {
      // Photos are uploaded through a server action; Vercel caps requests at ~4.5 MB.
      bodySizeLimit: "4.5mb",
    },
  },
};

export default nextConfig;
