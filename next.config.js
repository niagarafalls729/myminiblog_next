/** @type {import('next').NextConfig} */
module.exports = {
  env: {
    BASE_URL: process.env.BASE_URL,
    // 프론트 Nginx 가 /backend/ 요청을 백 서버(4000)로 넘겨준다 (HTTPS 적용)
    NEXT_PUBLIC_API_KEY: 'https://jisu-dev.duckdns.org/backend',
  },
  reactStrictMode: true,
  typescript: {
    // 타입 에러가 있으면 빌드를 멈춘다. (예전에는 true 로 에러를 무시했다)
    // npx tsc --noEmit 으로 미리 확인할 수 있다.
    ignoreBuildErrors: false,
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
};
