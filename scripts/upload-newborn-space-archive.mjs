// 신생공 아카이브를 R2에 올림 (키 접두어 newborn-space-archive/).
//   ENV_DIR=<.env.local 이 있는 폴더> node scripts/upload-newborn-space-archive.mjs [--dry] [--only still/241214_001.jpg,orb/atlas.jpg] [원본 web 폴더]   가린 still·orb·atlas (기본)
//   ENV_DIR=… node scripts/upload-newborn-space-archive.mjs --media --dry|--only 240809_005.mp4,… [--newer-than 2026-12-26T03:00] 실제 영상·소리 (media/)
// - 원본 폴더에서 직접 올림(로컬 사본이나 백업이 아니라). archive.json에 적힌 이름만. 다시 실행해도 같은 파일은 건너뜀(ETag=md5 비교).
// - 파일은 한 개씩 스트림으로 읽고(md5도 스트림), 올린 뒤 이번 모드의 접두어(still/ orb/ 또는 media/)만 목록으로 대조. 다르면 실패. 다른 접두어는 건드리지 않음.
// - --media는 실제 소리·영상이라 목록과 합계를 먼저 출력하고, --only 나 --all-media 중 하나가 있어야만 올림. --newer-than 보다 오래된 파일(옛 시험판)은 건너뜀.
// - 비밀 키는 env에서 읽기만 하고 출력하지 않음.
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import nextEnv from '@next/env';
import { S3Client, PutObjectCommand, HeadObjectCommand, ListObjectsV2Command } from '@aws-sdk/client-s3';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
nextEnv.loadEnvConfig(process.env.ENV_DIR || REPO);
const DRY = process.argv.includes('--dry');
const MEDIA = process.argv.includes('--media');
const flag = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : undefined; };
const ONLY = flag('--only')?.split(',').filter(Boolean);
const NEWER = flag('--newer-than') ? new Date(flag('--newer-than')) : null;
const SOURCE = resolve(process.argv.slice(2).find((a, i, all) => !a.startsWith('--') && !['--only', '--newer-than'].includes(all[i - 1])) || '/Users/easyone/Desktop/02_Artist Projects/2027_전시_사도섬 은하예술제/02_Production/newborn_archive/web');
const PREFIX = 'newborn-space-archive/';
const fail = (m) => { console.error(`✗ ${m}`); process.exit(1); };

const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME } = process.env;
if (![R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME].every(Boolean)) fail('R2 환경변수가 없음(R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME)');
const s3 = new S3Client({ region: 'auto', endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY } });

const src = JSON.parse(readFileSync(join(SOURCE, 'data/archive.json'), 'utf8'));
const CT = { jpg: 'image/jpeg', mp4: 'video/mp4', flac: 'audio/flac' };
// 이번 모드의 대상(상대 경로): 이미지 = still·orb·atlas, --media = media/ 아래 audio·video
let names, scopes, pattern;
if (MEDIA) {
  names = [...new Set(src.items.flatMap((x) => [x.audio, x.video]).filter(Boolean).map((n) => n.split('?')[0]))].map((n) => 'media/' + n); // ?v=… 는 주소용이라 뗌
  scopes = [PREFIX + 'media/']; pattern = /^media\/[0-9]{6}_[0-9]{3}\.(mp4|flac)$/;
  if (ONLY) { const bad = ONLY.filter((n) => !names.includes('media/' + n)); if (bad.length) fail(`archive.json에 없는 이름: ${bad.join(', ')}`); names = names.filter((n) => ONLY.includes(n.slice(6))); }
} else {
  names = [...new Set([...src.items.flatMap((x) => [x.still, x.orb]), src.atlas.src])];
  scopes = [PREFIX + 'still/', PREFIX + 'orb/']; pattern = /^(still|orb)\/[A-Za-z0-9_-]+\.jpg$/;
  if (ONLY) { const bad = ONLY.filter((n) => !names.includes(n)); if (bad.length) fail(`archive.json에 없는 이름(still/…jpg, orb/…jpg 형식): ${bad.join(', ')}`); names = names.filter((n) => ONLY.includes(n)); }
}
for (const n of names) if (!pattern.test(n)) fail(`이름이 이상함: ${n}`);
const missing = names.filter((n) => !existsSync(join(SOURCE, n)));
const info = names.filter((n) => !missing.includes(n)).map((n) => { const st = statSync(join(SOURCE, n)); return { name: n, key: PREFIX + n, path: join(SOURCE, n), size: st.size, mtime: st.mtime, ext: n.split('.').pop() }; });
const old = NEWER ? info.filter((f) => f.mtime < NEWER) : [];
const files = info.filter((f) => !old.includes(f));
const total = files.reduce((s, f) => s + f.size, 0);
const GB = (b) => (b / 1e9).toFixed(2) + 'GB';
console.log(`${MEDIA ? 'media' : '이미지'}: 대상 ${files.length}개, ${GB(total)}${DRY ? ' (dry: 올리지 않음)' : ''}`);
if (MEDIA) {
  for (const ext of ['mp4', 'flac']) { const g = files.filter((f) => f.ext === ext); console.log(`  ${ext}: ${g.length}개, ${GB(g.reduce((s, f) => s + f.size, 0))}`); }
  for (const f of files.filter((f) => f.ext === 'mp4')) console.log(`    ${f.name.slice(6)}  ${(f.size / 1e6).toFixed(0)}MB  ${f.mtime.toISOString().slice(0, 16)}`);
  if (old.length) console.log(`  건너뜀(--newer-than 보다 오래됨): ${old.length}개 (mp4: ${old.filter((f) => f.ext === 'mp4').map((f) => f.name.slice(6)).join(', ') || '없음'})`);
}
if (missing.length) console.log(`  원본에 없는 파일 ${missing.length}개: ${missing.slice(0, 8).join(', ')}`);
if (missing.length) fail('원본에 없는 파일이 있어 중단');
if (DRY) process.exit(0);
if (MEDIA && !ONLY && !process.argv.includes('--all-media')) fail('--media는 --only <이름,이름> 또는 --all-media 가 있어야 올림(먼저 --dry로 목록 확인)');

