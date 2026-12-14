/**
 * 거리 시설물 · 공원 시설
 *  - 볼라드     : 큰길 횡단보도 양끝 인도 위 낮은 기둥
 *  - 소화전     : 큰길 인도 가장자리, 130m 쯤마다
 *  - 벤치       : 공원 산책로·광장 옆
 *  - 단지 보행등 : 아파트 단지 생울타리 틈(드나드는 곳), 공원 산책로 옆 (밤에 켜짐)
 *  - 보안등      : 골목길·단지 안 길 (밤에 켜짐)
 *  - 놀이터 기구 : 미끄럼틀, 그네
 *  - 정자       : 큰 공원 안
 *  - 운동장     : 흰 경기장 선 + 축구 골대(큰 곳) / 농구 골대(작은 곳)
 *
 * 놓기 전에 건물·도로·보행로·주차 칸·이미 놓은 시설물과 겹치지 않는지 확인한다.
 */
import * as THREE from 'three';
import { getRoadCategory } from './buildRoads';
import { LAYER, PALETTE } from './config';
import {
  clampToSquare,
  createFlatRect,
  createPath,
  createRadialTexture,
  createRandom,
  mergeAll,
  samplePath,
  toPoints,
} from './geometryHelpers';
import { createSnowyMaterial } from './materials';
import { isPointInPolygon } from './spatialIndex';

const UP = new THREE.Vector3(0, 1, 0);
const LINE_WIDTH = 0.12; // 운동장 선 폭 (m)

// 시설물 간격 (m)
const SPACING = {
  hydrant: 130,
  bench: 28,
  parkLamp: 24,
  alleyLamp: 30,
  complexRoadLamp: 34,
};

/**
 * @param data public/town/*.json
 * @param options.obstacles createTownObstacles(data) 결과
 * @param options.parkingPlan planParking() 결과 (주차 칸 위에는 놓지 않는다)
 * @param options.roads buildRoads() 결과 (walkEdges: 보행로 종류, hedgeGaps: 생울타리 틈)
 * @returns {{ group, setNight }}
 */
export function buildStreetFurniture(data, { obstacles, parkingPlan, roads }) {
  const group = new THREE.Group();
  group.name = 'streetFurniture';
  const half = data.meta.size / 2;
  const random = createRandom(909);
  const spots = createSpotChecker(data, obstacles, parkingPlan, half);
  const roadEdges = data.roads.edges.map((edge, index) => ({
    ...edge,
    owner: `road:${index}`,
    category: getRoadCategory(edge),
    points: toPoints(edge.p),
  }));

  // 1) 큰길 시설물
  group.add(createInstances(createBollardGeometry(), createVertexColorMaterial(0.6), placeBollards(data.crossings, spots)));
  group.add(createInstances(createHydrantGeometry(), createVertexColorMaterial(0.5), placeHydrants(roadEdges, spots)));

  // 2) 공원·광장 벤치
  group.add(createInstances(createBenchGeometry(), createVertexColorMaterial(0.8, 0.8), placeBenches(roads.walkEdges, spots)));

  // 3) 밤에 켜지는 등 (단지 보행등, 공원 보행등, 골목 보안등, 단지 안 길 보안등)
  const lamps = createLamps(placeLamps({ roadEdges, roads, parkingPlan, spots, random }));
  group.add(lamps.group);

  // 4) 놀이터 · 정자 · 운동장
  const areas = data.areas.map(area => ({ ...area, points: toPoints(area.p) }));
  group.add(createInstances(createSlideGeometry(), createVertexColorMaterial(0.6, 0.6), placePlaygroundItems(areas, spots, 'slide', random)));
  group.add(createInstances(createSwingGeometry(), createVertexColorMaterial(0.6, 0.6), placePlaygroundItems(areas, spots, 'swing', random)));
  group.add(createInstances(createPavilionGeometry(), createVertexColorMaterial(0.85, 1), placePavilions(areas, spots, random)));
  group.add(createPitches(areas, half));

  return { group, setNight: lamps.setNight };
}

/* ─────────────────────────────────────────────
 * 자리 확인
 * ───────────────────────────────────────────── */

/**
 * 시설물을 놓아도 되는 자리인지 확인하고, 놓은 자리를 기억한다.
 *  - isFree(x, z, radius, options): 건물·막힌 땅·도로·보행로·주차 칸·이미 놓은 시설물과 겹치지 않으면 true
 *  - take(x, z, radius): 그 자리를 차지했다고 기록
 */
