import { join } from "node:path";
import type { NextConfig } from "next";

// The web must share the server's origin: the session cookie is SameSite=Lax and the server
// refuses cross-origin writes. In development Next proxies /v1 to the server; in production a
// reverse proxy routes /v1 there and the rest here.
const server = process.env.STARBRIDGE_SERVER ?? "http://localhost:8080";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["127.0.0.1"],
  poweredByHeader: false,
  // Caddy compresses every response (deploy/Caddyfile). Next's own gzip runs on its one thread
  // and cost it about 40 ms of CPU per new visitor, the landing page's scripts and styles, so a
  // launch spike filled that thread near 18 visitors a second (#593).
  compress: false,
  // A self-contained server for the deploy image; tracing starts at the monorepo root.
  output: "standalone",
  outputFileTracingRoot: join(import.meta.dirname, ".."),
  // The docs render per request, for their CSP nonce (proxy.ts), from these Markdown files.
  outputFileTracingIncludes: {
    "/docs/**": ["../docs/*.md", "../cli/README.md", "../server/README.md"],
    // Served per request, with the server's address written in (lib/installScript.ts).
    "/install.sh": ["../cli/install.sh"],
    "/install.ps1": ["../cli/install.ps1"],
  },
  // The tabs prefetch their whole page (Shell.tsx) and keep it for an hour, so switching between
  // them never waits on the server: their pages render on the client from the app's own data.
  experimental: { staleTimes: { static: 3600 } },
  // The protocol package ships TypeScript source.
  transpilePackages: ["@starbridge/protocol"],
  // Tests import workspace packages the deploy image leaves out; `pnpm typecheck` covers them.
  typescript: { tsconfigPath: "tsconfig.build.json" },
  // iOS reads the iPhone app's associated domains from a file with no extension, which Next would
  // serve as application/octet-stream; Apple asks for JSON (#1115).
  async headers() {
    return [
      {
        source: "/.well-known/apple-app-site-association",
        headers: [{ key: "Content-Type", value: "application/json" }],
      },
    ];
  },
  async rewrites() {
    // `:path+`, not `:path*`: production's proxy sends only /v1/* to the server, and a bare /v1
    // proxied from the page's container, where no server listens, answered 500.
    return [{ source: "/v1/:path+", destination: `${server}/v1/:path+` }];
  },
};

export default nextConfig;
