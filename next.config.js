const withNextIntl = require('next-intl/plugin')('./src/i18n/request.ts');
const { withSentryConfig } = require('@sentry/nextjs/config');

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Loading every dashboard route blocks the first public request on a cold start.
  experimental: { preloadEntriesOnStart: false },
  // Allow isolated local QA/build output while another preview is running.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  // PDFKit reads built-in font metrics relative to its installed module.
  serverExternalPackages: ['pdfkit', 'sharp', '@pdf-lib/fontkit', 'tesseract.js', '@napi-rs/canvas'],
  outputFileTracingIncludes: {
    '/api/agreements/upload': ['./node_modules/tesseract.js/src/**/*.js','./node_modules/tesseract.js-core/*.wasm.js','./node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz','./node_modules/pdfjs-dist/legacy/build/pdf*.mjs'],
    '/api/agreements/**': ['./node_modules/@fontsource/noto-sans/files/noto-sans-latin*-400-normal.woff', './node_modules/@fontsource/dancing-script/files/dancing-script-latin-400-normal.woff'],
  },
  eslint: { ignoreDuringBuilds: false },
  images: {
    unoptimized: true,
    remotePatterns: [
      { protocol: 'https', hostname: 'res.cloudinary.com' },
      { protocol: 'https', hostname: 'images.clerk.dev' },
      { protocol: 'https', hostname: 'img.clerk.com' },
      { protocol: 'https', hostname: 'lh3.googleusercontent.com' },
      { protocol: 'https', hostname: 'picsum.photos' },
    ],
  },
  output: 'standalone',
  async redirects() {
    return [
      { source: '/shortlet', destination: '/listings?listingType=short_let', permanent: false },
      { source: '/shortlet/:path*', destination: '/listings?listingType=short_let', permanent: false },
      { source: '/investment', destination: '/compare', permanent: false },
      { source: '/find-my-agent', destination: '/find-agent', permanent: false },
      { source: '/find-my-agent/:path*', destination: '/find-agent/:path*', permanent: false },
      { source: '/find-an-agent', destination: '/find-agent', permanent: false },
      { source: '/find-an-agent/:path*', destination: '/find-agent/:path*', permanent: false },
    ];
  },
};

module.exports = withSentryConfig(withNextIntl(nextConfig), {
  silent: true,
  disableLogger: true,
});
