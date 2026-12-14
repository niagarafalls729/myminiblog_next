/**
 * 디오라마 여러 곳에서 같이 쓰는 도형·경로 도우미
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/* ───────────── 기본 계산 ───────────── */

export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (edge0, edge1, x) => {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
};

// 같은 시드면 항상 같은 순서의 난수 (mulberry32)
export function createRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let r = Math.imul(state ^ (state >>> 15), 1 | state);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

// 배열에서 하나 고르기
export const pick = (list, random) => list[Math.floor(random() * list.length) % list.length];

// [x1, z1, x2, z2, ...] → [{ x, z }, ...]
export function toPoints(flat) {
  const points = [];
  for (let i = 0; i < flat.length; i += 2) points.push({ x: flat[i], z: flat[i + 1] });
  return points;
}

function normalize2(x, z) {
  const length = Math.hypot(x, z) || 1;
  return { x: x / length, z: z / length };
}

/* ───────────── 바닥에 까는 면 ───────────── */

// 납작한 다각형 하나 (y 높이에 깔린다)
export function createFlatPolygon(points, y) {
  // Shape 는 XY 평면에 만들어지므로, 눕혔을 때 z 가 맞도록 y 자리에 -z 를 넣는다
  const shape = new THREE.Shape(points.map(p => new THREE.Vector2(p.x, -p.z)));
  const geometry = new THREE.ShapeGeometry(shape);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, y, 0);
  return geometry;
}

// 납작한 원판 (교차로 모서리를 둥글게 메우는 데 쓴다)
export function createFlatDisc(x, z, radius, y, segments = 18) {
  const geometry = new THREE.CircleGeometry(radius, segments);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(x, y, z);
  return geometry;
}

// 여러 지오메트리를 하나로 합친다 (그리는 횟수를 줄여서 빠르게)
export function mergeAll(geometries) {
  let valid = geometries.filter(Boolean);
  if (valid.length === 0) return null;

  // 인덱스가 있는 도형(원기둥 등)과 없는 도형(RoundedBoxGeometry 등)이 섞여 있으면
  // 합칠 수 없으므로 모두 "인덱스 없음"으로 맞춘다
  const hasIndexed = valid.some(geometry => geometry.index);
  const hasNonIndexed = valid.some(geometry => !geometry.index);
  if (hasIndexed && hasNonIndexed) {
    valid = valid.map(geometry => {
      if (!geometry.index) return geometry;
      const converted = geometry.toNonIndexed();
      geometry.dispose();
      return converted;
    });
  }

  const merged = mergeGeometries(valid, false);
  valid.forEach(geometry => geometry.dispose());
  return merged;
}

/**
 * 받침대 밖으로 삐져나온 꼭짓점을 가장자리로 끌어당긴다.
 * (비스듬히 잘린 도로 끝이 받침대 밖으로 튀어나오지 않게)
 */
export function clampToSquare(geometry, half) {
  if (!geometry) return geometry;
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    position.setX(i, clamp(position.getX(i), -half, half));
    position.setZ(i, clamp(position.getZ(i), -half, half));
  }
  position.needsUpdate = true;
  return geometry;
}

/**
 * 선을 따라 일정한 폭의 띠(도로, 인도, 개천)를 만든다.
 * 꺾이는 곳은 두 변의 법선을 평균내서(마이터) 이어 붙인다.
 */
