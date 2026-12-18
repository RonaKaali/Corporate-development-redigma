import type { NextConfig } from "next";

// PROTOTYPE r6: static export, dummy data in localStorage, no server, no API, no Supabase.
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
};

export default nextConfig;
