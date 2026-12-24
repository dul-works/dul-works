// notion-kit: 노션 API 원본 데이터 → 사이트가 쓰는 값. 사이트 파일을 import하지 않음 (다른 사이트에 폴더째 복사)
// 사이트마다 다른 것은 옵션으로 받음: pageInfo, fileSrc, proxy, prefix, log
import { KINDS } from './kinds.js';

export { KINDS };

const text = (rt) => (rt || []).map((r) => r.plain_text ?? '').join('');
const warn = (msg) => console.warn(`notion-kit: ${msg}`);

// ---------- 캡션 명령 ----------

/** 명령 줄 = `/영문자`로 시작하거나 첫 토큰이 등록된 명령(/3d)인 줄. "/ 2026"·"/2026"은 일반 글 */
function isCommandLine(line) {
  const first = line.trim().split(/\s+/)[0];
  return /^\/[a-z]/i.test(first) || (first.startsWith('/') && first.slice(1).toLowerCase() in KINDS);
}

/** rich_text를 줄 단위로 쪼갬 (서식·링크 유지) */
function splitLines(rich) {
  const lines = [[]];
  for (const r of rich || []) {
    String(r.plain_text ?? '').split('\n').forEach((part, i) => {
      if (i) lines.push([]);
      if (part) lines[lines.length - 1].push({ ...r, plain_text: part });
    });
  }
  return lines;
}

/**
 * rich_text → { commands: { 이름: 값 | '' }, rich: 명령 줄을 뺀 rich_text }
 * 명령 줄이 둘 이상이면 첫 줄만 씀 (나머지도 화면에서는 뺌)
 */
export function parseCommands(rich, log = warn) {
  const lines = splitLines(rich);
  const found = lines.filter((l) => isCommandLine(text(l)));
  if (!found.length) return { commands: {}, rich: rich || [] };
  if (found.length > 1) log(`명령 줄이 ${found.length}개 → 첫 줄만 사용: ${text(found[0])}`);
  const commands = {};
  let last = null;
  for (const token of text(found[0]).trim().split(/\s+/)) {
    if (token.startsWith('/')) {
      last = token.slice(1).toLowerCase();
      commands[last] = '';
      if (!(last in KINDS)) log(`모르는 명령 무시: ${token}`);
    } else if (last && !commands[last]) commands[last] = token;
    else log(`명령 줄의 남는 글자 무시: ${token}`);
  }
  const rest = lines.filter((l) => !found.includes(l) && text(l).trim());
  return { commands, rich: rest.flatMap((l, i) => (i ? [{ type: 'text', plain_text: '\n' }, ...l] : l)) };
}

/** 블록의 명령을 읽는 한 곳. 지금은 캡션. 댓글에서 읽기로 하면 여기만 바꿈 */
export function readCommands(block, log) {
  return parseCommands(block?.[block.type]?.caption, log);
}

// ---------- 인터랙션 블록 ----------

const FILE_BLOCKS = new Set(['file', 'pdf', 'audio', 'video']);
const LINK_BLOCKS = new Set(['embed', 'bookmark', 'link_preview']);

