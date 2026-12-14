/**
 * 주차: 아파트 단지 주차장 + 단지 안 길·상가 뒷길에 세워 둔 차
 *
 *  - 주차장 통로(OSM service=parking_aisle) 양옆에 직각 주차 칸(2.5m × 5m)을 긋고 차를 세운다
 *  - 그 밖의 단지 안 길·상가 뒷길 한쪽에는 길과 나란한 노변 주차 칸(2.3m × 6m)
 *  - 건물·차도(+인도)·보행로·운동장과 겹치는 칸은 뺀다
 *  - 시간대에 따라 차가 있는 칸 수가 바뀐다 (밤엔 거의 꽉, 평일 낮엔 절반쯤)
 *  - 눈이 오면 주차된 차 지붕·보닛에 눈이 쌓인다
 *
 * 두 단계로 나눈다
 *  1) planParking : 주차 칸 자리만 계산 (도로 쪽에서 "주차 칸 반대편에 인도 깔기"에 쓴다)
 *  2) buildParking: 계산한 자리에 주차 칸과 차를 그린다
 */
import * as THREE from 'three';
import { LAYER, PALETTE } from './config';
import {
  clampToSquare,
  createFlatRect,
  createPath,
  createRandom,
  lerp,
  mergeAll,
  pick,
  samplePath,
  smoothstep,
  toPoints,
} from './geometryHelpers';
import { createSnowyMaterial } from './materials';
import { createCarSurfaceMaterials, createParkedCarGeometries } from './vehicleModels';

const PERPENDICULAR_STALL = { width: 2.5, depth: 5 }; // 직각 주차 칸 (m)
const PARALLEL_STALL = { width: 2.3, length: 6 }; // 노변(평행) 주차 칸 (m)
const LINE_WIDTH = 0.12; // 주차선 폭 (m)
const SIDEWALK_CLEARANCE = 2.8; // 차가 다니는 길에서는 인도 폭만큼 더 떨어져야 한다 (m)
const SUV_SHARE = 0.4; // 주차된 차 중 SUV 비율
const MAX_STALLS = 12000; // 혹시 데이터가 아주 커질 때를 대비한 안전 상한 (넘으면 더 긋지 않는다)

/**
 * 주차 칸에 차가 있는 비율 (0 ~ 1)
 *  - 밤에는 거의 꽉 차고, 아침 출근으로 빠졌다가 저녁 퇴근으로 다시 찬다
 *  - 주말 낮에는 평일 낮보다 많이 남아 있다
 * @param weekday 0 = 일요일 … 6 = 토요일
 */
export function getParkingOccupancy(hour, weekday) {
  const isWeekend = weekday === 0 || weekday === 6;
  const night = 0.92;
  const day = isWeekend ? 0.75 : 0.5;
  const leaving = smoothstep(6.5, 9.5, hour);
  const returning = smoothstep(17, 21, hour);
  return lerp(night, day, leaving * (1 - returning));
}

/**
 * 1) 주차 칸 자리 계산
 * @param data public/town/*.json
 * @param options.obstacles createTownObstacles(data) 결과 (건물·길 색인)
 * @returns {{
 *   stalls: Array,                       // 칸마다 { x, z, dirX, dirZ, length, width, kind }
 *   roadsideSide: Map<number, number>,   // 노변 주차를 한 도로 번호 → 주차한 쪽 (+1 오른쪽 / -1 왼쪽)
 *   isOnStall: (x, z, margin) => boolean // 그 점이 주차 칸 위인지
 * }}
 */
