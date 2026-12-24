// 인터랙션 블록 종류 표. 키 = 캡션 명령(/3d), extensions = 받는 파일 확장자
// 새 종류: 여기 한 줄 + react/loaders.js 한 줄 + react/kinds/<이름>.js
// (middleware도 읽으므로 이 파일은 아무것도 import하지 않음)
export const KINDS = {
  '3d': { extensions: ['ply'], label: '3d model' },
  // commandOnly: 임베드·북마크는 확장자만으로 바꾸지 않고, 캡션에 /html이 있을 때만 (없으면 지금처럼 링크)
  html: { extensions: ['html'], label: 'web page', commandOnly: true },
};
