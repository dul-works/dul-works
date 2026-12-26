// 검색 노출 규칙 확인: npm run check:seo
import assert from 'node:assert/strict';
import { canonicalUrl, isProdHost, archiveLinkable, ARCHIVE_PUBLIC, SITE } from './seo.js';

assert.equal(canonicalUrl('/'), SITE);
assert.equal(canonicalUrl('/cv?x=1#a'), `${SITE}/cv`);
assert.equal(canonicalUrl('/works/한글-slug'), `${SITE}/works/%ED%95%9C%EA%B8%80-slug`);
assert.equal(canonicalUrl('/works/%ED%95%9C%EA%B8%80-slug'), `${SITE}/works/%ED%95%9C%EA%B8%80-slug`); // 이미 인코딩돼도 한 번만
assert.equal(canonicalUrl('/works/100%'), `${SITE}/works/100%`); // 깨진 인코딩도 죽지 않음
for (const h of ['www.dul-works.com', 'dul-works.com', 'WWW.dul-works.com:443']) assert.equal(isProdHost(h), true, h);
for (const h of ['dev.dul-works.com', 'dul-works-git-dev.vercel.app', 'localhost:3000', '', undefined]) assert.equal(isProdHost(h), false, String(h));
// 아카이브 링크: 공개 스위치가 꺼져 있으면 운영(VERCEL_ENV=production)·확실치 않은 환경은 링크 없음, dev 미리보기·로컬 개발만 있음. 켜져 있으면 어디서나 있음
const link = (env) => { const o = { ...process.env }; for (const k of ['VERCEL_ENV', 'NODE_ENV']) delete process.env[k]; Object.assign(process.env, env); const r = archiveLinkable(); process.env = o; return r; };
if (ARCHIVE_PUBLIC) { assert.equal(link({ VERCEL_ENV: 'production', NODE_ENV: 'production' }), true); assert.equal(link({}), true); }
else {
assert.equal(link({ VERCEL_ENV: 'production', NODE_ENV: 'production' }), false);
assert.equal(link({ NODE_ENV: 'production' }), false);
assert.equal(link({}), false);
assert.equal(link({ VERCEL_ENV: 'preview', NODE_ENV: 'production' }), true);
assert.equal(link({ NODE_ENV: 'development' }), true);
assert.equal(link({ VERCEL_ENV: 'production', NODE_ENV: 'development' }), false); // Vercel이 환경을 알려 주면 그 값이 우선
}
console.log('seo checks ok');
