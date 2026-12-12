import type { NextConfig } from 'next';

// `standalone` builds a self-contained server for the Docker image; Vercel ignores it.
const nextConfig: NextConfig = {
  output: 'standalone',
  // End-to-end tests build into their own folder, cleared each run, so they never share a dev cache with you.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  poweredByHeader: false,
  // On Vercel, images are optimised by Vercel's own service and `next/og` does not use sharp, yet Next traces
  // sharp's native binaries (~45 MB) into every page function, and every kept deployment pays for them in
  // Functions storage. Leave them out there; the Docker image keeps sharp for `next start`'s image optimiser.
  ...(process.env.VERCEL && {
    outputFileTracingExcludes: {
      '**': ['node_modules/@img/**', 'node_modules/sharp/**'],
    },
  }),
  // Defence in depth for every response: no framing (clickjacking), no MIME sniffing, no plugins, minimal referrers.
  async headers() {
    return [{
      source: '/:path*',
      headers: [
        { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'" },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
        { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
      ],
    }];
  },
};

export default nextConfig;
