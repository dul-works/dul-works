// 인터랙션 블록이 파일을 읽는 길: R2에 CORS 설정이 없어 같은 주소(/r2/…)로 넘겨 줌 (kinds.js의 확장자만).
// next.config의 rewrites는 모든 페이지의 첫 화면 JS를 약 5kB 늘려서 쓰지 않음
import { NextResponse } from 'next/server';
import { KINDS } from './lib/notion-kit/kinds.js';

const EXTENSIONS = Object.values(KINDS).flatMap((k) => k.extensions);

export const config = { matcher: '/r2/:path*' };

export function middleware(req) {
  const base = process.env.R2_PUBLIC_URL?.replace(/\/$/, '');
  const path = req.nextUrl.pathname.slice('/r2'.length);
  if (!base || !EXTENSIONS.includes(path.split('.').pop().toLowerCase())) return new NextResponse(null, { status: 404 });
  // .html은 이 주소를 직접 열어도 사이트와 분리된 고유 출처로만 실행 (iframe sandbox와 같은 제한)
  const headers = path.toLowerCase().endsWith('.html') ? { 'Content-Security-Policy': 'sandbox allow-scripts allow-downloads' } : undefined;
  return NextResponse.rewrite(`${base}${path}`, { headers });
}
