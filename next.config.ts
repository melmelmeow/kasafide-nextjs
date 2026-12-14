import { withPayload } from '@payloadcms/next/withPayload'
import type { NextConfig } from 'next'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(__filename)

const nextConfig: NextConfig = {
  webpack: (webpackConfig) => {
    webpackConfig.resolve.extensionAlias = {
      '.cjs': ['.cts', '.cjs'],
      '.js': ['.ts', '.tsx', '.js', '.jsx'],
      '.mjs': ['.mts', '.mjs'],
    }

    return webpackConfig
  },
  turbopack: {
    root: path.resolve(dirname),
  },
  // Conditionally disable standalone output when building on Netlify
  ...(process.env.NETLIFY ? {} : { output: 'standalone' }),
  images: {
    loader: 'custom',
    loaderFile: './payload-image-loader.ts',
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  enablePrerenderSourceMaps: false,
  // Don't advertise the stack ("X-Powered-By: Next.js, Payload") to scanners and attackers.
  poweredByHeader: false,
  experimental: {
    cpus: 2,
    optimizePackageImports: ['lucide-react', 'framer-motion'],
    // Kasafide runs behind the Hostinger reverse proxy: browsers send
    // Origin https://kasafide.com while Next sees the internal Host header,
    // which made every Server Action fail live ("Invalid Server Actions
    // request") while the same forms worked locally. Allow the public hosts.
    serverActions: {
      allowedOrigins: ['kasafide.com', 'www.kasafide.com', '*.kasafide.com', 'localhost:3000'],
    },
  },
  env: {
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000',
  },
  // Signed-in pages must never be stored by the browser or a CDN: after logout, opening a
  // copied portal link has to reach the server (which sends it to sign-in), not a saved copy.
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
          {
            key: 'Content-Security-Policy',
            value:
              "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://maps.googleapis.com https://*.googleapis.com https://plausible.io https://www.googletagmanager.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: blob: https:; font-src 'self' data: https://fonts.gstatic.com; connect-src 'self' https: wss:; frame-src 'self' https:; object-src 'none'; base-uri 'self'; frame-ancestors 'self'",
          },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          // Only Kasafide itself may use the camera (ID-verification selfie) and location
          // (map pin picker); everything else is off.
          {
            key: 'Permissions-Policy',
            value: 'camera=(self), geolocation=(self), microphone=(), payment=(), usb=(), browsing-topics=()',
          },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
        ],
      },
      {
        source: '/module/:path*',
        headers: [{ key: 'Cache-Control', value: 'private, no-store, max-age=0, must-revalidate' }],
      },
    ]
  },
}

export default withPayload(nextConfig, { devBundleServerPackages: false })
