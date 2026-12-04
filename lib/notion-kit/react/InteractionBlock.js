// 인터랙션 블록 공통 틀: 화면 가까이 올 때만 불러오기, 비율, 로딩·실패 표시, 터치 규칙(CSS)
// 종류 모듈은 mount(el, src, { onProgress, onReady, onError }) → 정리 함수 를 내보냄
import { useEffect, useRef, useState } from 'react';
import { KINDS } from '../kinds.js';
import { LOADERS } from './loaders.js';

export default function InteractionBlock({ kind, src, ratio = '16 / 9', label }) {
  const stage = useRef(null);
  const [state, setState] = useState('loading'); // loading | ready | error
  const [pct, setPct] = useState(null);
  const name = KINDS[kind]?.label || kind;

  useEffect(() => {
    const el = stage.current;
    let dead = false;
    let dispose = null;
    const fail = (e) => {
      console.warn(`notion-kit /${kind}:`, e?.message || e);
      if (!dead) setState('error');
    };
    setState('loading');
    setPct(null);
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      io.disconnect();
      Promise.resolve()
        .then(() => LOADERS[kind]())
        .then(({ mount }) => {
          if (!dead) dispose = mount(el, src, { onProgress: setPct, onReady: () => setState('ready'), onError: fail });
        })
        .catch(fail);
    }, { rootMargin: '200px' });
    io.observe(el);
    return () => {
      dead = true;
      io.disconnect();
      dispose?.();
    };
  }, [kind, src]);

  return (
    <div className="nk-ia" data-kind={kind} data-state={state} style={{ aspectRatio: ratio }}>
      <div ref={stage} className="nk-ia-stage" role="img" aria-label={label || name} />
      {state !== 'ready' && (
        <span className="nk-ia-msg" role="status">
          {state === 'error' ? `${name} could not be loaded` : `loading${pct === null ? '' : ` ${pct}%`}`}
        </span>
      )}
    </div>
  );
}
