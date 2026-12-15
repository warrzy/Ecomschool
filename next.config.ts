import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // unzipper 0.12.5 (correctif GHSA-2756) charge un adaptateur S3 optionnel
  // par require() statique. ExcelJS ne l'appelle pas. Le laisser hors bundle
  // évite d'embarquer @aws-sdk/client-s3, absent des dépendances de production.
  serverExternalPackages: ["exceljs", "unzipper", "nodemailer"],
  cacheComponents: true,
  partialPrefetching: true,
  // Uploads via server actions (documents 5 Mo, candidatures ≤10 Mo total) —
  // la limite framework par défaut est 1 Mo. Alignée sur nginx
  // client_max_body_size 10m : tout rejet >10 Mo arrive côté proxy avant l'app.
  experimental: {
    serverActions: {
      bodySizeLimit: "10mb",
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains",
          },
        ],
      },
    ];
  },
  turbopack: {
    root: __dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
