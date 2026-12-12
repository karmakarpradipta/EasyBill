import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    agentFeedback: true,
    optimizePackageImports: ["@chakra-ui/react"],
  },
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
