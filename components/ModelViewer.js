// 3D(PLY) 블록. 화면 가까이 올 때만 three와 파일을 불러옴 (첫 화면 JS에 three 없음, SSR은 빈 틀만)
import { useEffect, useRef, useState } from 'react';

export default function ModelViewer({ src, ratio = '16 / 9', label }) {
  const stage = useRef(null);
  const [state, setState] = useState('loading'); // loading | ready | error
  const [pct, setPct] = useState(null);

  useEffect(() => {
    const el = stage.current;
    let dead = false;
    let dispose = null;
    const fail = (e) => {
      console.warn('3d model:', e?.message || e);
      if (!dead) setState('error');
    };
    setState('loading');
    setPct(null);
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      io.disconnect();
      import('../lib/ply-view')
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
  }, [src]);

  return (
    <div className="model" data-state={state} style={{ aspectRatio: ratio }}>
      <div ref={stage} className="model-stage" role="img" aria-label={label} />
      {state !== 'ready' && (
        <span className="model-msg" role="status">
          {state === 'error' ? '3d model could not be loaded' : `loading 3d${pct === null ? '' : ` ${pct}%`}`}
        </span>
      )}
    </div>
  );
}