function createSpotChecker(data, obstacles, parkingPlan, half) {
  const cellSize = 8;
  const cells = new Map();
  const keyOf = (cellX, cellZ) => `${cellX},${cellZ}`;

  // 나무 위치 (정자·벤치가 나무와 겹치지 않게)
  const trees = new Map();
  for (let i = 0; i < data.trees.length; i += 4) {
    const key = keyOf(Math.floor(data.trees[i] / cellSize), Math.floor(data.trees[i + 1] / cellSize));
    if (!trees.has(key)) trees.set(key, []);
    trees.get(key).push({ x: data.trees[i], z: data.trees[i + 1] });
  }

  function isNearPoint(map, x, z, radius) {
    const cellX = Math.floor(x / cellSize);
    const cellZ = Math.floor(z / cellSize);
    const reach = Math.ceil(radius / cellSize);
    for (let dx = -reach; dx <= reach; dx++) {
      for (let dz = -reach; dz <= reach; dz++) {
        const list = map.get(keyOf(cellX + dx, cellZ + dz));
        if (list && list.some(point => Math.hypot(point.x - x, point.z - z) < radius + (point.radius || 0))) return true;
      }
    }
    return false;
  }

  /**
   * @param options.allowFootway 보행로 위여도 된다 (생울타리 틈처럼 보행로 바로 옆)
   * @param options.ignoreRoad 이 도로(owner)는 겹쳐도 된다
   * @param options.treeClearance 나무와 이만큼 떨어져야 한다 (0 이면 확인 안 함)
   * @param options.allowBlockedArea 놀이터·운동장 안이어도 된다 (놀이터 기구)
   */
  function isFree(x, z, radius, { allowFootway = false, ignoreRoad = null, treeClearance = 0, allowBlockedArea = false } = {}) {
    if (Math.abs(x) > half - 1 || Math.abs(z) > half - 1) return false;
    for (const [dx, dz] of [[0, 0], [radius, 0], [-radius, 0], [0, radius], [0, -radius]]) {
      if (obstacles.buildings.contains(x + dx, z + dz)) return false;
    }
    if (!allowBlockedArea && obstacles.blockedAreas.contains(x, z)) return false;
    if (obstacles.roads.findCovering(x, z, radius, ignoreRoad)) return false;
    if (!allowFootway && obstacles.footways.findCovering(x, z, radius)) return false;
    if (parkingPlan.isOnStall(x, z, radius)) return false;
    if (isNearPoint(cells, x, z, radius)) return false;
    if (treeClearance > 0 && isNearPoint(trees, x, z, treeClearance)) return false;
    return true;
  }

  function take(x, z, radius) {
    const key = keyOf(Math.floor(x / cellSize), Math.floor(z / cellSize));
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push({ x, z, radius });
  }

  return { isFree, take };
}

// 다각형 안에서 가장자리에서 margin 이상 떨어진 빈자리를 tries 번 찾아본다
function findSpotInArea(points, margin, random, isOk, tries = 40) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const point of points) {
    minX = Math.min(minX, point.x);
    maxX = Math.max(maxX, point.x);
    minZ = Math.min(minZ, point.z);
    maxZ = Math.max(maxZ, point.z);
  }
  for (let i = 0; i < tries; i++) {
    const x = minX + random() * (maxX - minX);
    const z = minZ + random() * (maxZ - minZ);
    if (!isPointInPolygon(x, z, points)) continue;
    if (distanceToOutline(x, z, points) < margin) continue;
    if (isOk(x, z)) return { x, z };
  }
  return null;
}

function distanceToOutline(x, z, points) {
  let best = Infinity;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[j];
    const b = points[i];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const lengthSquared = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / lengthSquared));
    best = Math.min(best, Math.hypot(a.x + dx * t - x, a.z + dz * t - z));
  }
  return best;
}

function polygonArea(points) {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    sum += a.x * b.z - b.x * a.z;
  }
  return Math.abs(sum / 2);
}

// 방향(dirX, dirZ)을 보는 회전각: 모델의 +x 가 그 방향을 보게 한다
const yawOf = (dirX, dirZ) => Math.atan2(-dirZ, dirX);

/* ─────────────────────────────────────────────
 * 모델 만들기 도우미 (색 입힌 상자·원기둥을 합친다)
 * ───────────────────────────────────────────── */

