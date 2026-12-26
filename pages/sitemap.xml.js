// sitemap.xml: 고정 페이지 + 공개 상세 페이지 전부 (사이트에 나오는 것만: 프로젝트(etc 제외)·작품·전시·읽을 수 있는 글)
import { getSite } from '../lib/data.js';
import { SITE } from '../lib/seo.js';

export const config = { maxDuration: 60 };

const FIXED = ['/', '/works', '/archive', '/cv', '/contact', '/newborn-space-archive'];
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export async function getServerSideProps({ res }) {
  const site = await getSite();
  const detail = (base, list) => list.map((x) => `${base}/${encodeURIComponent(x.slug)}`);
  const paths = [
    ...FIXED,
    ...detail('/projects', site.projects.filter((p) => !p.etc)),
    ...detail('/works', site.artworks),
    ...detail('/exhibitions', site.exhibitions),
    ...detail('/archive', site.texts.filter((t) => t.readable)),
  ];
  // lastmod는 노션의 수정 시각을 읽어 오지 않으므로 넣지 않음 (틀린 값보다 없는 편이 나음)
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths.map((p) => `  <url><loc>${esc(p === '/' ? SITE : SITE + p)}</loc></url>`).join('\n')}\n</urlset>\n`;
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
  res.write(xml);
  res.end();
  return { props: {} };
}

export default function Sitemap() {
  return null;
}
