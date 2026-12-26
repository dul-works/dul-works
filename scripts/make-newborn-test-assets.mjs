// 신생공 아카이브 dev용 테스트 자료 생성: 실제 촬영본·녹음과 무관하게 전부 새로 그리고 합성함 (얼굴 없음).
// 실행: node scripts/make-newborn-test-assets.mjs [출력 폴더]   (기본 public/newborn-space-archive/test, ffmpeg 필요)
// 결과: still.jpg(360 그림 2:1) orb.jpg atlas.jpg audio.flac(4채널 AmbiX 30초) video.mp4(29.997초)
import sharp from 'sharp';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = resolve(process.argv[2] || join(dirname(fileURLToPath(import.meta.url)), '../public/newborn-space-archive/test'));
mkdirSync(OUT, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), 'nsa-test-'));
const ffmpeg = (...a) => execFileSync('ffmpeg', ['-y', '-v', 'error', ...a]);

// 가로 2:1 격자. 가운데가 정면(경도 0): FRONT 가운데, LEFT 1/4, RIGHT 3/4, BACK 양 끝, UP 위, DOWN 아래
function panorama(W, H, { bg, title, sec }) {
  const x = (lon) => ((lon + 180) / 360) * W, y = (lat) => ((90 - lat) / 180) * H;
  const f = H / 18, s = [];
  const t = (txt, px, py, size, fill = '#fff', anchor = 'middle') =>
    s.push(`<text x="${px}" y="${py}" font-family="Helvetica, Arial, sans-serif" font-weight="700" font-size="${size}" fill="${fill}" text-anchor="${anchor}" dominant-baseline="middle">${txt}</text>`);
  for (let lon = -180; lon <= 180; lon += 15) s.push(`<line x1="${x(lon)}" y1="0" x2="${x(lon)}" y2="${H}" stroke="#fff" stroke-opacity="${lon % 90 ? 0.25 : 0.7}" stroke-width="${lon % 90 ? 2 : 5}"/>`);
  for (let lat = -75; lat <= 75; lat += 15) s.push(`<line x1="0" y1="${y(lat)}" x2="${W}" y2="${y(lat)}" stroke="#fff" stroke-opacity="${lat ? 0.25 : 0.7}" stroke-width="${lat ? 2 : 5}"/>`);
  for (let lon = -150; lon <= 150; lon += 30) for (const lat of [-45, 45]) t(`${lon}°`, x(lon), y(lat) - f * 0.6, f * 0.55, '#ffd54a'), t(`${lat}°`, x(lon), y(lat) + f * 0.2, f * 0.45, '#9fe');
  t('FRONT', x(0), y(8), f * 2, '#ff6b6b'); t('LEFT', x(-90), y(8), f * 2, '#6bd6ff'); t('RIGHT', x(90), y(8), f * 2, '#8dff6b');
  t('BACK', x(-180), y(8), f * 2, '#ffb36b'); t('BACK', x(180), y(8), f * 2, '#ffb36b');
  t('UP', x(0), y(78), f * 1.6, '#fff'); t('DOWN', x(0), y(-78), f * 1.6, '#fff');
  for (const lon of [0, -90, 90, 180, -180]) t(title, x(lon), y(-20), f * 1.1, '#fff');
  if (sec != null) for (const lon of [0, -90, 90, 180, -180]) t(String(sec), x(lon), y(25), f * 2.6, '#fff');
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="${bg}"/>${s.join('')}</svg>`);
}

// 1) 360 그림
await sharp(panorama(3072, 1536, { bg: '#1c2b4a', title: 'TEST IMAGE' })).jpeg({ quality: 82 }).toFile(join(OUT, 'still.jpg'));

// 2) 구슬 그림(300x300)과 atlas(96px 칸 14x14): 같은 그림을 칸마다 반복
const orbSvg = (n) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${n}" height="${n}"><defs><radialGradient id="g" cx="35%" cy="30%"><stop offset="0" stop-color="#ffe9a8"/><stop offset="1" stop-color="#e26a3b"/></radialGradient></defs><rect width="${n}" height="${n}" fill="#1c2b4a"/><circle cx="${n / 2}" cy="${n / 2}" r="${n * 0.42}" fill="url(#g)"/><text x="${n / 2}" y="${n / 2}" font-family="Helvetica, Arial, sans-serif" font-weight="700" font-size="${n * 0.2}" fill="#1c2b4a" text-anchor="middle" dominant-baseline="middle">TEST</text></svg>`);
await sharp(orbSvg(300)).jpeg({ quality: 85 }).toFile(join(OUT, 'orb.jpg'));
const tile = await sharp(orbSvg(96)).png().toBuffer();
await sharp({ create: { width: 1344, height: 1344, channels: 3, background: '#1c2b4a' } })
  .composite(Array.from({ length: 196 }, (_, i) => ({ input: tile, left: (i % 14) * 96, top: Math.floor(i / 14) * 96 })))
  .jpeg({ quality: 85 }).toFile(join(OUT, 'atlas.jpg'));

// 3) 소리: AmbiX(ACN W,Y,Z,X / SN3D) 4채널 48kHz 30초. 정면(X=+1)에서 0.15초 440Hz 음이 1초마다
const beep = 'sin(2*PI*440*t)*0.5*sin(PI*min(1,mod(t,1)/0.15))*lt(mod(t,1),0.15)';
const e = beep.replaceAll(',', '\\,'); // 필터 문법에서 쉼표는 이스케이프
ffmpeg('-f', 'lavfi', '-i', `aevalsrc=${e}|0|0|${e}:s=48000:d=30`, '-c:a', 'flac', join(OUT, 'audio.flac'));

// 4) 영상: 1초마다 바뀌는 숫자 + 움직이는 표시. 29.997초(899프레임, 30000/1001fps) H.264
const dir = join(tmp, 'f'); mkdirSync(dir);
for (let i = 0; i < 30; i++) await sharp(panorama(1920, 960, { bg: '#3a1f4a', title: 'TEST VIDEO', sec: i })).png().toFile(join(dir, `f${String(i).padStart(2, '0')}.png`));
await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><circle cx="60" cy="60" r="56" fill="#ff3b3b" stroke="#fff" stroke-width="6"/></svg>')).png().toFile(join(tmp, 'dot.png'));
ffmpeg('-framerate', '1', '-i', join(dir, 'f%02d.png'), '-i', join(tmp, 'dot.png'),
  '-filter_complex', "[0]fps=30000/1001[b];[b][1]overlay=x='mod(t*320,W)-60':y='H/2-60+sin(t*2)*H*0.2',format=yuv420p",
  '-frames:v', '899', '-c:v', 'libx264', '-crf', '30', '-preset', 'slow', '-r', '30000/1001', '-movflags', '+faststart', '-an', join(OUT, 'video.mp4'));
rmSync(tmp, { recursive: true, force: true });
console.log('✓', OUT);
