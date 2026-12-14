/**
 * 멀리 보이는 산 (배경)
 *
 * 평촌 항공사진을 보면 동네를 산이 둘러싸고 있다 (북쪽 관악산·삼성산, 서쪽 수리산, 남동쪽 모락산 등).
 * 산까지는 수 km 라서 모형 안에 넣지 않고, 아주 멀리 둘러친 원통 안쪽에 산 실루엣을 그린다.
 * 카메라를 낮춰 옆으로 볼 때 지평선 위로 희미하게 보인다 (위에서 내려다볼 때는 보이지 않는다).
 *
 * 방향·거리·높이는 지도에서 어림한 값이다 (정확한 측량값이 아니다).
 */
import * as THREE from 'three';

const RADIUS = 9000; // 원통 반지름 (m). 카메라 far(16000) 안쪽이어야 한다
const BAND_HEIGHT = 1500; // 원통 높이 (m)
const BAND_BOTTOM = -250; // 원통 아래쪽 (모형 받침대보다 아래에서 시작)
const HEIGHT_BOOST = 1; // 실제 산 높이를 그대로 (시청에서 본 각도와 같게)

// 안양시청에서 본 산: azimuth 북쪽 0°, 시계 방향 / distance km / height m
const PEAKS = [
  { name: '삼성산', azimuth: 355, distance: 4.5, height: 481, width: 14 },
  { name: '관악산', azimuth: 22, distance: 7, height: 629, width: 16 },
  { name: '청계산', azimuth: 92, distance: 8.5, height: 618, width: 14 },
  { name: '모락산', azimuth: 140, distance: 3.8, height: 385, width: 16 },
  { name: '바라산', azimuth: 155, distance: 8, height: 428, width: 12 },
  { name: '광교산', azimuth: 168, distance: 11, height: 582, width: 18 },
  { name: '수리산', azimuth: 240, distance: 5, height: 489, width: 22 },
  { name: '오봉산', azimuth: 285, distance: 5.5, height: 320, width: 12 },
  { name: '덕성산', azimuth: 120, distance: 6, height: 300, width: 10 },
];

/**
 * @returns {{ group, update(skyBottom, nightFactor) }}
 */
export function createDistantMountains() {
  const group = new THREE.Group();
  group.name = 'distantMountains';

  const texture = createMountainTexture();
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    fog: false, // 안개 대신 하늘색을 직접 섞어 희미하게 만든다
    side: THREE.BackSide, // 원통 안쪽에서 본다
  });
  const geometry = new THREE.CylinderGeometry(RADIUS, RADIUS, BAND_HEIGHT, 128, 1, true);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.y = BAND_BOTTOM + BAND_HEIGHT / 2;
  mesh.renderOrder = -1; // 다른 것보다 먼저 (가장 뒤에) 그린다
  group.add(mesh);

  const mountainColor = new THREE.Color('#5f7368');
  const nightColor = new THREE.Color('#1c2430');
  const tint = new THREE.Color();
  /** 하늘 아래쪽 색을 섞어서 멀리 있는 산처럼 뿌옇게, 밤에는 어둡게 */
  function update(skyBottom, nightFactor) {
    tint.copy(mountainColor).lerp(skyBottom, 0.62).lerp(nightColor, nightFactor * 0.8);
    material.color.copy(tint);
  }
  return { group, update };
}

/**
 * 산 실루엣 텍스처 (가로 = 360° 둘레, 세로 = 원통 높이)
 * 흰색으로 그리고 재질 색으로 물들인다. 먼 산줄기(옅게) + 가까운 산(진하게) 두 겹.
 */
function createMountainTexture() {
  const width = 4096;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');

  // 원통 높이 1m 가 텍스처에서 몇 px 인지, 땅(y = 0)이 텍스처 어디인지
  const pxPerMeter = height / BAND_HEIGHT;
  const groundY = height - (0 - BAND_BOTTOM) * pxPerMeter;

  // 둘레 위치(0 ~ 1)에서 산 높이(m, 원통 위 높이로 환산)
  function ridgeHeight(u, layer) {
    let best = layer === 'far' ? 120 : 30; // 산 사이에도 낮은 구릉
    for (const peak of PEAKS) {
      const peakU = azimuthToU(peak.azimuth);
      let du = Math.abs(u - peakU);
      du = Math.min(du, 1 - du) * 360; // 각도 차이
      const spread = peak.width * (layer === 'far' ? 1.6 : 1);
      const angularHeight = (peak.height / (peak.distance * 1000)) * RADIUS * HEIGHT_BOOST;
      const scale = layer === 'far' ? 0.75 : 1;
      const shape = Math.exp(-((du / spread) ** 2) * 2.2);
      best = Math.max(best, angularHeight * scale * shape);
    }
    // 능선이 매끈하지 않게 잔물결
    const ripple = Math.sin(u * 371) * 10 + Math.sin(u * 1337 + 1.3) * 6 + Math.sin(u * 97 + 0.4) * 16;
    return Math.max(0, best + ripple);
  }

  for (const [layer, alpha] of [['far', 0.55], ['near', 0.95]]) {
    context.beginPath();
    context.moveTo(0, height);
    for (let x = 0; x <= width; x += 4) {
      const y = groundY - ridgeHeight(x / width, layer) * pxPerMeter;
      context.lineTo(x, y);
    }
    context.lineTo(width, height);
    context.closePath();
    // 산 아래쪽은 투명하게 사라지게 (모형 받침대 아래로 산이 비치지 않게)
    const fill = context.createLinearGradient(0, groundY - 400 * pxPerMeter, 0, height);
    fill.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
    fill.addColorStop(0.75, `rgba(255, 255, 255, ${alpha * 0.9})`);
    fill.addColorStop(1, 'rgba(255, 255, 255, 0)');
    context.fillStyle = fill;
    context.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

/**
 * 방위각(북 0°, 시계 방향) → 원통 텍스처 가로 위치 u (0 ~ 1)
 * three.js 원통은 u = 0 이 +z(남쪽), u 가 커지면 +x(동쪽) 방향으로 돈다.
 */
function azimuthToU(azimuth) {
  const theta = (((180 - azimuth) % 360) + 360) % 360;
  return theta / 360;
}
