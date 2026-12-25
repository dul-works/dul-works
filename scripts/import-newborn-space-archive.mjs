// 신생공 아카이브(정적 웹)를 public/newborn-space-archive/ 로 가져오기: 복사 + 사이트용 수정 3곳을 한 번에.
// 원본이 바뀔 때마다 다시 실행: node scripts/import-newborn-space-archive.mjs [--real] [원본 web 폴더]
// 기본(테스트 자료): archive.json의 위치 정보는 그대로, still·orb·audio·video 주소만 public/newborn-space-archive/test/ 의 합성 자료로 바꿈
//   (소리가 비어 있는 자리는 비운 채로, 영상이 있던 자리에만 영상 연결). 얼굴 폴더는 가져오지 않음 → git·dev에 올려도 안전.
// --real(로컬 확인 전용): 실제 still·orb·media를 APFS 복제로 가져옴. 가린 판이 오기 전에는 dev·git·R2에 올리지 않음.
// 원본은 읽기만 함. 고칠 자리를 못 찾으면 조용히 넘어가지 않고 실패함(원본 구조가 바뀐 것이니 이 스크립트를 고칠 것).
//
// 얼굴 자료: still/, orb/, media/ 에는 가리지 않은 얼굴이 있어 .gitignore에 막혀 있어야 복사함(막혀 있지 않으면 아무것도 복사하기 전에 중단).
// 이 세 폴더는 로컬 확인용 APFS 복제(cp -c)로만 둠. git·dev·R2에 올리지 않음.
import { execFileSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DEST = join(REPO, 'public/newborn-space-archive');
const REAL = process.argv.includes('--real');
const SOURCE = resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) || '/Users/easyone/Desktop/02_Artist Projects/2027_전시_사도섬 은하예술제/02_Production/newborn_archive/web');
const BASE_HREF = '/newborn-space-archive/';

const PRIVATE_DIRS = ['still', 'orb', 'media']; // 가리지 않은 얼굴
const CODE_FILES = ['index.html', 'app.js', 'warp.js', 'audio.js']; // tune.js, places_en.csv, test.html은 안 가져옴
const SMALL_DIRS = ['data', 'geo', 'fonts'];

const fail = (msg) => {
  console.error(`✗ ${msg}`);
  process.exit(1);
};

// 1) 안전 확인 먼저: 얼굴 폴더가 git 무시 대상인지 (복사 전에)
for (const d of PRIVATE_DIRS) {
  try {
    execFileSync('git', ['-C', REPO, 'check-ignore', '-q', `public/newborn-space-archive/${d}/x`]);
  } catch {
    fail(`public/newborn-space-archive/${d}/ 가 .gitignore에 없음. 얼굴 자료가 git에 올라갈 수 있어 아무것도 복사하지 않고 중단`);
  }
}

// 2) 원본 확인
for (const f of [...CODE_FILES, ...SMALL_DIRS]) if (!existsSync(join(SOURCE, f))) fail(`원본에 ${f} 없음: ${SOURCE}`);

// 3) 복사 + 수정
mkdirSync(DEST, { recursive: true });
const patched = [];
const edit = (file, fn) => {
  const p = join(DEST, file);
  const before = readFileSync(join(SOURCE, file), 'utf8');
  const after = fn(before);
  if (after === before) fail(`${file}: 수정이 아무것도 바꾸지 못함`);
  writeFileSync(p, after);
};
// app.js 안의 한 줄을 정확히 한 곳에서 바꿈 (edit()은 원본을 다시 읽으므로 이미 쓴 결과에 덧씌우는 용도)
const edit2 = (file, from, to) => {
  const p = join(DEST, file), s = readFileSync(p, 'utf8');
  once(s, from, from, file);
  writeFileSync(p, s.replace(from, to));
};
const once = (src, needle, label, file) => {
  const n = src.split(needle).length - 1;
  if (n !== 1) fail(`${file}: '${label}' 자리를 ${n}곳 찾음(1곳이어야 함). 원본 구조가 바뀜`);
};

for (const f of ['warp.js', 'audio.js']) copyFileSync(join(SOURCE, f), join(DEST, f));

