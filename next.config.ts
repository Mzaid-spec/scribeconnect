import type { NextConfig } from "next";

// Every signed-in page shows private, fast-changing data, so pages are rendered
// per request. Cache Components is left off on purpose.
const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
};

export default nextConfig;