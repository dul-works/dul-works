// 3D 뷰어가 PLY를 읽는 길: R2에 CORS 설정이 없어 같은 주소(/r2/…)로 넘겨 줌 (.ply만).
// next.config의 rewrites는 모든 페이지의 첫 화면 JS를 약 5kB 늘려서 쓰지 않음
import { NextResponse } from 'next/server';

export const config = { matcher: '/r2/:path*' };

export function middleware(req) {
  const base = process.env.R2_PUBLIC_URL?.replace(/\/$/, '');
  const path = req.nextUrl.pathname.slice('/r2'.length);
  if (!base || !/\.ply$/i.test(path)) return new NextResponse(null, { status: 404 });
  return NextResponse.rewrite(`${base}${path}`);
}
