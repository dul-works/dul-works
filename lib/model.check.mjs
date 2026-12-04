// 3D 블록 인식 규칙 확인: npm run check:model
import assert from 'node:assert/strict';
process.env.R2_PUBLIC_URL = 'https://r2.example';
const { parseBody } = await import('./blocks.js');

const rt = (s) => (s ? [{ plain_text: s }] : []);
const file = (name, caption) => ({ type: 'file', file: { type: 'external', external: { url: `https://r2.example/notion/id/${name}` }, caption: rt(caption) } });
const one = (b) => parseBody([b]).sections[0]?.items[0];

let n = one(file('a.ply', '3d'));
assert.deepEqual([n.t, n.ratio, n.cap, n.src], ['model', '16 / 9', null, '/r2/notion/id/a.ply']);
n = one(file('a.PLY', '3d 1:1 Scan of the room\n방 스캔'));
assert.deepEqual([n.t, n.ratio, n.cap], ['model', '1 / 1', { en: 'Scan of the room', ko: '방 스캔' }]);
n = one(file('a.ply', '3D 4:5\nonly second line'));
assert.deepEqual([n.ratio, n.cap.en], ['4 / 5', 'only second line']);
assert.equal(one(file('a.ply', 'download the scan')).t, 'file'); // 캡션이 3d가 아니면 내려받기 그대로
assert.equal(one(file('a.ply', '3dprint source')).t, 'file');
assert.equal(one(file('a.zip', '3d')).t, 'file');
for (const type of ['embed', 'bookmark']) {
  n = one({ type, [type]: { url: 'https://other.example/x/cloud.ply?raw=1', caption: rt('') } });
  assert.deepEqual([n.t, n.src], ['model', 'https://other.example/x/cloud.ply?raw=1']);
}
console.log('model: ok');