export function planParking(data, { obstacles }) {
  const half = data.meta.size / 2;
  const stallGrid = createStallGrid();
  const stalls = [];
  const roadsideSide = new Map();

  function addStall(stall) {
    stalls.push(stall);
    stallGrid.add(stall);
  }

  // 주차 칸(가운데 x, z / 차 길이 방향 dir / 칸 길이·폭)이 다른 것과 겹치지 않는지
  function isStallClear(x, z, dirX, dirZ, length, width, owner) {
    const sideX = -dirZ;
    const sideZ = dirX;
    const halfLength = length / 2 - 0.2;
    const halfWidth = width / 2 - 0.15;
    const probes = [
      [0, 0],
      [halfLength, halfWidth],
      [halfLength, -halfWidth],
      [-halfLength, halfWidth],
      [-halfLength, -halfWidth],
      [halfLength, 0],
      [-halfLength, 0],
    ];
    for (const [u, v] of probes) {
      const px = x + dirX * u + sideX * v;
      const pz = z + dirZ * u + sideZ * v;
      if (Math.abs(px) > half - 1 || Math.abs(pz) > half - 1) return false; // 디오라마 밖
      if (obstacles.buildings.contains(px, pz) || obstacles.blockedAreas.contains(px, pz)) return false;
      if (obstacles.roads.findCovering(px, pz, 0.3, owner)) return false; // 다른 길 위
      if (obstacles.roads.findCovering(px, pz, SIDEWALK_CLEARANCE, owner, segment => segment.traffic)) return false; // 큰길 인도
      if (obstacles.footways.findCovering(px, pz, 0.2)) return false; // 보행로 위
    }
    return !stallGrid.hasNear(x, z, Math.min(length, width) * 0.9); // 이미 그은 칸과 겹침
  }

  // 주차장 통로 양옆: 통로와 직각으로 세우는 칸
  function addPerpendicularStalls(edge, owner) {
    const path = createPath(toPoints(edge.p));
    const { width, depth } = PERPENDICULAR_STALL;
    const sample = {};
    for (let s = 3; s <= path.length - 3; s += width) {
      samplePath(path, s, sample);
      const sideX = -sample.dirZ;
      const sideZ = sample.dirX;
      for (const sign of [1, -1]) {
        if (stalls.length >= MAX_STALLS) return;
        const offset = edge.w / 2 + depth / 2;
        const x = sample.x + sideX * offset * sign;
        const z = sample.z + sideZ * offset * sign;
        const dirX = sideX * sign; // 차 길이 방향 = 통로 옆 방향
        const dirZ = sideZ * sign;
        if (!isStallClear(x, z, dirX, dirZ, depth, width, owner)) continue;
        addStall({ x, z, dirX, dirZ, length: depth, width, kind: 'perpendicular' });
      }
    }
  }

  // 단지 안 길·상가 뒷길: 길 가장자리 바깥에 길과 나란한 칸 (칸이 더 많이 나오는 한쪽에만)
  function addRoadsideStalls(edge, owner, edgeIndex) {
    const path = createPath(toPoints(edge.p));
    if (path.length < 14) return;
    const { width, length } = PARALLEL_STALL;
    const candidates = { right: [], left: [] };
    const sample = {};
    for (let s = 5; s + 5 <= path.length; s += length) {
      samplePath(path, s, sample);
      const sideX = -sample.dirZ; // 진행 방향의 오른쪽
      const sideZ = sample.dirX;
      for (const [name, sign] of [
        ['right', 1],
        ['left', -1],
      ]) {
        const offset = edge.w / 2 + width / 2;
        const x = sample.x + sideX * offset * sign;
        const z = sample.z + sideZ * offset * sign;
        if (!isStallClear(x, z, sample.dirX, sample.dirZ, length, width, owner)) continue;
        candidates[name].push({ x, z, dirX: sample.dirX, dirZ: sample.dirZ, length, width, kind: 'parallel' });
      }
    }
    const useRight = candidates.right.length >= candidates.left.length;
    const chosen = useRight ? candidates.right : candidates.left;
    if (chosen.length === 0) return;
    roadsideSide.set(edgeIndex, useRight ? 1 : -1);
    for (const stall of chosen) {
      if (stalls.length >= MAX_STALLS) return;
      addStall(stall);
    }
  }

  data.roads.edges.forEach((edge, index) => {
    if (edge.k !== 'service') return;
    const owner = `road:${index}`;
    if (edge.sv === 'parking_aisle') addPerpendicularStalls(edge, owner);
    else if (!edge.t) addRoadsideStalls(edge, owner, index);
  });

  return { stalls, roadsideSide, isOnStall: stallGrid.covers };
}

