// 신생공 아카이브의 "자료"만 가져오기: data/archive.json (+ --real이면 로컬 확인용 still·orb).
// 코드(index.html, app.js, warp.js, audio.js)·geo·fonts는 이제 public/newborn-space-archive/ 가 기준이라 이 스크립트는 건드리지 않음.
//
//   node scripts/import-newborn-space-archive.mjs            기본(테스트 자료): 위치·시각 정보는 원본 그대로, still·orb·audio·video 주소만 test/ 의 합성 자료로. dev에 올리는 판.
//   node scripts/import-newborn-space-archive.mjs --real     로컬 확인 전용: still·orb(+atlas)는 원본의 가린 판을 APFS 복제로 가져오고 archive.json도 그 주소로.
//                                                            audio·video는 계속 test/ (media는 안 가져옴). 확인 뒤 커밋 전에 기본 모드로 다시 실행해 archive.json을 되돌릴 것.
//
// 얼굴이 있는 still/orb 폴더는 .gitignore에 막혀 있어야 하고, 막혀 있지 않으면 아무것도 하지 않고 중단함. 대상 폴더가 비어 있지 않아도 중단(덮어쓰지 않음).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DEST = join(REPO, 'public/newborn-space-archive');
const REAL = process.argv.includes('--real');
const SOURCE = resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) || '/Users/easyone/Desktop/02_Artist Projects/2027_전시_사도섬 은하예술제/02_Production/newborn_archive/web');
const fail = (msg) => { console.error(`✗ ${msg}`); process.exit(1); };

if (REAL) for (const d of ['still', 'orb']) {
  try { execFileSync('git', ['-C', REPO, 'check-ignore', '-q', `public/newborn-space-archive/${d}/x`]); }
  catch { fail(`public/newborn-space-archive/${d}/ 가 .gitignore에 없음: 중단`); }
}
const src = JSON.parse(readFileSync(join(SOURCE, 'data/archive.json'), 'utf8'));
if (!Array.isArray(src.items) || !src.atlas) fail('원본 data/archive.json 구조가 바뀜(items, atlas)');
if (!existsSync(join(DEST, 'test/still.jpg'))) fail('test/ 자료가 없음: node scripts/make-newborn-test-assets.mjs');

let cloned = 0;
if (REAL) {
  // archive.json에 적힌 이름만 (iCloud 충돌 사본 "이름 2.jpg" 등은 제외)
  const names = [...new Set([...src.items.flatMap((x) => [x.still, x.orb]), src.atlas.src])];
  for (const n of names) if (!existsSync(join(SOURCE, n))) fail(`원본에 ${n} 없음`);
  for (const d of ['still', 'orb']) {
    const dir = join(DEST, d);
    if (existsSync(dir) && readdirSync(dir).length) fail(`${dir} 가 비어 있지 않음. 옛 사본을 먼저 치울 것(덮어쓰지 않음)`);
    mkdirSync(dir, { recursive: true });
  }
  for (const n of names) {
    execFileSync('cp', ['-c', join(SOURCE, n), join(DEST, n)]);
    execFileSync('cmp', ['-s', join(SOURCE, n), join(DEST, n)]); // 바이트까지 같은지 (다르면 예외로 중단)
    cloned++;
  }
}

for (const x of src.items) {
  if (!REAL) { x.still = 'test/still.jpg'; x.orb = 'test/orb.jpg'; }
  x.audio = x.audio ? 'audio.flac' : x.audio; // media는 test/ 기준(app.js의 MEDIA_BASE)
  x.video = x.video ? 'video.mp4' : x.video;
}
if (!REAL) src.atlas.src = 'test/atlas.jpg';
writeFileSync(join(DEST, 'data/archive.json'), JSON.stringify(src));

console.log(`✓ data/archive.json (${src.items.length}개) ← ${SOURCE}`);
console.log(REAL ? `  모드 --real(로컬 전용): still·orb ${cloned}개 복제·바이트 비교 통과. 커밋 전에 기본 모드로 다시 실행해 archive.json을 되돌릴 것` : '  모드 테스트 자료: still·orb·audio·video 주소 모두 test/');
