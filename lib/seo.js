// 검색 노출 공통: 대표 주소(dul-works.com은 www로 리디렉트됨), 운영 호스트 판별, 정규 주소
export const SITE = 'https://www.dul-works.com';
export const PROD_HOSTS = ['www.dul-works.com', 'dul-works.com'];
export const DEFAULT_DESCRIPTION = 'dul (Lee Jiwon), new media artist based in Seoul. Works, exhibitions and archive.';

// 신생공 아카이브(/newborn-space-archive) 공개 스위치. 이 값 하나만 true로 바꾸면 www에서도 열리고 링크도 생김 (middleware와 목록 링크가 같이 씀)
export const ARCHIVE_PUBLIC = false;
/** 링크를 만들어도 되는 환경인가: 공개이거나, Vercel 미리보기(dev)이거나, 로컬 개발. 운영(www)·로컬 운영 빌드처럼 확실하지 않으면 false */
export const archiveLinkable = () => ARCHIVE_PUBLIC || (process.env.VERCEL_ENV ? process.env.VERCEL_ENV === 'preview' : process.env.NODE_ENV === 'development');

/** 요청 호스트가 운영인지 (dev.dul-works.com·*.vercel.app 등은 아님) */
export const isProdHost = (host) => PROD_HOSTS.includes(String(host || '').split(':')[0].toLowerCase());

/** 경로 → 대표 호스트의 정규 주소 (한글 slug는 인코딩, 쿼리·해시는 뺌) */
export function canonicalUrl(path) {
  const p = String(path || '/').split(/[?#]/)[0];
  let enc = p;
  try { enc = encodeURI(decodeURI(p)); } catch {}
  return enc === '/' ? SITE : `${SITE}${enc}`;
}
