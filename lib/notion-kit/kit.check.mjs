// notion-kit 규칙 확인 + 이 사이트의 블록 해석과 이어지는지: npm run check:kit
import assert from 'node:assert/strict';
import { parseCommands, interaction, linkOf, linkToPage, annotationClass, expandSynced, columnTemplate, notionPageId, KINDS } from './index.js';
import { LOADERS } from './react/loaders.js';
import { withReporter, heightFrom } from './react/kinds/html.js';
process.env.R2_PUBLIC_URL = 'https://r2.example';
const { parseBody } = await import('../blocks.js');

assert.deepEqual(Object.keys(LOADERS), Object.keys(KINDS)); // 표와 코드가 짝
const logs = [];
const log = (m) => logs.push(m);
const rt = (s, extra = {}) => (s ? [{ type: 'text', plain_text: s, ...extra }] : []);
const cmd = (s) => { const r = parseCommands(rt(s), log); return [r.commands, r.rich.map((x) => x.plain_text).join('')]; };

// 캡션 명령
assert.deepEqual(cmd('/3d'), [{ '3d': '' }, '']);
assert.deepEqual(cmd('/3d 1:1\nScan\n방'), [{ '3d': '1:1' }, 'Scan\n방']);
assert.deepEqual(cmd('Scan\n방\n/3D 4:5'), [{ '3d': '4:5' }, 'Scan\n방']);
assert.deepEqual(cmd('3d 1:1'), [{}, '3d 1:1']); // 슬래시 없으면 일반 글
assert.deepEqual(cmd('/ 2026'), [{}, '/ 2026']);
assert.deepEqual(cmd('/2026 spring'), [{}, '/2026 spring']);
assert.deepEqual(cmd('either/or'), [{}, 'either/or']);
logs.length = 0;
assert.deepEqual(cmd('/loop\ntext'), [{ loop: '' }, 'text']); // 모르는 명령: 줄은 빼고 로그
assert.match(logs.join(), /모르는 명령/);
logs.length = 0;
assert.deepEqual(cmd('/3d 1:1\nText\n/3d 4:5'), [{ '3d': '1:1' }, 'Text']);
assert.match(logs.join(), /첫 줄만/);

// 인터랙션 블록
const url = (name) => `https://r2.example/notion/id/${name}`;
const file = (name, caption) => ({ type: 'file', file: { type: 'external', external: { url: url(name) }, caption: rt(caption) } });
const one = (b, opts) => parseBody([b], { log, ...opts }).sections[0]?.items[0];
let n = one(file('a.ply', '/3d'));
assert.deepEqual([n.t, n.kind, n.ratio, n.cap, n.src], ['interactive', '3d', '16 / 9', null, '/r2/notion/id/a.ply']);
n = one(file('a.PLY', '/3d 1:1\nScan of the room\n방 스캔'));
assert.deepEqual([n.ratio, n.cap], ['1 / 1', { en: 'Scan of the room', ko: '방 스캔' }]);
assert.equal(one(file('a.ply', '3d')).t, 'file');
assert.equal(one(file('a.zip', '/3d')).t, 'file');
assert.deepEqual(one(file('a.zip', '/3d\nsource files')).cap, { en: 'source files', ko: null });
for (const type of ['embed', 'bookmark']) {
  n = one({ type, [type]: { url: 'https://other.example/x/cloud.ply?raw=1', caption: [] } });
  assert.deepEqual([n.t, n.src], ['interactive', 'https://other.example/x/cloud.ply?raw=1']);
}
assert.equal(interaction({ type: 'image', image: { file: { url: url('a.ply') }, caption: rt('/3d') } }, { log }), null);

// /html: 명령이 있을 때만 (확장자만으로는 임베드·북마크·파일을 바꾸지 않음). 노션 업로드 주소는 서명 없이 R2 주소로
{
  const embed = (u, caption) => ({ type: 'embed', embed: { url: u, caption: rt(caption) } });
  const ext = 'https://files.example/led.html?sig=1';
  n = one(embed(ext, '/html 4:3\nTool\n도구'));
  assert.deepEqual([n.t, n.kind, n.ratio, n.src, n.cap], ['interactive', 'html', '4 / 3', ext, { en: 'Tool', ko: '도구' }]);
  assert.equal(one(embed(ext, '')).t, 'bookmark'); // 명령 없는 .html 임베드는 지금처럼
  assert.equal(one(embed(ext, 'Tool')).t, 'bookmark');
  assert.equal(one(file('led.html', '/html')).kind, 'html');
  assert.equal(one(file('led.html', '')).t, 'file');
  assert.equal(one(file('led.html', '/html')).src, '/r2/notion/id/led.html');
  logs.length = 0;
  assert.equal(one(embed('https://files.example/a.ply', '')).kind, '3d'); // /3d는 그대로 확장자만으로
  assert.equal(one(embed('https://files.example/a.html', '/3d')).t, 'bookmark'); // 맞지 않는 확장자
  assert.match(logs.join(), /\.ply 파일만/);
  assert.equal(KINDS.html.commandOnly, true);
  const up = 'https://prod-files-secure.s3.us-west-2.amazonaws.com/ws/abc123/led.html?X-Amz-Signature=x';
  n = one(embed(up, '/html'));
  assert.equal(n.src, '/r2/notion/abc123/led.html'); // 서명 주소는 R2 주소로 (R2에 없을 때의 원본 대체는 이미지와 같은 규칙: lib/notion-utils.js resolve)
  assert.equal(JSON.stringify(n).includes('Signature'), false);
}

