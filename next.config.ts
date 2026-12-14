import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      // Photos are uploaded through a server action; Vercel caps requests at ~4.5 MB.
      bodySizeLimit: "4.5mb",
    },
  },
};

export default nextConfig;
