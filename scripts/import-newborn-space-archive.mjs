// 신생공 아카이브의 data/archive.json만 원본에서 가져오기. 코드·geo·fonts는 public/newborn-space-archive/ 가 기준이라 건드리지 않음.
//   node scripts/import-newborn-space-archive.mjs          위치·시각 정보와 가린 still·orb·atlas 이름은 원본 그대로(dev에선 /newborn-space-archive/(still|orb)/… 를
//                                                          middleware가 R2로 넘김: scripts/upload-newborn-space-archive.mjs 로 올려 둠). audio·video는 test/ 의 합성 자료.
//   node scripts/import-newborn-space-archive.mjs --test   still·orb·atlas도 test/ 의 합성 자료로(얼굴 그림이 전혀 없는 판)
//   --real-media                                           audio·video도 원본의 실제 이름으로. app.js의 MEDIA_BASE가 실제 media 주소(R2)를 가리키고 업로드가 끝난 뒤에만 쓸 것.
//   --real-audio                                           audio만 실제 이름(?v=md5)으로, video는 전부 null(실제 영상은 아직 승인·업로드 전). 소리 업로드 뒤에 쓸 것.
//   --real-audio --videos=<목록>                           목록(한 줄에 "<take>.mp4 크기 md5")의 영상만 "<take>.mp4?v=<md5 앞 8자리>"로 연결(영상 파일은 읽지 않음). 목록에 없는 take는 video null. R2 업로드가 끝난 뒤에 쓸 것.
// 기본은 audio·video가 test/ 의 합성 자료입니다(실제 소리·영상은 아직 올리지 않음).
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const DEST = join(resolve(dirname(fileURLToPath(import.meta.url)), '..'), 'public/newborn-space-archive');
const TEST = process.argv.includes('--test');
const REAL_MEDIA = process.argv.includes('--real-media');
const REAL_AUDIO = process.argv.includes('--real-audio');
if (REAL_MEDIA && REAL_AUDIO) { console.error('✗ --real-media와 --real-audio는 같이 못 씀'); process.exit(1); }
if (TEST && REAL_MEDIA) { console.error('✗ --test와 --real-media는 같이 못 씀'); process.exit(1); }
const SOURCE = resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) || '/Users/easyone/Desktop/02_Artist Projects/2027_전시_사도섬 은하예술제/02_Production/newborn_archive/web');
const VIDEOS = process.argv.find((a) => a.startsWith('--videos='))?.slice(9);
const fail = (m) => { console.error(`✗ ${m}`); process.exit(1); };

const src = JSON.parse(readFileSync(join(SOURCE, 'data/archive.json'), 'utf8'));
if (!Array.isArray(src.items) || !src.atlas) fail('원본 data/archive.json 구조가 바뀜(items, atlas)');
if (!existsSync(join(DEST, 'test/still.jpg'))) fail('test/ 자료가 없음: node scripts/make-newborn-test-assets.mjs');
// --real-media: 이름 뒤에 ?v=<파일 md5 앞 8자리>. R2 키는 그대로, 같은 이름을 교체하면 주소가 달라져 Cloudflare·브라우저 캐시의 옛 판을 안 씀.
const ver = (n) => { if (!n) return n; const p = join(SOURCE, 'media', n); if (!existsSync(p)) fail(`원본 media에 없음: ${n}`); return `${n}?v=${createHash('md5').update(readFileSync(p)).digest('hex').slice(0, 8)}`; };
const vids = new Map(VIDEOS ? readFileSync(VIDEOS, 'utf8').split('\n').filter(Boolean).map((l) => l.split(/\s+/)).map(([n, , md5]) => [n.replace(/\.mp4$/, ''), `${n}?v=${md5.slice(0, 8)}`]) : []);
if (VIDEOS && !REAL_AUDIO) fail('--videos는 --real-audio와 함께');
for (const t of vids.keys()) if (!src.items.some((x) => x.take === t)) fail(`목록의 영상에 해당하는 take가 없음: ${t}`);
const memo = new Map(); const v = (n) => (memo.has(n) ? memo.get(n) : (memo.set(n, ver(n)), memo.get(n))); // 영상은 개당 ~77MB라 한 번만 읽음(통째로 올리지만 한 번에 하나)
for (const x of src.items) {
  if (TEST) { x.still = 'test/still.jpg'; x.orb = 'test/orb.jpg'; }
  if (REAL_AUDIO) { x.audio = v(x.audio); x.video = vids.get(x.take) ?? null; } // 소리만 실제, 영상은 목록에 있는 것만(원본에 적힌 video는 쓰지 않음)
  else if (!REAL_MEDIA) { // media는 test/ 기준(app.js의 MEDIA_BASE)
    x.audio = x.audio ? 'audio.flac' : x.audio;
    x.video = x.video ? 'video.mp4' : x.video;
  } else { x.audio = v(x.audio); x.video = v(x.video); }
}
if (TEST) src.atlas.src = 'test/atlas.jpg';
writeFileSync(join(DEST, 'data/archive.json'), JSON.stringify(src));
console.log(`✓ data/archive.json (${src.items.length}개) ← ${SOURCE} · ${TEST ? '그림도 test/' : '그림은 원본 이름(R2)'}, audio·video ${REAL_MEDIA ? '원본 이름' : REAL_AUDIO ? `소리만 원본 이름, 영상 ${vids.size}개` : 'test/'}`);
