/**
 * 바닥 포장 무늬 (캔버스 텍스처)
 *  - sidewalk: 큰길 인도 보도블록 (회색·베이지 작은 블록, 한 줄마다 반 칸씩 엇갈려 깐다)
 *  - complex : 아파트 단지 안 보도 (붉은 갈색 블록)
 *  - plaza   : 광장·보행자 거리 (큰 화강석 판석)
 *  - gravel  : 공원 산책로 (마사토, 자잘한 알갱이)
 *
 * 텍스처 한 장이 실제로 덮는 길이(tileSize, m)를 함께 돌려준다 → applyPlanarUVs 에 넘긴다.
 * 멀리서 보면 밉맵이 섞어서 평균 색으로 보이고, 가까이 가면 블록 줄눈이 보인다.
 */
import * as THREE from 'three';
import { PALETTE } from './config';
import { createRandom } from './geometryHelpers';

const TEXTURE_SIZE = 256; // 텍스처 한 변(px)

const PAVING_STYLES = {
  sidewalk: {
    kind: 'bricks',
    tileSize: 1.6,
    brickWidth: 0.2,
    brickHeight: 0.1,
    colors: PALETTE.paving.sidewalk,
    joint: PALETTE.paving.sidewalkJoint,
  },
  complex: {
    kind: 'bricks',
    tileSize: 1.6,
    brickWidth: 0.2,
    brickHeight: 0.1,
    colors: PALETTE.paving.complex,
    joint: PALETTE.paving.complexJoint,
  },
  plaza: {
    kind: 'bricks',
    tileSize: 2.4,
    brickWidth: 0.6,
    brickHeight: 0.3,
    colors: PALETTE.paving.plaza,
    joint: PALETTE.paving.plazaJoint,
  },
  gravel: { kind: 'gravel', tileSize: 2, colors: PALETTE.paving.gravel },
};

/**
 * @param styleName 'sidewalk' | 'complex' | 'plaza' | 'gravel'
 * @param maxAnisotropy 비스듬히 볼 때 흐려지지 않게 (renderer.capabilities.getMaxAnisotropy())
 * @returns {{ texture: THREE.CanvasTexture, tileSize: number }}
 */
export function createPavingTexture(styleName, maxAnisotropy = 1) {
  const style = PAVING_STYLES[styleName];
  const canvas = document.createElement('canvas');
  canvas.width = TEXTURE_SIZE;
  canvas.height = TEXTURE_SIZE;
  const context = canvas.getContext('2d');
  const random = createRandom(styleName.length * 101 + 7);

  if (style.kind === 'bricks') drawBricks(context, style, random);
  else drawGravel(context, style, random);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = maxAnisotropy;
  return { texture, tileSize: style.tileSize };
}

// 기본 색 중 하나를 골라 밝기를 아주 조금 흔든다 (블록마다 색이 미묘하게 다르게)
const shade = new THREE.Color();
function pickShade(colors, random, spread = 0.05) {
  shade.set(colors[Math.floor(random() * colors.length) % colors.length]);
  shade.offsetHSL(0, 0, (random() - 0.5) * spread);
  return `#${shade.getHexString()}`;
}

/**
 * 엇갈려 깐 블록: 홀수 줄은 반 칸 밀린다.
 * 오른쪽 끝을 넘친 블록은 같은 색으로 왼쪽 끝에도 그려서, 텍스처를 이어 붙여도 이음매가 안 보이게 한다.
 */
function drawBricks(context, style, random) {
  const pixelsPerMeter = TEXTURE_SIZE / style.tileSize;
  const brickWidth = style.brickWidth * pixelsPerMeter;
  const brickHeight = style.brickHeight * pixelsPerMeter;
  const columns = Math.round(TEXTURE_SIZE / brickWidth);
  const rows = Math.round(TEXTURE_SIZE / brickHeight);
  const joint = Math.max(1, pixelsPerMeter * 0.008); // 줄눈 약 8mm

  context.fillStyle = style.joint;
  context.fillRect(0, 0, TEXTURE_SIZE, TEXTURE_SIZE);

  for (let row = 0; row < rows; row++) {
    const shift = row % 2 === 0 ? 0 : brickWidth / 2;
    const top = row * brickHeight + joint / 2;
    for (let column = 0; column < columns; column++) {
      const left = column * brickWidth + shift + joint / 2;
      context.fillStyle = pickShade(style.colors, random);
      context.fillRect(left, top, brickWidth - joint, brickHeight - joint);
      if (left + brickWidth > TEXTURE_SIZE) {
        context.fillRect(left - TEXTURE_SIZE, top, brickWidth - joint, brickHeight - joint);
      }
    }
  }
}

// 마사토: 바탕색 위에 밝고 어두운 알갱이를 흩뿌린다
function drawGravel(context, style, random) {
  context.fillStyle = style.colors.base;
  context.fillRect(0, 0, TEXTURE_SIZE, TEXTURE_SIZE);
  for (let i = 0; i < 3200; i++) {
    context.fillStyle = random() < 0.5 ? style.colors.light : style.colors.dark;
    const size = random() < 0.85 ? 1 : 2;
    context.fillRect(Math.floor(random() * TEXTURE_SIZE), Math.floor(random() * TEXTURE_SIZE), size, size);
  }
}
