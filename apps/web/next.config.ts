import path from "node:path";
import type { NextConfig } from "next";

/**
 * Turbopack resolves the workspace root from the nearest lockfile. There is a
 * stray pnpm-workspace.yaml under ~/Documents/GitHub, so the root is pinned to
 * this repository (the directory holding pnpm-lock.yaml) instead of being guessed.
 *
 * `agentRules` is off: the repo already has AGENTS.md files, and Next must not
 * generate another one inside the app.
 */
const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  agentRules: false,
  turbopack: { root: path.resolve(process.cwd(), "../..") },
  experimental: {
    // Phosphor ships one module per icon; this keeps the client graph small.
    optimizePackageImports: ["@phosphor-icons/react"],
  },
};

export default nextConfig;
