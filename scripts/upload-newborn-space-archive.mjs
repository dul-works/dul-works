// 신생공 아카이브의 가린 still·orb·atlas를 R2에 올림 (키 접두어 newborn-space-archive/). 소리·영상은 안 올림.
//   ENV_DIR=<.env.local 이 있는 폴더> node scripts/upload-newborn-space-archive.mjs [--dry] [원본 web 폴더]
// - 원본 폴더에서 직접 올림(로컬 사본이나 백업이 아니라). archive.json에 적힌 이름만. 다시 실행해도 같은 파일은 건너뜀(ETag=md5 비교).
// - 올린 뒤 접두어 목록과 로컬 md5를 전부 대조해 다르면 실패. 다른 접두어는 읽지도 건드리지도 않음. 비밀 키는 env에서 읽기만 하고 출력하지 않음.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import nextEnv from '@next/env';
import { S3Client, PutObjectCommand, HeadObjectCommand, ListObjectsV2Command } from '@aws-sdk/client-s3';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
nextEnv.loadEnvConfig(process.env.ENV_DIR || REPO);
const DRY = process.argv.includes('--dry');
const SOURCE = resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) || '/Users/easyone/Desktop/02_Artist Projects/2027_전시_사도섬 은하예술제/02_Production/newborn_archive/web');
const PREFIX = 'newborn-space-archive/';
const fail = (m) => { console.error(`✗ ${m}`); process.exit(1); };

const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME } = process.env;
if (![R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME].every(Boolean)) fail('R2 환경변수가 없음(R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME)');
const s3 = new S3Client({ region: 'auto', endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY } });

const src = JSON.parse(readFileSync(join(SOURCE, 'data/archive.json'), 'utf8'));
const names = [...new Set([...src.items.flatMap((x) => [x.still, x.orb]), src.atlas.src])];
for (const n of names) if (!/^(still|orb)\/[A-Za-z0-9_-]+\.jpg$/.test(n) || !existsSync(join(SOURCE, n))) fail(`이름이 이상하거나 원본에 없음: ${n}`);
const files = names.map((n) => { const body = readFileSync(join(SOURCE, n)); return { key: PREFIX + n, body, md5: createHash('md5').update(body).digest('hex') }; });
const total = files.reduce((s, f) => s + f.body.length, 0);
console.log(`${files.length}개, ${(total / 1e6).toFixed(0)}MB${DRY ? ' (dry: 올리지 않음)' : ''}`);
if (DRY) process.exit(0);

let done = 0, skipped = 0, sent = 0; const t0 = Date.now();
async function one(f) {
  try { const h = await s3.send(new HeadObjectCommand({ Bucket: R2_BUCKET_NAME, Key: f.key })); if (h.ETag?.replaceAll('"', '') === f.md5 && h.ContentLength === f.body.length) { skipped++; return; } } catch (e) { if (e.$metadata?.httpStatusCode !== 404) throw e; }
  await s3.send(new PutObjectCommand({ Bucket: R2_BUCKET_NAME, Key: f.key, Body: f.body, ContentType: 'image/jpeg', CacheControl: 'public, max-age=3600' }));
  sent += f.body.length;
}
const queue = [...files];
await Promise.all(Array.from({ length: 8 }, async () => { for (let f; (f = queue.shift());) { await one(f); if (++done % 50 === 0) console.log(`  ${done}/${files.length}  ${((Date.now() - t0) / 1000).toFixed(0)}s  보낸 ${(sent / 1e6).toFixed(0)}MB`); } }));
console.log(`올림 ${files.length - skipped}개, 건너뜀 ${skipped}개, ${((Date.now() - t0) / 1000).toFixed(0)}초`);

// 대조: 접두어 목록의 크기·ETag가 원본 md5와 전부 같은지, 접두어 밖은 안 봄
const remote = new Map(); let token;
do { const r = await s3.send(new ListObjectsV2Command({ Bucket: R2_BUCKET_NAME, Prefix: PREFIX, ContinuationToken: token })); for (const o of r.Contents || []) remote.set(o.Key, [o.Size, o.ETag.replaceAll('"', '')]); token = r.NextContinuationToken; } while (token);
const bad = files.filter((f) => { const r = remote.get(f.key); return !r || r[0] !== f.body.length || r[1] !== f.md5; });
const extra = [...remote.keys()].filter((k) => !files.some((f) => f.key === k));
console.log(`R2 ${PREFIX}: ${remote.size}개, 원본과 크기·md5 다른 것 ${bad.length}, 목록에 없는 추가 파일 ${extra.length}`);
if (bad.length) fail(`다른 파일: ${bad.slice(0, 5).map((f) => f.key).join(', ')}`);
