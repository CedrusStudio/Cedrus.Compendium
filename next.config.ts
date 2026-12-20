import type { NextConfig } from "next";
import { PrismaPlugin } from '@prisma/nextjs-monorepo-workaround-plugin';
import path from 'path';

const nextConfig: NextConfig = {
  // The repository maintains its own shared developer instructions.
  agentRules: false,
  env: {
    // These locale identifiers are public and must match across hydration.
    NEXT_LANGUAGE: process.env.NEXT_LANGUAGE,
    NEXT_LANGUAGE_FALLBACK: process.env.NEXT_LANGUAGE_FALLBACK,
  },
  reactCompiler: { compilationMode: 'annotation' },
  cacheComponents: true,
  partialPrefetching: true,
  webpack: (config, { isServer }) => {
    if (isServer) {
      config.plugins = [...config.plugins, new PrismaPlugin()];
    }
    return config;
  },
  turbopack: {
    root: path.resolve(__dirname)
  },
};

export default nextConfig;
