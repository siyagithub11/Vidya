import type { NextConfig } from 'next';

const api = process.env.API_URL ?? 'http://localhost:4000';

const config: NextConfig = {
  devIndicators: false,
  // Browser calls /api/... on the web origin; Next forwards to the API.
  // Same origin means the login cookie just works, no CORS.
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${api}/api/:path*` }];
  },
};
export default config;