/**
 * 2) 주차 칸과 주차된 차 그리기
 * @param data public/town/*.json
 * @param options.plan planParking() 결과
 * @param options.maxCars 세워 둘 차 최대 대수 (차가 가장 무거운 부분이라 화면 크기에 따라 줄인다)
 */
export function buildParking(data, { plan, maxCars = Infinity }) {
  const group = new THREE.Group();
  group.name = 'parking';
  const half = data.meta.size / 2;
  const random = createRandom(4242);
  const { stalls } = plan;

  /* ── 주차 칸 바닥 + 흰 주차선 ── */
  const padGeometries = [];
  const lineGeometries = [];
  for (const stall of stalls) {
    padGeometries.push(createFlatRect(stall.x, stall.z, stall.dirX, stall.dirZ, stall.length, stall.width, LAYER.parkingStall));
    addStallLines(lineGeometries, stall);
  }
  addFlatMesh(group, padGeometries, createSnowyMaterial({ color: PALETTE.parkingStall, roughness: 0.92 }, 0.5), half);
  addFlatMesh(group, lineGeometries, createSnowyMaterial({ color: PALETTE.laneWhite, roughness: 0.8 }, 0.4), half);

  /* ── 주차된 차 ── */
  // 칸마다: 차가 있을 차례(threshold, 작을수록 먼저 찬다), 차종, 색, 앞뒤 방향
  // 차례가 빠른 칸부터 maxCars 대까지만 만든다 (그보다 많이 차야 할 시간에는 maxCars 대에서 멈춘다)
  const cars = stalls
    .map(stall => ({
      stall,
      threshold: random(),
      type: random() < SUV_SHARE ? 'suv' : 'car',
      color: new THREE.Color(pick(PALETTE.cars, random)),
      facing: random() < 0.5 ? 1 : -1,
      jitter: (random() - 0.5) * 0.06, // 삐뚤빼뚤 살짝
    }))
    .sort((a, b) => a.threshold - b.threshold)
    .slice(0, maxCars);

  const surfaces = createCarSurfaceMaterials({ snowOnBody: true });
  const fleets = ['car', 'suv'].map(type => createFleet(type, cars, surfaces));
  for (const fleet of fleets) group.add(...fleet.meshes);

  // 시간대에 맞춰 차 수 바꾸기 (threshold 순으로 정렬해 두었으니 count 만 바꾸면 된다)
  let lastOccupancy = -1;
  function setTime(hour, weekday) {
    const occupancy = getParkingOccupancy(hour, weekday);
    if (Math.abs(occupancy - lastOccupancy) < 0.004) return;
    lastOccupancy = occupancy;
    for (const fleet of fleets) {
      let count = 0;
      while (count < fleet.members.length && fleet.members[count].threshold < occupancy) count++;
      for (const mesh of fleet.meshes) mesh.count = count;
    }
  }

  return { group, setTime, stallCount: stalls.length };
}

/* ─────────────────────────────────────────────
 * 도우미
 * ───────────────────────────────────────────── */

/**
 * 주차 칸 격자: 칸 가운데를 기준으로 6m 칸에 나눠 담아
 *  - hasNear: 이 근처에 벌써 칸이 있나? (칸 가운데끼리 거리)
 *  - covers : 이 점이 어떤 칸(직사각형 + margin) 위인가?
 * 를 빨리 확인한다. (칸 반대각선 ≈ 3.2m 라서 둘레 한 칸까지만 보면 된다)
 */
