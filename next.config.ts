import type { NextConfig } from 'next';

// `standalone` builds a self-contained server for the Docker image; Vercel ignores it.
const nextConfig: NextConfig = {
  output: 'standalone',
  poweredByHeader: false,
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