const md5File = (p) => new Promise((res, rej) => { const h = createHash('md5'); createReadStream(p).on('data', (d) => h.update(d)).on('end', () => res(h.digest('hex'))).on('error', rej); });
let done = 0, skipped = 0, sent = 0; const t0 = Date.now();
async function one(f) {
  f.md5 = await md5File(f.path); // 한 번에 한 청크씩만 메모리에
  try { const h = await s3.send(new HeadObjectCommand({ Bucket: R2_BUCKET_NAME, Key: f.key })); if (h.ETag?.replaceAll('"', '') === f.md5 && h.ContentLength === f.size) { skipped++; return; } } catch (e) { if (e.$metadata?.httpStatusCode !== 404) throw e; }
  for (let attempt = 1; ; attempt++) { // 스트림은 다시 감을 수 없어서 시도마다 새로 엶
    try { await s3.send(new PutObjectCommand({ Bucket: R2_BUCKET_NAME, Key: f.key, Body: createReadStream(f.path), ContentLength: f.size, ContentType: CT[f.ext], CacheControl: MEDIA ? 'public, max-age=86400' : 'public, max-age=3600' })); break; }
    catch (e) { if (attempt >= 3) throw e; await new Promise((r) => setTimeout(r, 2000 * attempt)); }
  }
  sent += f.size;
}
const queue = [...files]; const every = MEDIA ? 10 : 50;
await Promise.all(Array.from({ length: MEDIA ? 3 : 8 }, async () => { for (let f; (f = queue.shift());) { await one(f); if (++done % every === 0) console.log(`  ${done}/${files.length}  ${((Date.now() - t0) / 1000).toFixed(0)}s  보낸 ${GB(sent)}`); } }));
console.log(`올림 ${files.length - skipped}개, 건너뜀 ${skipped}개, ${((Date.now() - t0) / 1000).toFixed(0)}초`);

// 대조: 이번 모드의 접두어만 목록으로 보고, 크기·ETag가 원본 md5와 같은지. (--only 로 일부만 올렸으면 올린 것만 대조하고, 목록의 나머지는 '이번에 안 다룬 파일'로 센다)
const remote = new Map();
for (const prefix of scopes) { let token; do { const r = await s3.send(new ListObjectsV2Command({ Bucket: R2_BUCKET_NAME, Prefix: prefix, ContinuationToken: token })); for (const o of r.Contents || []) remote.set(o.Key, [o.Size, o.ETag.replaceAll('"', '')]); token = r.NextContinuationToken; } while (token); }
const bad = files.filter((f) => { const r = remote.get(f.key); return !r || r[0] !== f.size || r[1] !== f.md5; });
const others = [...remote.keys()].filter((k) => !files.some((f) => f.key === k));
console.log(`R2 ${scopes.join(' ')}: ${remote.size}개 / 이번 대상 ${files.length}개 중 원본과 크기·md5 다른 것 ${bad.length} / 이번에 안 다룬 같은 접두어 파일 ${others.length}`);
if (bad.length) fail(`다른 파일: ${bad.slice(0, 5).map((f) => f.key).join(', ')}`);