function createStallGrid(cellSize = 6) {
  const cells = new Map();
  const keyOf = (cellX, cellZ) => `${cellX},${cellZ}`;

  function someNearby(x, z, test) {
    const cellX = Math.floor(x / cellSize);
    const cellZ = Math.floor(z / cellSize);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const list = cells.get(keyOf(cellX + dx, cellZ + dz));
        if (list && list.some(test)) return true;
      }
    }
    return false;
  }

  return {
    add(stall) {
      const key = keyOf(Math.floor(stall.x / cellSize), Math.floor(stall.z / cellSize));
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(stall);
    },
    hasNear(x, z, radius) {
      return someNearby(x, z, stall => Math.hypot(stall.x - x, stall.z - z) < radius);
    },
    covers(x, z, margin = 0) {
      return someNearby(x, z, stall => {
        const dx = x - stall.x;
        const dz = z - stall.z;
        const along = dx * stall.dirX + dz * stall.dirZ; // 칸 길이 방향 거리
        const across = -dx * stall.dirZ + dz * stall.dirX; // 칸 폭 방향 거리
        return Math.abs(along) <= stall.length / 2 + margin && Math.abs(across) <= stall.width / 2 + margin;
      });
    },
  };
}

// 주차선: 직각 칸은 양옆 두 줄, 노변 칸은 네 변 테두리
function addStallLines(target, stall) {
  const { x, z, dirX, dirZ, length, width } = stall;
  const sideX = -dirZ;
  const sideZ = dirX;
  const y = LAYER.parkingStall + 0.01;
  for (const sign of [1, -1]) {
    const offset = (sign * width) / 2;
    target.push(createFlatRect(x + sideX * offset, z + sideZ * offset, dirX, dirZ, length, LINE_WIDTH, y));
  }
  if (stall.kind === 'parallel') {
    for (const sign of [1, -1]) {
      const offset = (sign * length) / 2;
      target.push(createFlatRect(x + dirX * offset, z + dirZ * offset, sideX, sideZ, width, LINE_WIDTH, y));
    }
  }
}

// 같은 재질의 납작한 도형들을 하나로 합쳐서 그룹에 넣는다
function addFlatMesh(group, geometries, material, half) {
  const merged = clampToSquare(mergeAll(geometries), half);
  if (!merged) return;
  const mesh = new THREE.Mesh(merged, material);
  mesh.receiveShadow = true;
  group.add(mesh);
}

/**
 * 한 차종(세단 / SUV)의 주차된 차 묶음: 차체·유리·바퀴 InstancedMesh 3개
 * 차를 threshold 순으로 정렬해서 넣어 두면, 앞에서부터 count 대만 보이게 할 수 있다.
 */
function createFleet(type, cars, surfaces) {
  const members = cars.filter(car => car.type === type).sort((a, b) => a.threshold - b.threshold);
  const geometries = createParkedCarGeometries(type);
  const capacity = Math.max(1, members.length);
  const meshes = ['body', 'windows', 'wheels'].map(part => {
    const mesh = new THREE.InstancedMesh(geometries[part], surfaces[part], capacity);
    mesh.castShadow = part === 'body'; // 바퀴·유리는 차체 그림자 안에 들어가서 그림자를 따로 그리지 않는다
    mesh.receiveShadow = part === 'body';
    return mesh;
  });

  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3(1, 1, 1);
  const up = new THREE.Vector3(0, 1, 0);
  members.forEach((car, index) => {
    const { stall } = car;
    // 차 앞(+x)이 칸 방향(facing 에 따라 앞/뒤)을 보게 돌린다
    const yaw = Math.atan2(-stall.dirZ * car.facing, stall.dirX * car.facing) + car.jitter;
    quaternion.setFromAxisAngle(up, yaw);
    position.set(stall.x, LAYER.parkingStall, stall.z);
    matrix.compose(position, quaternion, scale);
    for (const mesh of meshes) mesh.setMatrixAt(index, matrix);
    meshes[0].setColorAt(index, car.color);
  });

  // 모든 칸이 찼을 때 기준으로 경계 구를 계산해 둔다 (count 를 줄여도 화면 밖 판정이 틀리지 않게)
  for (const mesh of meshes) {
    mesh.count = members.length;
    mesh.computeBoundingSphere();
  }
  return { members, meshes };
}