// /html 높이: 문서에 보고 스크립트·<base>를 넣고, 메시지는 그 틀의 창에서 온 올바른 값만 받음
{
  const withHead = withReporter('<!doctype html><html><head><title>x</title></head><body><p>hi</p></body></html>', 'k1', 'https://s.example/r2/a.html?x=1&y="2"');
  assert.match(withHead, /<head><base href="https:\/\/s\.example\/r2\/a\.html\?x=1&amp;y=&quot;2&quot;">/);
  assert.equal((withHead.match(/html-height/g) || []).length, 1);
  assert.ok(withHead.indexOf('html-height') < withHead.indexOf('</body>'));
  assert.match(withReporter('<p>no head</p>', 'k1', 'https://s.example/a.html'), /^<base [^>]+><p>no head<\/p><script>/);
  const win = {};
  const msg = (data, source = win) => ({ data, source });
  assert.equal(heightFrom(msg({ nk: 'html-height', id: 'k1', h: 1234 }), win, 'k1'), 1234);
  assert.equal(heightFrom(msg({ nk: 'html-height', id: 'k1', h: 5 }), win, 'k1'), 100);
  assert.equal(heightFrom(msg({ nk: 'html-height', id: 'k1', h: 1e9 }), win, 'k1'), 20000);
  assert.equal(heightFrom(msg({ nk: 'html-height', id: 'k1', h: '99' }), win, 'k1'), null);
  assert.equal(heightFrom(msg({ nk: 'html-height', id: 'k1', h: NaN }), win, 'k1'), null);
  assert.equal(heightFrom(msg({ nk: 'html-height', id: 'other', h: 500 }), win, 'k1'), null);
  assert.equal(heightFrom(msg({ nk: 'html-height', id: 'k1', h: 500 }, {}), win, 'k1'), null); // 다른 창에서 온 메시지
  assert.equal(heightFrom(msg(null), win, 'k1'), null);
}

// 링크·멘션
const ID = '2d72b9a3-7076-8077-ab6f-d3981ca6944e';
const bare = ID.replace(/-/g, '');
const info = (id) => (id === ID ? { href: '/works/x', title: 'X' } : null);
assert.equal(notionPageId(`https://www.notion.so/me/Title-${bare}`), ID);
assert.equal(notionPageId(`/${bare}`), ID);
assert.equal(notionPageId(`https://www.notion.so/me/db?p=${bare}&pm=s`), ID);
assert.equal(notionPageId('https://example.com/' + bare), null);
const mention = (id) => ({ type: 'mention', mention: { type: 'page', page: { id } }, plain_text: 'X', href: `https://www.notion.so/${id.replace(/-/g, '')}` });
assert.equal(linkOf(mention(ID), info), '/works/x');
assert.equal(linkOf(mention('11111111-1111-1111-1111-111111111111'), info), null);
assert.equal(linkOf({ type: 'text', href: `/${bare}` }, info), '/works/x');
assert.equal(linkOf({ type: 'text', href: '/11111111111111111111111111111111' }, info), null);
assert.equal(linkOf({ type: 'text', href: 'https://www.notion.so/me/22222222222222222222222222222222' }, info), 'https://www.notion.so/me/22222222222222222222222222222222');
assert.equal(linkOf({ type: 'mention', mention: { type: 'link_mention' }, href: 'https://youtu.be/a' }, info), 'https://youtu.be/a');
assert.deepEqual(linkToPage({ link_to_page: { type: 'page_id', page_id: ID } }, info, log), { href: '/works/x', title: 'X' });
assert.equal(linkToPage({ link_to_page: { type: 'database_id', database_id: ID } }, info, log), null);

// 색·밑줄
assert.equal(annotationClass({ color: 'default' }), '');
assert.equal(annotationClass({ color: 'red', underline: true }), 'n-color-red n-underline');
assert.equal(annotationClass({ color: 'yellow_background' }, 'x-'), 'x-bg-yellow');
n = one({ type: 'paragraph', paragraph: { rich_text: [{ type: 'text', plain_text: 'a', annotations: { color: 'blue', underline: true } }] } });
assert.deepEqual(n.en, [{ x: 'a', u: 1, col: 'blue' }]);

// 동기화 블록: 사본 → 원본 children, 못 읽으면 비우고 로그, 순환 차단
const sync = (from) => ({ type: 'synced_block', has_children: false, synced_block: { synced_from: from && { block_id: from } } });
const store = { A: [{ type: 'paragraph', paragraph: { rich_text: rt('from original') } }, sync('A')] };
const get = async (id) => { if (!store[id]) throw new Error('404'); return structuredClone(store[id]); };
let tree = await expandSynced([sync('A'), { ...sync(null), children: [sync('B')] }], get, log);
assert.equal(tree[0].children.length, 2);
assert.deepEqual(tree[0].children[1].children, []);
assert.deepEqual(tree[1].children[0].children, []);
assert.equal(parseBody(tree).sections[0].items[0].en[0].x, 'from original');

// 열 비율
assert.equal(columnTemplate([null, null]), null);
assert.equal(columnTemplate([0.5, 0.49999999999999994]), null);
assert.equal(columnTemplate([0.7, 0.3]), 'minmax(0, 0.7fr) minmax(0, 0.3fr)');
const col = (r, s) => ({ type: 'column', column: { width_ratio: r }, children: [{ type: 'paragraph', paragraph: { rich_text: rt(s) } }] });
n = one({ type: 'column_list', column_list: {}, children: [col(0.7, 'a'), col(0.3, 'b')] });
assert.deepEqual([n.t, n.tpl], ['columns', 'minmax(0, 0.7fr) minmax(0, 0.3fr)']);

// 페이지 링크 블록
n = one({ type: 'link_to_page', link_to_page: { type: 'page_id', page_id: ID } }, { pageInfo: info });
assert.deepEqual(n, { t: 'pagelink', href: '/works/x', title: 'X' });
console.log('notion-kit: ok');
