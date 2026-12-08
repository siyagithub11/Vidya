import path from 'node:path';
import type { NextConfig } from 'next';

// The school's public website. It reads the school database directly (no API needed),
// so it can run on its own (e.g. Vercel) while staff use apps/web.
const config: NextConfig = {
  devIndicators: false,
  poweredByHeader: false,
  // Monorepo: let the build include files from packages/ (and the Prisma engine) when it packs the server.
  outputFileTracingRoot: path.join(__dirname, '../..'),
  serverExternalPackages: ['@prisma/client', '.prisma/client'],
  // pnpm keeps the generated Prisma client (and its query engine file) outside the import graph: copy it in.
  outputFileTracingIncludes: {
    '/**': [
      '../../node_modules/.pnpm/@prisma+client@*/node_modules/.prisma/client/**/*',
      '../../node_modules/.pnpm/@prisma+client@*/node_modules/@prisma/client/**/*',
    ],
  },
  ...(process.env.SITE_STANDALONE ? { output: 'standalone' as const } : {}),
};
export default config;