// index.html: 주소에 끝 슬래시가 없어도 상대 경로가 맞도록 <base>
edit('index.html', (s) => {
  if (/<base[\s>]/i.test(s)) fail('index.html: 이미 <base>가 있음');
  const meta = '<meta charset="utf-8">';
  once(s, meta, meta, 'index.html');
  return s.replace(meta, `${meta}\n<base href="${BASE_HREF}">`);
});
patched.push('index.html: <base href>');

edit('app.js', (s) => {
  // 영상·소리 주소: location.href 기준이면 /newborn-space-archive(슬래시 없음)에서 /media/ 로 샘. <base> 기준으로
  const media = 'new URL(MEDIA_BASE, location.href)';
  once(s, media, media, 'app.js');
  s = s.replace(media, 'new URL(MEDIA_BASE, document.baseURI)');
  // 값 조절 패널(?tune) 불러오는 줄 빼기 (tune.js는 안 가져옴)
  const lines = s.split('\n');
  const hits = lines.map((l, i) => (l.includes("has('tune')") ? i : -1)).filter((i) => i >= 0);
  if (hits.length !== 1) fail(`app.js: has('tune') 줄을 ${hits.length}곳 찾음(1곳이어야 함). 원본 구조가 바뀜`);
  const i = hits[0];
  lines.splice(/tuning panel/i.test(lines[i - 1] || '') ? i - 1 : i, /tuning panel/i.test(lines[i - 1] || '') ? 2 : 1);
  return lines.join('\n');
});
patched.push('app.js: media() 기준 주소를 document.baseURI로, has(\'tune\') 줄 삭제');

// 따옴표 안의 'tune.js'(실제로 불러오는 코드)만 막음. 주석의 언급은 그대로 둠
for (const f of CODE_FILES) if (/['"`][^'"`\n]*tune\.js['"`]/.test(readFileSync(join(DEST, f), 'utf8'))) fail(`${f}에 tune.js 불러오기가 남음`);

for (const d of SMALL_DIRS) cpSync(join(SOURCE, d), join(DEST, d), { recursive: true });

if (!REAL) {
  if (!existsSync(join(DEST, 'test/still.jpg'))) fail('test/ 자료가 없음: node scripts/make-newborn-test-assets.mjs');
  // 영상·소리 주소의 기준 폴더를 test/ 로
  edit2('app.js', "const MEDIA_BASE = 'media/';", "const MEDIA_BASE = 'test/';");
  const p = join(DEST, 'data/archive.json');
  const j = JSON.parse(readFileSync(p, 'utf8'));
  if (!Array.isArray(j.items) || !j.atlas) fail('data/archive.json 구조가 바뀜(items, atlas)');
  for (const x of j.items) {
    x.still = 'test/still.jpg'; x.orb = 'test/orb.jpg';
    x.audio = x.audio ? 'audio.flac' : x.audio; x.video = x.video ? 'video.mp4' : x.video;
  }
  j.atlas.src = 'test/atlas.jpg';
  writeFileSync(p, JSON.stringify(j));
  patched.push('archive.json: still·orb·atlas·audio·video를 test/ 자료로 (위치 정보 그대로), MEDIA_BASE=test/');
}

// 얼굴 자료는 --real일 때만, APFS 복제로 (디스크를 거의 안 씀)
const cloned = [];
for (const d of REAL ? PRIVATE_DIRS : []) {
  if (!existsSync(join(SOURCE, d))) continue;
  mkdirSync(join(DEST, d), { recursive: true });
  execFileSync('cp', ['-Rc', `${join(SOURCE, d)}/.`, `${join(DEST, d)}/`]);
  cloned.push(d);
}

console.log(`✓ ${SOURCE}\n  → ${DEST}`);
for (const p of patched) console.log(`  수정: ${p}`);
console.log(`  복사: ${[...CODE_FILES, ...SMALL_DIRS].join(', ')}`);
console.log(`  모드: ${REAL ? '--real (실제 자료, 로컬 전용)' : '테스트 자료'} / 로컬 복제(git 무시): ${cloned.join(', ') || '없음'}`);