export function createRibbon(points, width, y) {
  if (points.length < 2) return null;
  const half = width / 2;
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  let along = 0;

  for (let i = 0; i < points.length; i++) {
    const prev = points[i - 1];
    const current = points[i];
    const next = points[i + 1];
    const dirIn = prev ? normalize2(current.x - prev.x, current.z - prev.z) : null;
    const dirOut = next ? normalize2(next.x - current.x, next.z - current.z) : null;

    let side;
    let miterScale = 1;
    if (dirIn && dirOut) {
      const sideIn = { x: -dirIn.z, z: dirIn.x };
      const sideOut = { x: -dirOut.z, z: dirOut.x };
      side = normalize2(sideIn.x + sideOut.x, sideIn.z + sideOut.z);
      // 많이 꺾일수록 바깥으로 길게 빼야 폭이 유지된다 (너무 뾰족해지지 않게 2배까지만)
      miterScale = 1 / Math.max(side.x * sideIn.x + side.z * sideIn.z, 0.5);
    } else {
      const dir = dirIn || dirOut;
      side = { x: -dir.z, z: dir.x };
    }

    if (prev) along += Math.hypot(current.x - prev.x, current.z - prev.z);
    const offset = half * miterScale;
    positions.push(current.x + side.x * offset, y, current.z + side.z * offset);
    positions.push(current.x - side.x * offset, y, current.z - side.z * offset);
    normals.push(0, 1, 0, 0, 1, 0);
    uvs.push(along / width, 0, along / width, 1);

    if (i > 0) {
      const base = (i - 1) * 2;
      // 위에서 봤을 때 앞면이 위(+y)를 보도록 감는 순서
      indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  return geometry;
}

// 납작한 직사각형 하나 (중심, 방향, 길이, 폭). 차선 점선·횡단보도 줄무늬에 쓴다
export function createFlatRect(cx, cz, dirX, dirZ, length, width, y) {
  const hl = length / 2;
  const hw = width / 2;
  const sx = -dirZ;
  const sz = dirX;
  const corners = [
    [cx - dirX * hl + sx * hw, cz - dirZ * hl + sz * hw],
    [cx + dirX * hl + sx * hw, cz + dirZ * hl + sz * hw],
    [cx - dirX * hl - sx * hw, cz - dirZ * hl - sz * hw],
    [cx + dirX * hl - sx * hw, cz + dirZ * hl - sz * hw],
  ];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(corners.flatMap(([x, z]) => [x, y, z]), 3)
  );
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
  geometry.setIndex([0, 1, 2, 2, 1, 3]);
  return geometry;
}

/* ───────────── 경로 (차·사람이 따라 움직이는 선) ───────────── */

/**
 * 선을 오른쪽(+) 또는 왼쪽(-)으로 평행 이동한다.
 * "오른쪽" = 선의 진행 방향을 바라봤을 때 오른쪽 (한국은 우측통행)
 */
export function offsetPolyline(points, offset) {
  if (offset === 0) return points.map(p => ({ x: p.x, z: p.z }));
  return points.map((current, i) => {
    const prev = points[i - 1];
    const next = points[i + 1];
    const dirIn = prev ? normalize2(current.x - prev.x, current.z - prev.z) : null;
    const dirOut = next ? normalize2(next.x - current.x, next.z - current.z) : null;
    let side;
    let miterScale = 1;
    if (dirIn && dirOut) {
      const sideIn = { x: -dirIn.z, z: dirIn.x };
      const sideOut = { x: -dirOut.z, z: dirOut.x };
      side = normalize2(sideIn.x + sideOut.x, sideIn.z + sideOut.z);
      miterScale = 1 / Math.max(side.x * sideIn.x + side.z * sideIn.z, 0.5);
    } else {
      const dir = dirIn || dirOut;
      side = { x: -dir.z, z: dir.x };
    }
    return { x: current.x + side.x * offset * miterScale, z: current.z + side.z * offset * miterScale };
  });
}

// 경로 만들기: 점마다 "처음부터 여기까지의 거리"를 미리 계산해 둔다
export function createPath(points) {
  const cumulative = [0];
  for (let i = 1; i < points.length; i++) {
    cumulative.push(cumulative[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z));
  }
  return { points, cumulative, length: cumulative[cumulative.length - 1] };
}

/**
 * 경로 위 거리 s 지점의 위치와 진행 방향을 out 에 담는다.
 * (매 프레임 수백 번 부르므로 새 객체를 만들지 않고 out 을 재사용한다)
 */
export function samplePath(path, s, out) {
  const { points, cumulative, length } = path;
  const distance = clamp(s, 0, length);

  // 이진 탐색으로 s 가 들어 있는 구간을 찾는다
  let low = 0;
  let high = cumulative.length - 1;
  while (high - low > 1) {
    const mid = (low + high) >> 1;
    if (cumulative[mid] <= distance) low = mid;
    else high = mid;
  }
  const a = points[low];
  const b = points[high];
  const segmentLength = cumulative[high] - cumulative[low] || 1;
  const t = (distance - cumulative[low]) / segmentLength;
  out.x = a.x + (b.x - a.x) * t;
  out.z = a.z + (b.z - a.z) * t;
  out.dirX = (b.x - a.x) / segmentLength;
  out.dirZ = (b.z - a.z) / segmentLength;
  return out;
}

// 두 각도 사이를 가장 짧은 쪽으로 보간한다 (방향 전환을 부드럽게)
export function lerpAngle(from, to, t) {
  let delta = to - from;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  return from + delta * t;
}

/* ───────────── 텍스처 ───────────── */

// 가운데가 밝고 바깥으로 갈수록 투명해지는 동그라미 (불빛 번짐, 그림자에 쓴다)
export function createRadialTexture(innerColor = 'rgba(255,255,255,1)', outerColor = 'rgba(255,255,255,0)', size = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, innerColor);
  gradient.addColorStop(1, outerColor);
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * 바닥 무늬 텍스처용 UV: 월드 좌표(x, z)를 그대로 써서 무늬 크기가 어디서나 같게 한다.
 * @param tileSize 텍스처 한 장이 덮는 실제 길이(m)
 * @param angle 무늬를 돌릴 각도(rad). 동네 도로 격자 방향에 맞추면 보도블록 줄이 길과 나란해진다
 */
export function applyPlanarUVs(geometry, tileSize, angle = 0) {
  if (!geometry) return geometry;
  const position = geometry.attributes.position;
  const uvs = new Float32Array(position.count * 2);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const z = position.getZ(i);
    uvs[i * 2] = (x * cos + z * sin) / tileSize;
    uvs[i * 2 + 1] = (-x * sin + z * cos) / tileSize;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return geometry;
}

/**
 * 꼭짓점 4개([x, z] 순서대로 한 바퀴)로 납작한 사각형을 만든다 (과속방지턱 사선 줄무늬 등).
 * 위(+y)에서 봤을 때 앞면이 되도록 감는 방향을 맞춘다.
 */
export function createFlatQuad(corners, y) {
  const [a, b, c] = corners;
  // 첫 삼각형(a, b, c)의 법선이 위를 보는지: (b - a) × (c - a) 의 y 성분
  const facesUp = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) > 0;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(corners.flatMap(([x, z]) => [x, y, z]), 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  geometry.setIndex(facesUp ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]);
  return geometry;
}
