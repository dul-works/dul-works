// /html 종류: 노션에 올린 .html 파일을 페이지 안 iframe에서 실행
// sandbox에 allow-same-origin을 주지 않음 → 안의 코드는 사이트의 쿠키·저장소·document에 닿지 못함 (고유 출처로 실행)
// allow-downloads: 파일 내려받기 단추가 동작하게. 다른 권한(팝업·폼·최상위 이동)은 주지 않음
export function mount(el, src, { onReady, onError }) {
  const frame = document.createElement('iframe');
  frame.setAttribute('sandbox', 'allow-scripts allow-downloads');
  frame.referrerPolicy = 'no-referrer';
  frame.title = el.getAttribute('aria-label') || 'web page';
  frame.onload = onReady;
  frame.onerror = () => onError(new Error('iframe failed'));
  frame.src = src;
  el.append(frame);
  return () => frame.remove();
}
