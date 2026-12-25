// 신생공 아카이브의 data/archive.json만 원본에서 가져오기. 코드·geo·fonts는 public/newborn-space-archive/ 가 기준이라 건드리지 않음.
//   node scripts/import-newborn-space-archive.mjs          위치·시각 정보와 가린 still·orb·atlas 이름은 원본 그대로(dev에선 /newborn-space-archive/(still|orb)/… 를
//                                                          middleware가 R2로 넘김: scripts/upload-newborn-space-archive.mjs 로 올려 둠). audio·video는 test/ 의 합성 자료.
//   node scripts/import-newborn-space-archive.mjs --test   still·orb·atlas도 test/ 의 합성 자료로(얼굴 그림이 전혀 없는 판)
// 실제 소리·영상(media)은 아직 올리지 않으므로 audio·video는 항상 test/ 입니다.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const DEST = join(resolve(dirname(fileURLToPath(import.meta.url)), '..'), 'public/newborn-space-archive');
const TEST = process.argv.includes('--test');
const SOURCE = resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) || '/Users/easyone/Desktop/02_Artist Projects/2027_전시_사도섬 은하예술제/02_Production/newborn_archive/web');
const fail = (m) => { console.error(`✗ ${m}`); process.exit(1); };

const src = JSON.parse(readFileSync(join(SOURCE, 'data/archive.json'), 'utf8'));
if (!Array.isArray(src.items) || !src.atlas) fail('원본 data/archive.json 구조가 바뀜(items, atlas)');
if (!existsSync(join(DEST, 'test/still.jpg'))) fail('test/ 자료가 없음: node scripts/make-newborn-test-assets.mjs');
for (const x of src.items) {
  if (TEST) { x.still = 'test/still.jpg'; x.orb = 'test/orb.jpg'; }
  x.audio = x.audio ? 'audio.flac' : x.audio; // media는 test/ 기준(app.js의 MEDIA_BASE)
  x.video = x.video ? 'video.mp4' : x.video;
}
if (TEST) src.atlas.src = 'test/atlas.jpg';
writeFileSync(join(DEST, 'data/archive.json'), JSON.stringify(src));
console.log(`✓ data/archive.json (${src.items.length}개) ← ${SOURCE} · ${TEST ? '그림도 test/' : '그림은 원본 이름(R2), audio·video는 test/'}`);
