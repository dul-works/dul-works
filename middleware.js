// 인터랙션 블록이 파일을 읽는 길: R2에 CORS 설정이 없어 같은 주소(/r2/…)로 넘겨 줌 (kinds.js의 확장자만).
// next.config의 rewrites는 모든 페이지의 첫 화면 JS를 약 5kB 늘려서 쓰지 않음
import { NextResponse } from 'next/server';
import { KINDS } from './lib/notion-kit/kinds.js';
import { isProdHost, ARCHIVE_PUBLIC } from './lib/seo.js';

const EXTENSIONS = Object.values(KINDS).flatMap((k) => k.extensions);

// 신생공 아카이브(public/newborn-space-archive/): 아직 비공개. 운영 호스트(www·apex)에서는 그 아래 전부 404.
// 공개하려면 lib/seo.js의 ARCHIVE_PUBLIC을 true로 (그 한 곳). 주소는 끝 슬래시 없이 열리고, 안의 상대 경로는 index.html의 <base>가 맞춤
const ARCHIVE = '/newborn-space-archive';
const IMAGES_V = '20261226d'; // R2 그림 주소 끝의 버전(Cloudflare 캐시 우회). 그림을 바꾸면 이 값도 바꿔 배포

export const config = { matcher: ['/r2/:path*', '/newborn-space-archive', '/newborn-space-archive/:path*'] };

export function middleware(req) {
  const { pathname } = req.nextUrl;
  if (pathname === ARCHIVE || pathname.startsWith(`${ARCHIVE}/`)) {
    if (!ARCHIVE_PUBLIC && isProdHost(req.headers.get('x-forwarded-host') || req.headers.get('host'))) return new NextResponse(null, { status: 404 });
    // 가린 360 그림(still·orb·atlas)만 R2의 같은 키로 넘김. 소리·영상과 /r2/ 허용 확장자는 그대로. 위의 www 차단이 먼저 적용됨
    const img = /^\/newborn-space-archive\/(still|orb)\/([A-Za-z0-9_-]+)\.jpg$/.exec(pathname);
    if (img) {
      const r2 = process.env.R2_PUBLIC_URL?.replace(/\/$/, '');
      return r2 ? NextResponse.rewrite(`${r2}/newborn-space-archive/${img[1]}/${img[2]}.jpg?v=${IMAGES_V}`) : new NextResponse(null, { status: 404 });
    }
    const home = pathname === ARCHIVE || pathname === `${ARCHIVE}/`;
    return home ? NextResponse.rewrite(new URL(`${ARCHIVE}/index.html`, req.url)) : NextResponse.next();
  }
  const base = process.env.R2_PUBLIC_URL?.replace(/\/$/, '');
  const path = req.nextUrl.pathname.slice('/r2'.length);
  if (!base || !EXTENSIONS.includes(path.split('.').pop().toLowerCase())) return new NextResponse(null, { status: 404 });
  // .html은 이 주소를 직접 열어도 사이트와 분리된 고유 출처로만 실행 (iframe sandbox와 같은 제한)
  const headers = path.toLowerCase().endsWith('.html') ? { 'Content-Security-Policy': 'sandbox allow-scripts allow-downloads' } : undefined;
  return NextResponse.rewrite(`${base}${path}`, { headers });
}
