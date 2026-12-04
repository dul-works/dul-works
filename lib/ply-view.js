// PLY 점 구름 뷰어 본체. three를 정적으로 가져오므로 반드시 dynamic import로만 부름 (components/ModelViewer.js)
import { WebGLRenderer, Scene, PerspectiveCamera, Points, PointsMaterial } from 'three';
import { PLYLoader } from 'three/examples/jsm/loaders/PLYLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

const FOV = 45;

/** el 안에 캔버스를 만들고 src의 PLY를 그림. 돌려주는 함수를 부르면 정리 */
export function mount(el, src, { onProgress, onReady, onError }) {
  let dead = false;
  let cleanup = () => {};
  new PLYLoader().load(
    src,
    (geometry) => {
      if (dead) return;
      try {
        cleanup = draw(el, geometry);
        onReady();
      } catch (e) {
        onError(e);
      }
    },
    (e) => !dead && e.lengthComputable && onProgress(Math.min(99, Math.round((e.loaded / e.total) * 100))),
    (e) => !dead && onError(e),
  );
  return () => {
    dead = true;
    cleanup();
  };
}

function draw(el, geometry) {
  geometry.center();
  geometry.computeBoundingSphere();
  const count = geometry.attributes.position?.count || 0;
  const r = geometry.boundingSphere.radius;
  if (!count || !(r > 0)) throw new Error('empty PLY');

  const renderer = new WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const colored = Boolean(geometry.attributes.color);
  const material = new PointsMaterial({
    // 점 간격에 맞춘 크기 (점이 많을수록 작게)
    size: r * Math.min(0.012, Math.max(0.002, 2.5 / Math.sqrt(count))),
    vertexColors: colored,
  });
  if (!colored) material.color.setStyle(getComputedStyle(el).color);
  const scene = new Scene();
  scene.add(new Points(geometry, material));

  const camera = new PerspectiveCamera(FOV, (el.clientWidth || 1) / (el.clientHeight || 1), r / 100, r * 100);
  // 경계 구가 가로·세로 모두에 들어오는 거리
  const half = (FOV / 2) * (Math.PI / 180);
  const dist = r / Math.sin(Math.min(half, Math.atan(Math.tan(half) * camera.aspect)));
  camera.position.set(0, 0, dist);

  const canvas = renderer.domElement;
  el.appendChild(canvas);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.minDistance = r * 0.2;
  controls.maxDistance = dist * 3;
  // 모바일: 한 손가락 세로 쓸기는 페이지 스크롤, 가로 끌기는 회전, 두 손가락은 확대
  canvas.style.touchAction = 'pan-y';
  // 휠 확대는 한 번 누른 뒤부터 (그냥 지나가며 스크롤할 때 페이지가 멈추지 않게)
  controls.enableZoom = false;
  const arm = () => { controls.enableZoom = true; };
  const disarm = () => { controls.enableZoom = false; };
  canvas.addEventListener('pointerdown', arm, true);
  canvas.addEventListener('pointerleave', disarm);

  // 계속 그리지 않고 바뀔 때만 그림 (배터리)
  const render = () => renderer.render(scene, camera);
  controls.addEventListener('change', render);
  const resize = () => {
    const w = el.clientWidth;
    const h = el.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    render();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(el);
  resize();

  return () => {
    ro.disconnect();
    controls.dispose();
    geometry.dispose();
    material.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
  };
}
