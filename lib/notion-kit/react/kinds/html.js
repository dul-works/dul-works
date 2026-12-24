// /html 종류: 노션에 올린 .html 파일을 페이지 안 iframe에서 실행. 안쪽 스크롤 없이 파일의 전체 높이만큼 늘어나 본문의 일부처럼 보임
// sandbox에 allow-same-origin을 주지 않음 → 안의 코드는 사이트의 쿠키·저장소·document에 닿지 못함 (고유 출처로 실행)
// allow-downloads: 파일 내려받기 단추가 동작하게. 다른 권한(팝업·폼·최상위 이동)은 주지 않음
//
// 높이: 파일을 받아(fetch) 끝에 높이 보고 스크립트를 덧붙여 srcdoc으로 실행 → 안쪽이 postMessage로 높이를 알림.
// 받는 쪽은 그 iframe의 창에서 온 메시지만, 숫자·범위를 검사한 뒤 씀. 파일을 못 받으면(CORS 등) src 방식 + 비율 고정 틀로 대체
const MIN = 100;
const MAX = 20000;

const reporter = (id) => `<script>(()=>{const id=${JSON.stringify(id)};let last=0;const send=()=>{const h=Math.ceil(document.documentElement.getBoundingClientRect().height);if(h!==last){last=h;parent.postMessage({nk:'html-height',id,h},'*')}};const ro=new ResizeObserver(send);ro.observe(document.documentElement);if(document.body)ro.observe(document.body);addEventListener('load',send);send()})()</script>`;

/** 원본 html → 높이 보고 스크립트와 <base>(상대 주소 자원용)를 넣은 문서 */
export function withReporter(html, id, baseHref) {
  const base = `<base href="${String(baseHref).replace(/&/g, '&amp;').replace(/"/g, '&quot;')}">`;
  const head = /<head[^>]*>/i;
  const doc = head.test(html) ? html.replace(head, (m) => m + base) : base + html;
  return /<\/body\s*>/i.test(doc) ? doc.replace(/<\/body\s*>/i, (m) => reporter(id) + m) : doc + reporter(id);
}

/** 메시지가 이 틀이 보낸 올바른 높이 보고면 높이(px), 아니면 null */
export function heightFrom(event, frameWindow, id) {
  const d = event.data;
  if (!frameWindow || event.source !== frameWindow || !d || d.nk !== 'html-height' || d.id !== id) return null;
  return Number.isFinite(d.h) ? Math.min(MAX, Math.max(MIN, d.h)) : null;
}

export function mount(el, src, { onReady, onError }) {
  const box = el.parentElement; // .nk-ia: 높이를 비율 대신 안쪽 높이로
  const id = Math.random().toString(36).slice(2);
  const frame = document.createElement('iframe');
  frame.setAttribute('sandbox', 'allow-scripts allow-downloads');
  frame.setAttribute('scrolling', 'no');
  frame.referrerPolicy = 'no-referrer';
  frame.title = el.getAttribute('aria-label') || 'web page';
  frame.onload = onReady;
  frame.onerror = () => onError(new Error('iframe failed'));
  let dead = false;
  const onMessage = (e) => {
    const h = heightFrom(e, frame.contentWindow, id);
    if (h === null) return;
    box.style.aspectRatio = 'auto';
    box.style.height = `${h}px`;
    box.style.maxHeight = 'none';
  };
  window.addEventListener('message', onMessage);
  fetch(src, { referrerPolicy: 'no-referrer' })
    .then((r) => (r.ok ? r.text() : Promise.reject(new Error(`HTTP ${r.status}`))))
    .then((html) => {
      if (dead) return;
      frame.srcdoc = withReporter(html, id, new URL(src, location.href).href);
      el.append(frame);
    })
    .catch(() => {
      if (dead) return;
      frame.src = src; // 못 받으면 지금처럼: 비율 고정 틀 + 안쪽 스크롤
      frame.setAttribute('scrolling', 'auto');
      el.append(frame);
    });
  return () => {
    dead = true;
    window.removeEventListener('message', onMessage);
    frame.remove();
  };
}
