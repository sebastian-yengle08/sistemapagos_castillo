import type { NextConfig } from "next";

const config: NextConfig = {
  reactStrictMode: true,
  // Las fotos reales vendrán del almacenamiento de Supabase (solo ese servidor, solo lectura pública).
  images: {
    remotePatterns: process.env.SUPABASE_URL
      ? [
          {
            protocol: "https",
            hostname: new URL(process.env.SUPABASE_URL).hostname,
            pathname: "/storage/v1/object/public/**",
          },
        ]
      : [],
  },
};

export default config;
