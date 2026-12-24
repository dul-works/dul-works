// 검색 노출 규칙 확인: npm run check:seo
import assert from 'node:assert/strict';
import { canonicalUrl, isProdHost, SITE } from './seo.js';

assert.equal(canonicalUrl('/'), SITE);
assert.equal(canonicalUrl('/cv?x=1#a'), `${SITE}/cv`);
assert.equal(canonicalUrl('/works/한글-slug'), `${SITE}/works/%ED%95%9C%EA%B8%80-slug`);
assert.equal(canonicalUrl('/works/%ED%95%9C%EA%B8%80-slug'), `${SITE}/works/%ED%95%9C%EA%B8%80-slug`); // 이미 인코딩돼도 한 번만
assert.equal(canonicalUrl('/works/100%'), `${SITE}/works/100%`); // 깨진 인코딩도 죽지 않음
for (const h of ['www.dul-works.com', 'dul-works.com', 'WWW.dul-works.com:443']) assert.equal(isProdHost(h), true, h);
for (const h of ['dev.dul-works.com', 'dul-works-git-dev.vercel.app', 'localhost:3000', '', undefined]) assert.equal(isProdHost(h), false, String(h));
console.log('seo checks ok');
