/**
 * 벽 무늬 텍스처 (창문 한 칸 = 가로 3.4m × 한 층)
 *  - 바탕은 흰색이라서 꼭짓점 색(벽색)이 그대로 보인다
 *  - 캔버스 위쪽 = 층의 위쪽
 *  - 스타일 이름은 buildingLooks.js 의 FACADE_STYLES 와 같다
 */
import * as THREE from 'three';

const SIZE = 128;

export function createFacadeTexture(style) {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const context = canvas.getContext('2d');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, SIZE, SIZE);

  const draw = {
    apartment: drawApartmentCell,
    apartmentNew: drawNewApartmentCell,
    villa: drawVillaCell,
    office: drawOfficeCell,
    glass: drawCurtainWallCell,
    mall: drawMallCell,
    school: drawSchoolCell,
  }[style] || drawApartmentCell;
  draw(context, SIZE);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

// 유리 한 장: 위는 하늘이 비쳐 밝고 아래로 갈수록 어둡다
function fillGlass(context, x, y, width, height, top = '#8a9fae', bottom = '#4c606f') {
  const glass = context.createLinearGradient(0, y, 0, y + height);
  glass.addColorStop(0, top);
  glass.addColorStop(1, bottom);
  context.fillStyle = glass;
  context.fillRect(x, y, width, height);
}

// 90년대 아파트: 넓은 미닫이 창 + 베란다 난간 + 층 사이 슬래브 띠
function drawApartmentCell(context, size) {
  context.fillStyle = '#d6d3cc';
  context.fillRect(0, size * 0.9, size, size * 0.1);
  context.fillStyle = '#aeaba5'; // 창 둘레 그림자 (벽보다 들어가 보이게)
  context.fillRect(size * 0.11, size * 0.19, size * 0.78, size * 0.59);
  fillGlass(context, size * 0.12, size * 0.2, size * 0.76, size * 0.56);
  context.fillStyle = '#e9e8e4'; // 창틀: 가운데 세로 + 위쪽 가로
  context.fillRect(size * 0.494, size * 0.2, size * 0.012, size * 0.56);
  context.fillRect(size * 0.12, size * 0.335, size * 0.76, size * 0.01);
  context.fillStyle = '#bdbab4'; // 창 아래 난간
  context.fillRect(size * 0.1, size * 0.76, size * 0.8, size * 0.025);
}

// 2000년대 이후 아파트: 층 전체 폭의 유리 난간 + 그 뒤 큰 창
function drawNewApartmentCell(context, size) {
  context.fillStyle = '#cfcdc8';
  context.fillRect(0, size * 0.9, size, size * 0.1);
  fillGlass(context, size * 0.03, size * 0.12, size * 0.94, size * 0.5, '#6f8796', '#3f5260'); // 안쪽 창
  fillGlass(context, 0, size * 0.58, size, size * 0.32, '#b8cad4', '#93a9b6'); // 유리 난간 (밝은 하늘색)
  context.fillStyle = '#f2f2ef'; // 난간 손잡이
  context.fillRect(0, size * 0.565, size, size * 0.03);
  context.fillStyle = '#dedcd7'; // 세대 사이 기둥
  context.fillRect(0, 0, size * 0.03, size * 0.9);
}

// 빌라·단독주택: 작은 창 두 개
function drawVillaCell(context, size) {
  context.fillStyle = '#c9c5bd';
  context.fillRect(0, size * 0.92, size, size * 0.08);
  for (const x of [0.14, 0.58]) {
    context.fillStyle = '#9d9a94';
    context.fillRect(size * (x - 0.01), size * 0.27, size * 0.3, size * 0.42);
    fillGlass(context, size * x, size * 0.28, size * 0.28, size * 0.4);
    context.fillStyle = '#e6e4df';
    context.fillRect(size * (x + 0.135), size * 0.28, size * 0.01, size * 0.4);
  }
}

// 석재·타일 외벽 + 네모 창 (상가·업무·관공서)
function drawOfficeCell(context, size) {
  context.fillStyle = '#c4c0b8'; // 층 사이 띠
  context.fillRect(0, size * 0.88, size, size * 0.12);
  context.fillStyle = 'rgba(0, 0, 0, 0.06)'; // 석판 줄눈
  context.fillRect(0, size * 0.45, size, size * 0.01);
  context.fillRect(size * 0.0, 0, size * 0.01, size);
  fillGlass(context, size * 0.18, size * 0.2, size * 0.64, size * 0.55, '#7f93a1', '#3f4f5c');
  context.fillStyle = '#d9d7d2'; // 창틀
  context.fillRect(size * 0.495, size * 0.2, size * 0.01, size * 0.55);
}

// 유리 커튼월: 거의 전부 유리 + 세로 금속 틀 + 층 사이 띠
function drawCurtainWallCell(context, size) {
  context.fillStyle = '#5b6168';
  context.fillRect(0, size * 0.86, size, size * 0.14);
  fillGlass(context, size * 0.02, 0, size * 0.96, size * 0.86, '#a9bccb', '#4b6476');
  context.fillStyle = '#7b838a';
  context.fillRect(size * 0.49, 0, size * 0.02, size * 0.86);
}

// 대형 매장: 창 없는 패널 벽 + 가로 줄눈 + 세로 패널 이음
function drawMallCell(context, size) {
  context.fillStyle = 'rgba(0, 0, 0, 0.1)';
  context.fillRect(0, size * 0.48, size, size * 0.02);
  context.fillRect(0, size * 0.96, size, size * 0.04);
  context.fillStyle = 'rgba(0, 0, 0, 0.05)';
  context.fillRect(size * 0.0, 0, size * 0.015, size);
  context.fillRect(size * 0.5, 0, size * 0.01, size);
}

// 학교: 교실·복도의 긴 띠창 (칸을 이어 붙이면 가로로 길게 이어진다)
function drawSchoolCell(context, size) {
  context.fillStyle = '#d2cdc2';
  context.fillRect(0, size * 0.9, size, size * 0.1);
  fillGlass(context, 0, size * 0.26, size, size * 0.44, '#93a8b4', '#556a77');
  context.fillStyle = '#ecebe7'; // 창틀 (칸마다 셋)
  for (const x of [0, 0.33, 0.66]) context.fillRect(size * x, size * 0.26, size * 0.02, size * 0.44);
  context.fillRect(0, size * 0.4, size, size * 0.012);
}
