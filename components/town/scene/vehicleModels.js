/**
 * 차 모양 (도로를 달리는 차와 주차된 차가 같이 쓴다)
 *  - 모델 좌표: +x 가 앞, 바닥이 y = 0, 단위 m
 *  - 세단·SUV 는 옆모습 윤곽선을 밀어내서(Extrude) 보닛·앞유리 모양을 낸다
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { SCALE } from './config';
import { mergeAll } from './geometryHelpers';
import { createSnowyMaterial } from './materials';

/**
 * 차 표면 재질: 차체(흰색 바탕 + 차마다 색을 입힌다), 유리(어두운 틴팅), 타이어
 * @param snowOnBody 주차된 차처럼 눈이 오면 지붕·보닛이 하얗게 덮이게 할지
 */
export function createCarSurfaceMaterials({ snowOnBody = false } = {}) {
  const bodyParameters = { color: '#ffffff', roughness: 0.38, metalness: 0.08 };
  const windowParameters = { color: '#2c3a46', roughness: 0.16, metalness: 0.3 };
  return {
    body: snowOnBody ? createSnowyMaterial(bodyParameters, 0.9) : new THREE.MeshStandardMaterial(bodyParameters),
    windows: snowOnBody ? createSnowyMaterial(windowParameters, 0.6) : new THREE.MeshStandardMaterial(windowParameters),
    wheels: new THREE.MeshStandardMaterial({ color: '#1f2124', roughness: 0.9 }),
  };
}

// 차 종류별 크기(m, 배율 적용 전)와 속도 성향 (우리나라 실제 차 크기 기준)
//  - car: 중형 세단 (길이 4.6m, 폭 1.84m, 높이 1.45m)
//  - suv: 중형 SUV (길이 4.7m, 폭 1.9m, 높이 1.7m)
//  - taxi: 중형 세단 택시 + 지붕 표시등
//  - bus: 저상 시내버스 (길이 11m, 폭 2.49m, 높이 3.2m)
export const VEHICLE_SPECS = {
  car: { length: 4.6, scale: SCALE.vehicle, speedFactor: 1 },
  suv: { length: 4.7, scale: SCALE.vehicle, speedFactor: 1 },
  taxi: { length: 4.6, scale: SCALE.vehicle, speedFactor: 1.06 },
  bus: { length: 11, scale: SCALE.vehicle, speedFactor: 0.85 },
};

function roundedBox(width, height, depth, radius, x = 0, y = 0, z = 0) {
  const geometry = new RoundedBoxGeometry(width, height, depth, 2, radius);
  geometry.translate(x, y, z);
  return geometry;
}

function wheelSet(radius, width, positions, segments = 12) {
  return mergeAll(
    positions.map(([x, z]) => {
      const wheel = new THREE.CylinderGeometry(radius, radius, width, segments);
      wheel.rotateX(Math.PI / 2);
      wheel.translate(x, radius, z);
      return wheel;
    })
  );
}

/**
 * 옆모습 윤곽선(x: 앞뒤, y: 높이)을 폭(width)만큼 밀어낸 도형.
 * 세단의 낮은 보닛·트렁크나 비스듬한 앞유리를 상자보다 실제에 가깝게 만들 수 있다.
 */
function sideProfile(points, width) {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
  geometry.translate(0, 0, -width / 2);
  geometry.computeVertexNormals();
  return geometry;
}

// 세단 (택시도 같은 모양): 앞이 +x
function createSedanParts(wheelSegments = 12) {
  return {
    // 차체: 범퍼 → 보닛 → (앞유리 자리) → 트렁크
    body: mergeAll([
      sideProfile(
        [
          [-2.3, 0.3],
          [2.26, 0.3],
          [2.32, 0.56],
          [2.22, 0.78],
          [1.0, 0.93],
          [-1.5, 0.95],
          [-2.22, 0.9],
          [-2.32, 0.62],
        ],
        1.84
      ),
      boxAt(1.25, 0.06, 1.5, -0.38, 1.415, 0), // 지붕
    ]),
    // 유리: 비스듬한 앞유리 + 옆창 + 뒷유리
    windows: sideProfile(
      [
        [1.02, 0.92],
        [0.24, 1.39],
        [-0.98, 1.4],
        [-1.56, 0.94],
      ],
      1.6
    ),
    wheels: wheelSet(
      0.33,
      0.24,
      [
        [1.4, 0.8],
        [1.4, -0.8],
        [-1.4, 0.8],
        [-1.4, -0.8],
      ],
      wheelSegments
    ),
    headlights: mergeAll([0.62, -0.62].map(z => boxAt(0.06, 0.1, 0.34, 2.3, 0.7, z))),
    taillights: mergeAll([0.6, -0.6].map(z => boxAt(0.06, 0.12, 0.44, -2.31, 0.78, z))),
  };
}

