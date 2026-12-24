// 종류별 코드. 화면 가까이 올 때만 받음 → 반드시 import()로. kinds.js의 키와 같아야 함
export const LOADERS = {
  '3d': () => import('./kinds/ply.js'),
  html: () => import('./kinds/html.js'),
};
