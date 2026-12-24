/** @type {import('next').NextConfig} */
module.exports = {
  reactStrictMode: true,
  // 빌드 때 페이지 생성 워커를 하나로: 노션 데이터를 한 번만 읽어 모든 페이지가 같이 씀 (여러 워커 = 429)
  experimental: { cpus: 1, workerThreads: false },
  staticPageGenerationTimeout: 300,
  // 운영이 아닌 호스트(dev.dul-works.com, *.vercel.app 미리보기)는 검색에 안 나오게: 페이지가 정적이라 호스트별 meta는 못 넣고 응답 헤더로
  // (같은 호스트 목록은 lib/seo.js의 PROD_HOSTS 밖. robots.txt도 Disallow)
  async headers() {
    const noindex = [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }];
    return [
      { source: '/:path*', has: [{ type: 'host', value: 'dev.dul-works.com' }], headers: noindex },
      { source: '/:path*', has: [{ type: 'host', value: '(.*)\\.vercel\\.app' }], headers: noindex },
    ];
  },
  // 예전 주소 → 새 주소
  async redirects() {
    return [
      { source: '/work', destination: '/works', permanent: true },
      { source: '/work/:slug', destination: '/works/:slug', permanent: true }, // 이름 기반 예전 slug는 /works/[slug]가 다시 넘김
      { source: '/project/:slug', destination: '/projects/:slug', permanent: true },
      { source: '/projects', destination: '/works', permanent: true },
      { source: '/exhibition/:slug/related/:related', destination: '/archive', permanent: true },
      { source: '/texts', destination: '/archive', permanent: true },
      { source: '/texts/:slug', destination: '/archive/:slug', permanent: true },
      { source: '/exhibition/:slug', destination: '/exhibitions/:slug', permanent: true },
      { source: '/exhibitions', destination: '/works?group=exhibition', permanent: true },
      { source: '/exhibition', destination: '/works?group=exhibition', permanent: true },
      { source: '/timeline', destination: '/works?group=year', permanent: true },
      { source: '/studio-edul', destination: 'https://studio-edul.com', permanent: true },
    ];
  },
};
