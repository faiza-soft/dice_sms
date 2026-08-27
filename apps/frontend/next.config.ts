import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  output: "standalone",
  // Monorepo root — without this, the standalone file tracer can pick the
  // wrong workspace root and omit files the production server needs.
  outputFileTracingRoot: path.join(__dirname, "../../"),
};

export default nextConfig;
