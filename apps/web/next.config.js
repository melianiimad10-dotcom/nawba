/** @type {import('next').NextConfig} */
const path = require('node:path');
const isPackageBuild = process.env.WOS_PACKAGE_BUILD === '1';

// Standalone files only. Pages get a stricter policy from middleware.ts.
const filePolicy = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

const nextConfig = {
  // Standalone workspace locks must not change the monorepo tracing boundary.
  outputFileTracingRoot: path.resolve(__dirname, '../..'),
  ...(process.env.WOS_WASMER_BUILD === '1' && { output: 'standalone' }),
  reactStrictMode: true,
  poweredByHeader: false,
  ...(isPackageBuild && {
    output: 'standalone',
    distDir: '.next-package',
  }),
  transpilePackages: ['@nawba/shared'],
  eslint: {
    ignoreDuringBuilds: true,
  },
  // In the box, Caddy sends /media to the video server. Without it, for
  // development only, Next.js can do the same.
  ...(process.env.MEDIA_DEV_ORIGIN && {
    async rewrites() {
      return [
        {
          source: '/media/:path*',
          destination: `${process.env.MEDIA_DEV_ORIGIN}/:path*`,
        },
      ];
    },
  }),
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(self), microphone=(), geolocation=()',
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
        ],
      },
      {
        source: '/:file(.*\\.html)',
        headers: [{ key: 'Content-Security-Policy', value: filePolicy }],
      },
      {
        source: '/api/:path*',
        headers: [{ key: 'Cache-Control', value: 'private, no-store' }],
      },
      {
        source: '/sw.js',
        headers: [
          {
            key: 'Cache-Control',
            value: 'no-cache, no-store, must-revalidate',
          },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
