/** @type {import('next').NextConfig} */
// const nextConfig = {}

// module.exports = nextConfig
const path = require('path');

module.exports = {
  compiler: {
    styledComponents: {
      displayName: false,
    },
  },
  env: {
    BASE_URL: process.env.BASE_URL,
    // 프론트 Nginx 가 /backend/ 요청을 백 서버(4000)로 넘겨준다 (HTTPS 적용)
    NEXT_PUBLIC_API_KEY: 'https://jisu-dev.duckdns.org/backend',
  },
  reactStrictMode: true,
  typescript: {
    // !! WARN !!
    // Dangerously allow production builds to successfully complete even if
    // your project has type errors.
    // !! WARN !!
    ignoreBuildErrors: true,
  },
  images: {
    remotePatterns: [
      // HTTPS 도메인 (프론트 Nginx → 백 서버)
      {
        protocol: 'https',
        hostname: 'jisu-dev.duckdns.org',
        pathname: '/backend/uploads/**',
      },
      {
        protocol: 'https',
        hostname: 'jisu-dev.duckdns.org',
        pathname: '/backend/crawled_images/**',
      },
      {
        protocol: 'http',
        hostname: 'localhost',
        port: '4000',
        pathname: '/uploads/**',
      },
      {
        protocol: 'http',
        hostname: 'localhost',
        port: '4000',
        pathname: '/crawled_images/**',
      },
      {
        protocol: 'http',
        hostname: '158.180.78.245',
        port: '4000',
        pathname: '/uploads/**',
      },
      {
        protocol: 'http',
        hostname: '158.180.78.245',
        port: '4000',
        pathname: '/crawled_images/**',
      },
      {
        protocol: 'http',
        hostname: '127.0.0.1',
        port: '4000',
        pathname: '/uploads/**',
      },
      {
        protocol: 'http',
        hostname: '127.0.0.1',
        port: '4000',
        pathname: '/crawled_images/**',
      },
    ],
  },
  // async rewrites() {
  //   return [

  //     {
  //       source: "/:path*",
  //       destination: "http://158.180.78.245:4000/:path*",
  //     },

  //   ];
  // },
};
