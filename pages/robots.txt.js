// robots.txt: 운영 호스트는 허용 + 사이트맵, 그 밖(dev.dul-works.com, *.vercel.app, 로컬)은 전부 막음
import { SITE, isProdHost } from '../lib/seo.js';

export async function getServerSideProps({ req, res }) {
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
  res.write(isProdHost(host) ? `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n` : 'User-agent: *\nDisallow: /\n');
  res.end();
  return { props: {} };
}

export default function Robots() {
  return null;
}