// SUV: 보닛이 높고 뒤가 거의 수직으로 떨어진다
function createSuvParts(wheelSegments = 12) {
  return {
    body: mergeAll([
      sideProfile(
        [
          [-2.35, 0.36],
          [2.32, 0.36],
          [2.38, 0.66],
          [2.28, 0.96],
          [1.22, 1.06],
          [-2.26, 1.08],
          [-2.37, 0.76],
        ],
        1.9
      ),
      boxAt(2.5, 0.07, 1.62, -0.78, 1.665, 0), // 지붕
      boxAt(2.2, 0.05, 0.05, -0.85, 1.72, 0.7), // 루프랙
      boxAt(2.2, 0.05, 0.05, -0.85, 1.72, -0.7),
    ]),
    windows: sideProfile(
      [
        [1.24, 1.04],
        [0.5, 1.63],
        [-2.05, 1.64],
        [-2.24, 1.1],
      ],
      1.66
    ),
    wheels: wheelSet(
      0.37,
      0.26,
      [
        [1.45, 0.82],
        [1.45, -0.82],
        [-1.45, 0.82],
        [-1.45, -0.82],
      ],
      wheelSegments
    ),
    headlights: mergeAll([0.66, -0.66].map(z => boxAt(0.06, 0.12, 0.36, 2.34, 0.86, z))),
    taillights: mergeAll([0.66, -0.66].map(z => boxAt(0.06, 0.2, 0.3, -2.36, 0.95, z))),
  };
}

// 저상 시내버스
function createBusParts() {
  return {
    body: mergeAll([
      roundedBox(11, 2.75, 2.49, 0.16, 0, 1.695, 0),
      roundedBox(5.2, 0.24, 1.9, 0.08, -1, 3.18, 0), // 지붕 위 가스통·냉방기 덮개
    ]),
    windows: mergeAll([
      boxAt(9.4, 1.05, 2.52, -0.55, 2.2, 0), // 옆 창 (양쪽)
      boxAt(0.06, 1.75, 2.3, 5.5, 1.92, 0), // 앞유리
      boxAt(0.06, 0.8, 2.1, -5.5, 2.35, 0), // 뒷유리
    ]),
    wheels: wheelSet(0.5, 0.3, [
      [3.3, 1.0],
      [3.3, -1.0],
      [-2.6, 1.0],
      [-2.6, -1.0],
    ]),
    headlights: mergeAll([0.9, -0.9].map(z => boxAt(0.06, 0.18, 0.4, 5.51, 0.75, z))),
    taillights: mergeAll([1.0, -1.0].map(z => boxAt(0.06, 0.32, 0.28, -5.51, 1.05, z))),
  };
}

export function createVehicleGeometries(type) {
  const spec = VEHICLE_SPECS[type];
  let parts;
  if (type === 'bus') parts = createBusParts();
  else if (type === 'suv') parts = createSuvParts();
  else parts = createSedanParts();

  // 택시 지붕 표시등
  if (type === 'taxi') parts.sign = roundedBox(0.55, 0.2, 0.3, 0.05, -0.35, 1.54, 0);

  // 헤드라이트가 땅에 비치는 불빛 (밤에만)
  const beam = new THREE.PlaneGeometry(9, 5);
  beam.rotateX(-Math.PI / 2);
  beam.translate(spec.length / 2 + 4.5, 0.14, 0);
  parts.beam = beam;

  // 배율을 도형에 미리 적용 (인스턴스 행렬은 위치·회전만)
  for (const geometry of Object.values(parts)) geometry.scale(spec.scale, spec.scale, spec.scale);
  return parts;
}

function boxAt(width, height, depth, x, y, z) {
  const geometry = new THREE.BoxGeometry(width, height, depth);
  geometry.translate(x, y, z);
  return geometry;
}

/**
 * 주차된 차 모양 (차체·유리·바퀴만, 바퀴 면 수를 줄여 가볍게)
 * @param type 'car'(세단) | 'suv'
 */
export function createParkedCarGeometries(type) {
  const parts = type === 'suv' ? createSuvParts(6) : createSedanParts(6); // 바퀴는 차체에 거의 가려져서 6각형이면 충분
  parts.headlights.dispose();
  parts.taillights.dispose();
  const spec = VEHICLE_SPECS[type];
  const result = { body: parts.body, windows: parts.windows, wheels: parts.wheels };
  for (const geometry of Object.values(result)) geometry.scale(spec.scale, spec.scale, spec.scale);
  return result;
}