export const extensionOf = (url) => (String(url || '').split(/[?#]/)[0].match(/\.([a-z0-9]+)$/i)?.[1] || '').toLowerCase();

/** `1:1`, `4/5`, `16x9` → CSS aspect-ratio 값. 아니면 16 / 9 */
export function aspectRatio(value) {
  const m = String(value || '').match(/^(\d+(?:\.\d+)?)[:x×/](\d+(?:\.\d+)?)$/i);
  return m && Number(m[1]) && Number(m[2]) ? `${Number(m[1])} / ${Number(m[2])}` : '16 / 9';
}

/**
 * 인터랙션 블록이면 { kind, src, ratio, caption(rich_text) }, 아니면 null
 * 파일 블록: 캡션 명령이 표에 있고 확장자가 맞을 때. 링크 블록: 확장자만 맞아도 (commandOnly 종류는 명령이 있을 때만).
 * options: fileSrc(value) 파일 블록 주소 만들기, proxy(src) 브라우저가 읽을 주소로 바꾸기, log
 */
export function interaction(block, { fileSrc, proxy = (s) => s, log = warn } = {}) {
  const type = block?.type;
  const isLink = LINK_BLOCKS.has(type);
  if (!isLink && !FILE_BLOCKS.has(type)) return null;
  const value = block[type] || {};
  const url = isLink ? value.url : value.file?.url || value.external?.url;
  if (!url) return null;
  const ext = extensionOf(url);
  const { commands, rich } = readCommands(block, log);
  let kind = Object.keys(commands).find((c) => c in KINDS);
  if (kind && !KINDS[kind].extensions.includes(ext)) {
    log(`/${kind}는 .${KINDS[kind].extensions.join(', .')} 파일만: .${ext || '?'}`);
    return null;
  }
  if (!kind && isLink) kind = Object.keys(KINDS).find((k) => !KINDS[k].commandOnly && KINDS[k].extensions.includes(ext));
  if (!kind) return null;
  const src = isLink ? url : (fileSrc ? fileSrc(value) : url);
  return { kind, src: proxy(src), ratio: aspectRatio(commands[kind]), caption: rich };
}

// ---------- 글: 링크·멘션·색·밑줄 ----------

const ID = /[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}/gi;
const dashed = (id) => id.replace(/-/g, '').toLowerCase().replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');

/** 노션 페이지를 가리키는 주소면 페이지 id, 아니면 null */
export function notionPageId(href) {
  if (!href) return null;
  let u;
  try {
    u = new URL(href, 'https://www.notion.so');
  } catch {
    return null;
  }
  if (!/(^|\.)notion\.(so|site)$/.test(u.hostname)) return null;
  const hit = (u.searchParams.get('p') || u.pathname).match(ID);
  return hit ? dashed(hit[hit.length - 1]) : null;
}

/**
 * rich_text 한 조각이 가야 할 주소. 사이트에 나오는 페이지면 내부 주소, 아니면:
 * 페이지·DB 멘션과 상대 주소는 링크 없음, 직접 적은 바깥 주소는 그대로
 * pageInfo(id) → { href, title } | null
 */
export function linkOf(item, pageInfo = () => null) {
  if (item.type === 'mention') {
    const m = item.mention || {};
    if (m.type === 'page') return pageInfo(dashed(m.page.id))?.href || null;
    if (m.type === 'database' || m.type === 'user') return null;
  }
  const href = item.href;
  if (!href) return null;
  const id = notionPageId(href);
  return (id && pageInfo(id)?.href) || (href.startsWith('/') ? null : href);
}

/** link_to_page 블록 → pageInfo 결과. 사이트에 없는 대상이면 null */
export function linkToPage(block, pageInfo = () => null, log = warn) {
  const v = block.link_to_page || {};
  const id = v.page_id || v.database_id;
  const info = v.page_id ? pageInfo(dashed(v.page_id)) : null;
  if (!info) log(`link_to_page 대상이 사이트에 없음: ${id}`);
  return info;
}

/** annotations(색·배경색·밑줄) → class 이름들. 기본색은 없음 */
export function annotationClass({ color, underline } = {}, prefix = 'n-') {
  const out = [];
  if (color && color !== 'default') out.push(color.endsWith('_background') ? `${prefix}bg-${color.replace(/_background$/, '')}` : `${prefix}color-${color}`);
  if (underline) out.push(`${prefix}underline`);
  return out.join(' ');
}

// ---------- 블록 ----------

/**
 * 동기화 블록 사본의 children을 원본의 것으로 채움 (트리를 직접 고쳐 돌려줌)
 * getTree(blockId) → children까지 담긴 블록 배열. 원본을 못 읽으면 비우고 로그
 */
export async function expandSynced(blocks, getTree, log = warn, seen = new Set()) {
  for (const b of blocks || []) {
    const from = b.type === 'synced_block' && b.synced_block?.synced_from?.block_id;
    if (from) {
      if (seen.has(from)) {
        b.children = [];
        continue;
      }
      try {
        b.children = await getTree(from);
      } catch (e) {
        log(`동기화 블록 원본을 못 읽어 건너뜀: ${from} (${e.message})`);
        b.children = [];
      }
      await expandSynced(b.children, getTree, log, new Set([...seen, from]));
    } else if (b.children) await expandSynced(b.children, getTree, log, seen);
  }
  return blocks;
}

/** 열 너비 비율 → grid-template-columns. 비율이 없거나 모두 같으면 null (균등) */
export function columnTemplate(ratios) {
  const r = (ratios || []).map((x) => Number(x) || 1);
  if (r.length < 2 || r.every((x) => Math.abs(x - r[0]) < 0.005)) return null;
  return r.map((x) => `minmax(0, ${Math.round(x * 1000) / 1000}fr)`).join(' ');
}