// 도형 전체를 한 색으로 칠한다 (vertexColors 재질에서 쓴다)
function paint(geometry, color) {
  const shade = new THREE.Color(color);
  const count = geometry.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colors.set([shade.r, shade.g, shade.b], i * 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

function box(width, height, depth, color, x = 0, y = 0, z = 0, rotation = null) {
  const geometry = new THREE.BoxGeometry(width, height, depth);
  if (rotation) geometry.rotateX(rotation.x || 0).rotateY(rotation.y || 0).rotateZ(rotation.z || 0);
  geometry.translate(x, y, z);
  return paint(geometry, color);
}

function cylinder(radiusTop, radiusBottom, height, color, x = 0, y = 0, z = 0, segments = 8) {
  const geometry = new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments);
  geometry.translate(x, y, z);
  return paint(geometry, color);
}

function createVertexColorMaterial(roughness, snow = 0) {
  const parameters = { color: '#ffffff', vertexColors: true, roughness };
  return snow > 0 ? createSnowyMaterial(parameters, snow) : new THREE.MeshStandardMaterial(parameters);
}

/**
 * 같은 모델을 여러 자리에 (InstancedMesh)
 * @param placements [{ x, y, z, yaw, scale? }]
 */
function createInstances(geometry, material, placements) {
  if (placements.length === 0) return new THREE.Group();
  const mesh = new THREE.InstancedMesh(geometry, material, placements.length);
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  placements.forEach((item, index) => {
    quaternion.setFromAxisAngle(UP, item.yaw || 0);
    scale.setScalar(item.scale || 1);
    matrix.compose(new THREE.Vector3(item.x, item.y, item.z), quaternion, scale);
    mesh.setMatrixAt(index, matrix);
  });
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/* ─────────────────────────────────────────────
 * 1. 볼라드 · 소화전
 * ───────────────────────────────────────────── */

// 볼라드: 진회색 기둥 + 둥근 머리 + 흰 반사띠
function createBollardGeometry() {
  const gray = '#5d6168';
  const head = new THREE.SphereGeometry(0.09, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2);
  head.translate(0, 0.85, 0);
  return mergeAll([
    cylinder(0.09, 0.11, 0.85, gray, 0, 0.425, 0),
    paint(head, gray),
    cylinder(0.106, 0.106, 0.08, '#e9e7df', 0, 0.68, 0),
  ]);
}

// 큰길 횡단보도 양끝, 인도 위에 3개씩 (점자블록 뒤쪽)
function placeBollards(crossings, spots) {
  const placements = [];
  for (const crossing of crossings) {
    if (crossing.w < 9) continue;
    const dirX = Math.cos(crossing.a);
    const dirZ = Math.sin(crossing.a);
    const sideX = -dirZ;
    const sideZ = dirX;
    const span = Math.max(3, Math.floor(crossing.w / 1.1)) * 1.1;
    for (const sign of [1, -1]) {
      for (const along of [-1.5, 0, 1.5]) {
        const across = sign * (span / 2 + 1.3);
        const x = crossing.x + dirX * along + sideX * across;
        const z = crossing.z + dirZ * along + sideZ * across;
        if (!spots.isFree(x, z, 0.15, { allowFootway: true })) continue;
        spots.take(x, z, 0.15);
        placements.push({ x, y: LAYER.sidewalk, z, yaw: 0 });
      }
    }
  }
  return placements;
}

function createHydrantGeometry() {
  const red = '#c4372f';
  const cap = new THREE.SphereGeometry(0.17, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2);
  cap.translate(0, 0.62, 0);
  const nozzle = new THREE.CylinderGeometry(0.06, 0.06, 0.44, 8);
  nozzle.rotateZ(Math.PI / 2).translate(0, 0.42, 0);
  return mergeAll([
    cylinder(0.24, 0.26, 0.08, red, 0, 0.04, 0, 10), // 받침
    cylinder(0.15, 0.17, 0.58, red, 0, 0.33, 0, 10), // 몸통
    paint(cap, red),
    paint(nozzle, '#d9d6cf'), // 양옆 연결구 (은색)
  ]);
}

// 큰길 인도 가장자리(차도 쪽)에 일정 간격으로
function placeHydrants(roadEdges, spots) {
  const placements = [];
  const sample = {};
  roadEdges.forEach((edge, index) => {
    if (edge.category !== 'main') return;
    const path = createPath(edge.points);
    const sign = index % 2 === 0 ? 1 : -1;
    for (let s = 40; s < path.length - 20; s += SPACING.hydrant) {
      samplePath(path, s, sample);
      const offset = sign * (edge.w / 2 + 0.6);
      const x = sample.x - sample.dirZ * offset;
      const z = sample.z + sample.dirX * offset;
      if (!spots.isFree(x, z, 0.35, { allowFootway: true })) continue;
      spots.take(x, z, 0.4);
      placements.push({ x, y: LAYER.sidewalk, z, yaw: yawOf(sample.dirX, sample.dirZ) });
    }
  });
  return placements;
}

/* ─────────────────────────────────────────────
 * 2. 벤치
 * ───────────────────────────────────────────── */

// 나무 앉는 판 + 등받이 + 철제 다리. 모델 기준: +x 가 긴 쪽, +z 가 앉는 사람이 보는 쪽(앞)
function createBenchGeometry() {
  const wood = '#8b6648';
  const metal = '#45494f';
  return mergeAll([
    box(1.7, 0.07, 0.46, wood, 0, 0.45, 0),
    box(1.7, 0.36, 0.06, wood, 0, 0.72, -0.24, { x: -0.18 }),
    box(0.07, 0.45, 0.46, metal, -0.7, 0.225, 0),
    box(0.07, 0.45, 0.46, metal, 0.7, 0.225, 0),
  ]);
}

// 공원 산책로(마사토)·광장 길 옆에, 길을 바라보게
function placeBenches(walkEdges, spots) {
  const placements = [];
  const sample = {};
  walkEdges.forEach((edge, index) => {
    if (edge.style !== 'gravel' && edge.style !== 'plaza') return;
    const path = createPath(edge.points);
    let sign = index % 2 === 0 ? 1 : -1;
    for (let s = 10; s < path.length - 6; s += SPACING.bench) {
      samplePath(path, s, sample);
      sign = -sign; // 왼쪽·오른쪽 번갈아
      // 벤치 가운데가 길 가장자리에서 1m (반지름 0.7m 로 확인하면 자기 길과는 겹치지 않는다)
      const offset = sign * (edge.w / 2 + 1.0);
      const x = sample.x - sample.dirZ * offset;
      const z = sample.z + sample.dirX * offset;
      if (!spots.isFree(x, z, 0.7, { treeClearance: 1.2 })) continue;
      spots.take(x, z, 1.1);
      // 모델 +z(앞)가 길 쪽을 보게: 오른쪽(+)에 놓였으면 반 바퀴 돌린다
      const yaw = yawOf(sample.dirX, sample.dirZ) + (sign > 0 ? Math.PI : 0);
      placements.push({ x, y: edge.style === 'plaza' ? LAYER.plaza : LAYER.park, z, yaw });
    }
  });
  return placements;
}

/* ─────────────────────────────────────────────
 * 3. 밤에 켜지는 등
 * ───────────────────────────────────────────── */

/**
 * 등 자리 모으기 → [{ x, y, z, yaw, type: 'garden' | 'alley' }]
 *  - garden: 낮은 보행등 (3.4m). 단지 생울타리 틈, 공원 산책로 옆
 *  - alley : 팔 달린 보안등 (6.5m). 골목길, 단지 안 길. 팔이 도로 쪽을 본다
 */
function placeLamps({ roadEdges, roads, parkingPlan, spots, random }) {
  const placements = [];
  const sample = {};
  // 같은 종류 등끼리 minDistance 보다 가까우면 세우지 않는다
  const isFarFromLamps = (x, z, type, minDistance) =>
    placements.every(item => item.type !== type || Math.hypot(item.x - x, item.z - z) >= minDistance);
  const addLamp = (lamp, minDistance) => {
    if (!isFarFromLamps(lamp.x, lamp.z, lamp.type, minDistance)) return;
    spots.take(lamp.x, lamp.z, 0.4);
    placements.push(lamp);
  };

  // 단지 생울타리 틈: 셋 중 하나 꼴로
  for (const gap of roads.hedgeGaps) {
    if (random() > 0.34) continue;
    if (!spots.isFree(gap.x, gap.z, 0.3, { allowFootway: true })) continue;
    addLamp({ x: gap.x, y: LAYER.footway, z: gap.z, yaw: 0, type: 'garden' }, 9);
  }

  // 공원 산책로 옆
  roads.walkEdges.forEach((edge, index) => {
    if (edge.style !== 'gravel') return;
    const path = createPath(edge.points);
    let sign = index % 2 === 0 ? -1 : 1;
    for (let s = 16; s < path.length - 6; s += SPACING.parkLamp) {
      samplePath(path, s, sample);
      sign = -sign;
      const offset = sign * (edge.w / 2 + 0.45);
      const x = sample.x - sample.dirZ * offset;
      const z = sample.z + sample.dirX * offset;
      if (!spots.isFree(x, z, 0.3, { treeClearance: 0.8 })) continue;
      addLamp({ x, y: LAYER.park, z, yaw: 0, type: 'garden' }, 9);
    }
  });

  // 골목길 · 단지 안 길 보안등
  roadEdges.forEach((edge, index) => {
    const isAlley = edge.category === 'alley';
    const isComplexRoad = edge.category === 'service' && edge.sv !== 'parking_aisle' && !edge.t;
    if (!isAlley && !isComplexRoad) return;
    const path = createPath(edge.points);
    const spacing = isAlley ? SPACING.alleyLamp : SPACING.complexRoadLamp;
    if (path.length < spacing * 0.8) return;
    // 단지 안 길은 주차 칸 반대쪽(인도 쪽)에, 골목길은 양쪽 번갈아
    const parkingSide = parkingPlan.roadsideSide.get(index);
    let sign = parkingSide ? -parkingSide : 1;
    for (let s = spacing / 2; s < path.length - 4; s += spacing) {
      samplePath(path, s, sample);
      if (isAlley) sign = -sign;
      const offset = sign * (edge.w / 2 + (isAlley ? 0.9 : 0.35));
      const x = sample.x - sample.dirZ * offset;
      const z = sample.z + sample.dirX * offset;
      if (!spots.isFree(x, z, 0.3, { allowFootway: true, ignoreRoad: edge.owner })) continue;
      // 팔(+x)이 도로 가운데 쪽을 보게
      const toRoadX = sample.dirZ * sign;
      const toRoadZ = -sample.dirX * sign;
      addLamp({ x, y: isAlley ? LAYER.alleyEdge : LAYER.footway, z, yaw: yawOf(toRoadX, toRoadZ), type: 'alley' }, spacing * 0.6);
    }
  });
  return placements;
}

// 등 모델 + 전구 + 바닥 불빛. setNight 로 켜고 끈다
function createLamps(placements) {
  const group = new THREE.Group();
  if (placements.length === 0) return { group, setNight: () => {} };

  const poleColor = '#41464c';
  // 낮은 보행등: 기둥 + 등갓
  const gardenGeometry = mergeAll([
    cylinder(0.05, 0.07, 3.3, poleColor, 0, 1.65, 0),
    cylinder(0.24, 0.12, 0.16, poleColor, 0, 3.62, 0, 10), // 등갓
  ]);
  // 보안등: 기둥 + 팔 + 등 머리
  const alleyGeometry = mergeAll([
    cylinder(0.07, 0.1, 6.4, poleColor, 0, 3.2, 0),
    box(1.4, 0.08, 0.08, poleColor, 0.65, 6.3, 0),
    box(0.55, 0.14, 0.26, poleColor, 1.3, 6.26, 0),
  ]);
  const poleMaterial = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.6 });

  const gardens = placements.filter(item => item.type === 'garden');
  const alleys = placements.filter(item => item.type === 'alley');
  group.add(createInstances(gardenGeometry, poleMaterial, gardens));
  group.add(createInstances(alleyGeometry, poleMaterial, alleys));

  // 전구·바닥 불빛 자리: 보행등은 등갓 아래, 보안등은 팔 끝 아래
  const bulbs = [];
  for (const item of gardens) bulbs.push({ x: item.x, y: item.y + 3.45, z: item.z, glowY: item.y, glow: 4 });
  for (const item of alleys) {
    const armX = Math.cos(item.yaw) * 1.3;
    const armZ = -Math.sin(item.yaw) * 1.3;
    bulbs.push({ x: item.x + armX, y: item.y + 6.12, z: item.z + armZ, glowY: item.y, glow: 6.5 });
  }

  const bulbMaterial = new THREE.MeshBasicMaterial({ color: '#dcd8cc' });
  const bulbMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.15, 8, 6), bulbMaterial, bulbs.length);
  const glowGeometry = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2);
  const glowMaterial = new THREE.MeshBasicMaterial({
    map: createRadialTexture('rgba(255, 228, 170, 1)', 'rgba(255, 228, 170, 0)'),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const glowMesh = new THREE.InstancedMesh(glowGeometry, glowMaterial, bulbs.length);
  const matrix = new THREE.Matrix4();
  const identity = new THREE.Quaternion();
  bulbs.forEach((bulb, index) => {
    matrix.compose(new THREE.Vector3(bulb.x, bulb.y, bulb.z), identity, new THREE.Vector3(1, 1, 1));
    bulbMesh.setMatrixAt(index, matrix);
    // 바닥 불빛은 바닥층 중 가장 높은 횡단보도 층보다 살짝 위 (도로·인도 위에 겹쳐 보이게)
    matrix.compose(new THREE.Vector3(bulb.x, LAYER.crosswalk + 0.05, bulb.z), identity, new THREE.Vector3(bulb.glow, 1, bulb.glow));
    glowMesh.setMatrixAt(index, matrix);
  });
  glowMesh.visible = false;
  group.add(bulbMesh, glowMesh);

  const dayColor = new THREE.Color('#dcd8cc');
  const nightColor = new THREE.Color('#ffe2a6');
  function setNight(nightFactor) {
    bulbMaterial.color.copy(dayColor).lerp(nightColor, nightFactor);
    glowMaterial.opacity = nightFactor * 0.5;
    glowMesh.visible = nightFactor > 0.02;
  }
  return { group, setNight };
}

/* ─────────────────────────────────────────────
 * 4. 놀이터 · 정자
 * ───────────────────────────────────────────── */

// 미끄럼틀: 기둥 4개 + 노란 바닥판 + 지붕 + 빨간 미끄럼판 + 계단. 모델 기준 +x 쪽으로 내려온다
function createSlideGeometry() {
  const post = '#2f69ae';
  const parts = [];
  for (const [x, z] of [[-0.75, -0.75], [0.75, -0.75], [-0.75, 0.75], [0.75, 0.75]]) {
    parts.push(cylinder(0.06, 0.06, 2.6, post, x, 1.3, z));
  }
  parts.push(box(1.7, 0.1, 1.7, '#e3b23c', 0, 1.3, 0)); // 바닥판
  parts.push(box(1.9, 0.12, 1.9, '#d9473a', 0, 2.65, 0)); // 지붕
  parts.push(box(2.6, 0.08, 0.8, '#d9473a', 2.0, 0.7, 0, { z: -0.5 })); // 미끄럼판 (기울임)
  parts.push(box(0.9, 1.3, 0.12, '#2f8a55', -1.25, 0.65, 0, { z: 0.6 })); // 사다리
  return mergeAll(parts);
}

// 그네: 양쪽 A자 기둥 + 위 가로대 + 의자 2개
function createSwingGeometry() {
  const frame = '#2f8a55';
  const parts = [];
  for (const x of [-1.6, 1.6]) {
    parts.push(box(0.09, 2.5, 0.09, frame, x, 1.2, -0.45, { x: 0.35 }));
    parts.push(box(0.09, 2.5, 0.09, frame, x, 1.2, 0.45, { x: -0.35 }));
  }
  const topBar = new THREE.CylinderGeometry(0.06, 0.06, 3.3, 8);
  topBar.rotateZ(Math.PI / 2).translate(0, 2.35, 0); // 눕혀서 가로대로
  parts.push(paint(topBar, frame));
  for (const x of [-0.7, 0.7]) {
    parts.push(box(0.03, 1.8, 0.03, '#b8bcc2', x - 0.2, 1.45, 0)); // 줄
    parts.push(box(0.03, 1.8, 0.03, '#b8bcc2', x + 0.2, 1.45, 0));
    parts.push(box(0.5, 0.05, 0.22, '#e3b23c', x, 0.55, 0)); // 의자
  }
  return mergeAll(parts);
}

// 놀이터 면마다 미끄럼틀 하나, 그네 하나 (작은 놀이터는 미끄럼틀만)
function placePlaygroundItems(areas, spots, kind, random) {
  const placements = [];
  for (const area of areas) {
    if (area.k !== 'playground') continue;
    const size = polygonArea(area.points);
    if (size < 80 || (kind === 'swing' && size < 300)) continue;
    const radius = kind === 'slide' ? 2.2 : 2.4;
    const spot = findSpotInArea(area.points, radius + 0.5, random, (x, z) =>
      spots.isFree(x, z, radius, { treeClearance: 1.5, allowBlockedArea: true })
    );
    if (!spot) continue;
    spots.take(spot.x, spot.z, radius);
    placements.push({ x: spot.x, y: LAYER.playground, z: spot.z, yaw: random() * Math.PI * 2 });
  }
  return placements;
}

// 정자: 나무 마루 + 붉은 갈색 기둥 4개 + 어두운 기와 모임지붕. 눈이 오면 지붕에 쌓인다
function createPavilionGeometry() {
  const parts = [box(4.4, 0.5, 4.4, '#9a6b47', 0, 0.25, 0)];
  for (const [x, z] of [[-1.85, -1.85], [1.85, -1.85], [-1.85, 1.85], [1.85, 1.85]]) {
    parts.push(cylinder(0.13, 0.13, 2.4, '#7b3b2b', x, 1.7, z));
  }
  parts.push(box(4.3, 0.22, 4.3, '#7b3b2b', 0, 2.95, 0)); // 지붕 받침
  const roof = new THREE.ConeGeometry(3.7, 1.6, 4, 1);
  roof.rotateY(Math.PI / 4).translate(0, 3.85, 0);
  parts.push(paint(roof, '#4b5350'));
  return mergeAll(parts);
}

// 큰 공원에 정자 (3,000㎡ 이상 1개, 20,000㎡ 이상 2개, 80,000㎡ 이상 3개)
function placePavilions(areas, spots, random) {
  const placements = [];
  for (const area of areas) {
    if (area.k !== 'park') continue;
    const size = polygonArea(area.points);
    const wanted = size >= 80000 ? 3 : size >= 20000 ? 2 : size >= 3000 ? 1 : 0;
    for (let i = 0; i < wanted; i++) {
      const spot = findSpotInArea(area.points, 6, random, (x, z) => spots.isFree(x, z, 3.2, { treeClearance: 2.5 }), 80);
      if (!spot) break;
      spots.take(spot.x, spot.z, 8);
      placements.push({ x: spot.x, y: LAYER.park, z: spot.z, yaw: random() * Math.PI });
    }
  }
  return placements;
}

/* ─────────────────────────────────────────────
 * 5. 운동장: 경기장 선 + 골대
 * ───────────────────────────────────────────── */

/**
 * 운동장 면을 가장 긴 변 방향의 직사각형으로 보고 흰 선을 긋는다.
 *  - 1,500㎡ 이상: 축구장 (바깥선, 가운데선, 센터서클, 골 에어리어 + 축구 골대)
 *  - 그보다 작으면: 농구장 (바깥선, 가운데선, 센터서클 + 농구 골대)
 */
function createPitches(areas, half) {
  const group = new THREE.Group();
  const lines = [];
  const soccerGoals = [];
  const hoops = [];
  for (const area of areas) {
    if (area.k !== 'pitch') continue;
    const rect = getOrientedRect(area.points);
    if (!rect || rect.length < 12 || rect.width < 7) continue;
    const isSoccer = polygonArea(area.points) >= 1500;
    const inset = Math.min(2, rect.width * 0.08);
    const halfL = rect.length / 2 - inset;
    const halfW = rect.width / 2 - inset;
    const y = LAYER.pitch + 0.02;
    // (u: 긴 방향, v: 짧은 방향) → 월드 좌표
    const at = (u, v) => ({ x: rect.cx + rect.ux * u + rect.vx * v, z: rect.cz + rect.uz * u + rect.vz * v });
    const segment = (u0, v0, u1, v1) => {
      const a = at(u0, v0);
      const b = at(u1, v1);
      const length = Math.hypot(b.x - a.x, b.z - a.z);
      lines.push(createFlatRect((a.x + b.x) / 2, (a.z + b.z) / 2, (b.x - a.x) / length, (b.z - a.z) / length, length + LINE_WIDTH, LINE_WIDTH, y));
    };
    // 바깥선 + 가운데선
    segment(-halfL, -halfW, halfL, -halfW);
    segment(-halfL, halfW, halfL, halfW);
    segment(-halfL, -halfW, -halfL, halfW);
    segment(halfL, -halfW, halfL, halfW);
    segment(0, -halfW, 0, halfW);
    // 센터서클 (짧은 선분 24개로)
    const radius = Math.min(isSoccer ? 9.15 : 1.8, halfW * 0.45, halfL * 0.3);
    for (let k = 0; k < 24; k++) {
      const a0 = (k / 24) * Math.PI * 2;
      const a1 = ((k + 1) / 24) * Math.PI * 2;
      segment(Math.cos(a0) * radius, Math.sin(a0) * radius, Math.cos(a1) * radius, Math.sin(a1) * radius);
    }

    for (const end of [-1, 1]) {
      const goalCenter = at(end * halfL, 0);
      // 골대·골대 받침이 경기장 안쪽(-end 방향)을 보게
      const yaw = yawOf(-end * rect.ux, -end * rect.uz);
      if (isSoccer) {
        const boxDepth = Math.min(5.5, halfL * 0.12);
        const boxHalf = Math.min(9.16, halfW * 0.45);
        segment(end * halfL, -boxHalf, end * (halfL - boxDepth), -boxHalf);
        segment(end * halfL, boxHalf, end * (halfL - boxDepth), boxHalf);
        segment(end * (halfL - boxDepth), -boxHalf, end * (halfL - boxDepth), boxHalf);
        soccerGoals.push({ x: goalCenter.x, y: LAYER.pitch, z: goalCenter.z, yaw, scale: Math.min(1, (halfW * 2) / 45) });
      } else {
        hoops.push({ x: goalCenter.x, y: LAYER.pitch, z: goalCenter.z, yaw });
      }
    }
  }

  const merged = clampToSquare(mergeAll(lines), half);
  if (merged) {
    const mesh = new THREE.Mesh(merged, createSnowyMaterial({ color: '#f1f0ea', roughness: 0.8 }, 0.9));
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  group.add(createInstances(createSoccerGoalGeometry(), createVertexColorMaterial(0.5), soccerGoals));
  group.add(createInstances(createHoopGeometry(), createVertexColorMaterial(0.5), hoops));
  return group;
}

/**
 * 다각형을 가장 긴 변 방향에 맞춘 직사각형으로 → { cx, cz, ux, uz (긴 방향), vx, vz, length, width }
 */
function getOrientedRect(points) {
  let longest = null;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    if (!longest || length > longest.length) longest = { length, ux: (b.x - a.x) / length, uz: (b.z - a.z) / length };
  }
  if (!longest) return null;
  const { ux, uz } = longest;
  const vx = -uz;
  const vz = ux;
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  for (const point of points) {
    const u = point.x * ux + point.z * uz;
    const v = point.x * vx + point.z * vz;
    minU = Math.min(minU, u);
    maxU = Math.max(maxU, u);
    minV = Math.min(minV, v);
    maxV = Math.max(maxV, v);
  }
  const centerU = (minU + maxU) / 2;
  const centerV = (minV + maxV) / 2;
  let length = maxU - minU;
  let width = maxV - minV;
  let rect = { cx: ux * centerU + vx * centerV, cz: uz * centerU + vz * centerV, ux, uz, vx, vz, length, width };
  // 가장 긴 변이 짧은 쪽이었으면 축을 바꾼다 (긴 방향이 u 가 되게)
  if (width > length) {
    [length, width] = [width, length];
    rect = { ...rect, ux: vx, uz: vz, vx: -ux, vz: -uz, length, width };
  }
  return rect;
}

// 축구 골대: 흰 기둥 2개 + 가로대 + 뒤쪽 그물틀. 모델 기준 +x 가 경기장 안쪽
function createSoccerGoalGeometry() {
  const white = '#f3f3ef';
  return mergeAll([
    box(0.12, 2.44, 0.12, white, 0, 1.22, -3.66),
    box(0.12, 2.44, 0.12, white, 0, 1.22, 3.66),
    box(0.12, 0.12, 7.44, white, 0, 2.44, 0),
    box(0.06, 0.06, 7.32, '#c9cbc8', -1.5, 0.03, 0), // 뒤쪽 바닥 틀
    box(1.6, 0.05, 0.05, '#c9cbc8', -0.75, 2.0, -3.66, { z: 0.6 }),
    box(1.6, 0.05, 0.05, '#c9cbc8', -0.75, 2.0, 3.66, { z: 0.6 }),
  ]);
}

// 농구 골대: 기둥 + 팔 + 흰 백보드 + 주황 링. 모델 기준 +x 가 경기장 안쪽
function createHoopGeometry() {
  const rim = new THREE.TorusGeometry(0.23, 0.02, 6, 16);
  rim.rotateX(Math.PI / 2).translate(1.45, 3.05, 0);
  return mergeAll([
    cylinder(0.08, 0.1, 3.4, '#3d4248', -0.4, 1.7, 0),
    box(1.2, 0.1, 0.1, '#3d4248', 0.2, 3.35, 0),
    box(0.06, 1.05, 1.8, '#f3f3ef', 0.85, 3.4, 0),
    paint(rim, '#e06a28'),
  ]);
}
