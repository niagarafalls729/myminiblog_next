/**
 * 자동차 · 버스 · 신호등 · 교통 체증
 *
 *  1. 도로마다 차선을 만든다 (한국은 우측통행)
 *  2. 차는 차선을 따라 달리고, 앞차와의 거리로 속도를 정한다 (IDM: Intelligent Driver Model)
 *  3. 큰 교차로에는 신호등이 있다 → 빨간불에 줄이 생기고, 출퇴근 시간엔 차가 많아서 막힌다
 *  4. 버스는 정류장에 잠깐 선다
 *
 * 용어
 *  - lane(차선): 한 방향 한 줄. vehicles 는 뒤(s 작음) → 앞(s 큼) 순서로 정렬해 둔다
 *  - connector(연결로): 교차로 안에서 이전 차선 끝 → 다음 차선 시작을 잇는 곡선
 *    연결로를 지나는 차는 "다음 차선"에 음수 s 로 올라가 있다 (그래서 합류하는 차끼리도 서로 보인다)
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { LAYER, PALETTE } from './config';
import {
  clamp,
  createPath,
  createRadialTexture,
  createRandom,
  lerpAngle,
  mergeAll,
  offsetPolyline,
  pick,
  samplePath,
  toPoints,
} from './geometryHelpers';
import { VEHICLE_SPECS, createCarSurfaceMaterials, createVehicleGeometries } from './vehicleModels';

/* ─────────────────────────────────────────────
 * 설정
 * ───────────────────────────────────────────── */

// IDM 값: 가속 능력, 편한 감속, 최소 간격(m), 앞차와의 시간 간격(초)
const IDM = { maxAcceleration: 1.5, comfortableBraking: 2.4, minGap: 2.2, timeHeadway: 1.25, exponent: 4 };

// 도로 종류별 목표 속도 (m/s). 귀엽게 보이도록 실제 제한속도보다 느리게
const DESIRED_SPEED = { primary: 13, secondary: 12, tertiary: 10, unclassified: 8, residential: 6.5, living_street: 4 };

// 길 고르기 가중치: 큰길일수록 많이 다닌다 (그래야 큰길이 막힌다)
const ROUTE_WEIGHT = { primary: 4, secondary: 3.5, tertiary: 2.2, unclassified: 0.8, residential: 0.45, living_street: 0.2 };

const MAJOR_KINDS = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary']);

// 신호 주기(초): 초록 → 노랑 → 모두 빨강 → (다른 방향) 초록 → 노랑 → 모두 빨강
const SIGNAL_TIMING = { green: 22, yellow: 3, allRed: 2 };
const SIGNAL_CYCLE = (SIGNAL_TIMING.green + SIGNAL_TIMING.yellow + SIGNAL_TIMING.allRed) * 2;
const SIGNAL_CLUSTER_DISTANCE = 45; // 이 거리 안의 교차로는 신호 하나로 묶는다 (왕복 분리 도로의 큰 교차로)
const GREEN = 0;
const YELLOW = 1;
const RED = 2;

// 승용차 종류 비율 (나머지는 세단)
const TAXI_SHARE = 0.12;
const SUV_SHARE = 0.36;

/** 새로 나올 승용차 종류를 고른다: 택시 / SUV / 세단 */
function pickPassengerType(random) {
  const roll = random();
  if (roll < TAXI_SHARE) return 'taxi';
  if (roll < TAXI_SHARE + SUV_SHARE) return 'suv';
  return 'car';
}

const BUS_DWELL_SECONDS = 6; // 정류장에 서 있는 시간
const STUCK_LIMIT_SECONDS = 70; // 이만큼 꼼짝 못 하면 사라지게 (꽉 막혀 서로 기다리는 상황 방지)
const UP = new THREE.Vector3(0, 1, 0);

/* ─────────────────────────────────────────────
 * 작은 도우미
 * ───────────────────────────────────────────── */

function removeFrom(list, item) {
  const index = list.indexOf(item);
  if (index >= 0) list.splice(index, 1);
}

function pickWeighted(items, weights, random) {
  let total = 0;
  for (const weight of weights) total += weight;
  let r = random() * total;
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

function getHeading(a, b, fallback = { x: 1, z: 0 }) {
  const length = Math.hypot(b.x - a.x, b.z - a.z);
  return length > 1e-4 ? { x: (b.x - a.x) / length, z: (b.z - a.z) / length } : fallback;
}

// 선의 앞뒤를 잘라낸다 (교차로 안쪽까지 차선이 들어가지 않게)
function trimPolyline(points, startTrim, endTrim) {
  const path = createPath(points);
  let start = startTrim;
  let end = path.length - endTrim;
  if (end - start < 2) {
    // 너무 짧은 도로: 남길 수 있는 만큼만 비율대로 자른다
    const available = Math.max(0, path.length - 2);
    const ratio = available / Math.max(startTrim + endTrim, 1e-3);
    start = startTrim * ratio;
    end = path.length - endTrim * ratio;
  }
  const sample = {};
  const result = [];
  samplePath(path, start, sample);
  result.push({ x: sample.x, z: sample.z });
  for (let i = 1; i < points.length - 1; i++) {
    if (path.cumulative[i] > start + 0.1 && path.cumulative[i] < end - 0.1) result.push(points[i]);
  }
  samplePath(path, end, sample);
  result.push({ x: sample.x, z: sample.z });
  return result;
}

// 점을 경로 위에 내렸을 때 가장 가까운 위치 (s), 거리, 오른쪽(+)/왼쪽(-)
function projectOntoPath(path, point) {
  let best = { s: 0, distance: Infinity, side: 0 };
  const { points, cumulative } = path;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const lengthSquared = dx * dx + dz * dz || 1;
    const t = clamp(((point.x - a.x) * dx + (point.z - a.z) * dz) / lengthSquared, 0, 1);
    const px = a.x + dx * t;
    const pz = a.z + dz * t;
    const distance = Math.hypot(point.x - px, point.z - pz);
    if (distance < best.distance) {
      best = {
        s: cumulative[i] + Math.sqrt(lengthSquared) * t,
        distance,
        side: Math.sign(dx * (point.z - pz) - dz * (point.x - px)),
      };
    }
  }
  return best;
}

// 튀어나오듯 나타나는 애니메이션 (살짝 커졌다가 제자리)
function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

/* ─────────────────────────────────────────────
 * 차선 그래프 만들기
 * ───────────────────────────────────────────── */

function buildLaneNetwork(data) {
  const nodes = data.roads.nodes.map(([x, z, cut, signal]) => ({
    x,
    z,
    cut: Boolean(cut),
    signal: Boolean(signal),
    degree: 0,
    majorDegree: 0,
    radius: 0,
  }));
  const edges = data.roads.edges
    .map((edge, index) => ({ ...edge, index, points: toPoints(edge.p) }))
    .filter(edge => edge.t && edge.points.length >= 2);

  for (const edge of edges) {
    for (const nodeIndex of [edge.a, edge.b]) {
      const node = nodes[nodeIndex];
      node.degree++;
      if (MAJOR_KINDS.has(edge.k)) node.majorDegree++;
      node.radius = Math.max(node.radius, edge.w / 2);
    }
  }

  // 교차로(길이 3개 이상 만나는 곳)에서는 차선을 교차로 가장자리까지만 그린다
  const junctionTrim = node => (node.cut || node.degree <= 2 ? 0 : node.radius + 1.2);

  const lanes = [];
  const groups = [];
  const outgoing = nodes.map(() => []);

  for (const edge of edges) {
    const directions = edge.ow ? [1] : [1, -1];
    for (const direction of directions) {
      const fromNode = direction === 1 ? edge.a : edge.b;
      const toNode = direction === 1 ? edge.b : edge.a;
      const centerLine = direction === 1 ? edge.points : [...edge.points].reverse();
      const laneCount = Math.max(1, edge.ln || 1);
      const laneWidth = edge.ow ? edge.w / laneCount : edge.w / (2 * laneCount);
      const group = {
        id: groups.length,
        edge: edge.index,
        kind: edge.k,
        major: MAJOR_KINDS.has(edge.k),
        fromNode,
        toNode,
        laneWidth,
        lanes: [],
        desiredSpeed: DESIRED_SPEED[edge.k] ?? 7,
        weight: (ROUTE_WEIGHT[edge.k] ?? 0.5) * laneCount,
        signal: null,
      };
      const trimStart = junctionTrim(nodes[fromNode]);
      const trimEnd = junctionTrim(nodes[toNode]);
      const overallHeading = getHeading(centerLine[0], centerLine[centerLine.length - 1]);

      for (let index = 0; index < laneCount; index++) {
        // index 0 = 1차로(가장 왼쪽). 오른쪽으로 갈수록 번호가 커진다
        const offset = edge.ow ? -edge.w / 2 + laneWidth * (index + 0.5) : laneWidth * (index + 0.5);
        const points = trimPolyline(offsetPolyline(centerLine, offset), trimStart, trimEnd);
        const path = createPath(points);
        const lane = {
          id: lanes.length,
          group,
          index,
          path,
          length: path.length,
          vehicles: [],
          exiting: [],
          busStops: [],
          startHeading: getHeading(points[0], points[1], overallHeading),
          endHeading: getHeading(points[points.length - 2], points[points.length - 1], overallHeading),
          isExit: nodes[toNode].cut,
          isEntry: nodes[fromNode].cut,
        };
        group.lanes.push(lane);
        lanes.push(lane);
      }
      groups.push(group);
      outgoing[fromNode].push(group);
    }
  }

  return { nodes, lanes, groups, outgoing };
}

/* ─────────────────────────────────────────────
 * 신호등
 * ───────────────────────────────────────────── */

function buildSignals(network, random) {
  const { nodes, groups } = network;

  // OSM 에 신호등이 있는 곳 + 큰길끼리 만나는 교차로
  const candidates = [];
  nodes.forEach((node, index) => {
    if (node.cut) return;
    if (node.signal || (node.degree >= 3 && node.majorDegree >= 2)) candidates.push(index);
  });

  // 가까운 교차로끼리 하나의 신호 제어기로 묶는다
  const controllers = [];
  const controllerOfNode = new Map();
  for (const index of candidates) {
    const node = nodes[index];
    let controller = controllers.find(item =>
      item.nodes.some(other => Math.hypot(nodes[other].x - node.x, nodes[other].z - node.z) < SIGNAL_CLUSTER_DISTANCE)
    );
    if (!controller) {
      controller = { nodes: [], offset: random() * SIGNAL_CYCLE, axis: 0, approaches: [] };
      controllers.push(controller);
    }
    controller.nodes.push(index);
    controllerOfNode.set(index, controller);
  }

  // 묶음 바깥에서 들어오는 차선 묶음만 신호를 받는다 (교차로 안쪽 짧은 길은 신호 없음)
  for (const group of groups) {
    const controller = controllerOfNode.get(group.toNode);
    if (!controller || controllerOfNode.get(group.fromNode) === controller) continue;
    controller.approaches.push(group);
  }

  // 가장 큰길 방향을 1번 신호, 그와 엇갈리는 방향을 2번 신호로
  for (const controller of controllers) {
    if (controller.approaches.length === 0) continue;
    const main = controller.approaches.reduce((best, group) => (group.weight > best.weight ? group : best));
    const mainHeading = main.lanes[0].endHeading;
    controller.axis = Math.atan2(mainHeading.z, mainHeading.x);
    for (const group of controller.approaches) {
      const heading = group.lanes[0].endHeading;
      let difference = Math.abs(Math.atan2(heading.z, heading.x) - controller.axis) % Math.PI;
      if (difference > Math.PI / 2) difference = Math.PI - difference;
      group.signal = { controller, phase: difference < Math.PI / 4 ? 0 : 1 };
    }
  }

  return controllers.filter(controller => controller.approaches.length > 0);
}

function getSignalColor(signal, time) {
  const t = (time + signal.controller.offset) % SIGNAL_CYCLE;
  const phaseLength = SIGNAL_TIMING.green + SIGNAL_TIMING.yellow + SIGNAL_TIMING.allRed;
  const local = (t - signal.phase * phaseLength + SIGNAL_CYCLE) % SIGNAL_CYCLE;
  if (local < SIGNAL_TIMING.green) return GREEN;
  if (local < SIGNAL_TIMING.green + SIGNAL_TIMING.yellow) return YELLOW;
  return RED;
}

// 신호등 모양: 길가 기둥 + 도로 위로 뻗은 팔 + 가로형 신호등(빨강·노랑·초록)
function createSignalMeshes(controllers) {
  const group = new THREE.Group();
  const heads = [];
  for (const controller of controllers) {
    for (const approach of controller.approaches) {
      const lane = approach.lanes[approach.lanes.length - 1]; // 맨 오른쪽 차로
      const end = lane.path.points[lane.path.points.length - 1];
      const heading = lane.endHeading;
      const right = { x: -heading.z, z: heading.x };
      const sideOffset = approach.laneWidth / 2 + 1.4;
      heads.push({
        signal: approach.signal,
        x: end.x + right.x * sideOffset + heading.x * 1.5,
        z: end.z + right.z * sideOffset + heading.z * 1.5,
        // 신호등 앞면이 다가오는 차를 보도록
        yaw: Math.atan2(heading.x, heading.z),
        arm: clamp(approach.laneWidth * approach.lanes.length * 0.6, 2.5, 6),
      });
    }
  }
  if (heads.length === 0) return { group, update: () => {} };

  // 기둥 + 팔 + 신호등 상자 (모델 좌표: +x 가 도로 쪽, −z 가 다가오는 차 쪽)
  const pole = new THREE.CylinderGeometry(0.14, 0.18, 6, 8);
  pole.translate(0, 3, 0);
  const poleMesh = new THREE.InstancedMesh(pole, new THREE.MeshStandardMaterial({ color: '#7c88a6', roughness: 0.5 }), heads.length);
  const arm = new THREE.BoxGeometry(1, 0.16, 0.16);
  arm.translate(0.5, 5.7, 0);
  const armMesh = new THREE.InstancedMesh(arm, poleMesh.material, heads.length);
  const box = new RoundedBoxGeometry(1.9, 0.66, 0.5, 2, 0.2);
  const boxMesh = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({ color: '#4b5368', roughness: 0.5 }), heads.length);
  const bulb = new THREE.SphereGeometry(0.21, 10, 8);
  const bulbMaterial = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
  // 다가오는 차가 볼 때 왼쪽부터 빨강 · 노랑 · 초록 (모델의 +x 가 운전자 기준 왼쪽)
  const bulbMeshes = [0.6, 0, -0.6].map(() => new THREE.InstancedMesh(bulb, bulbMaterial, heads.length));
  poleMesh.castShadow = true;
  armMesh.castShadow = true;
  boxMesh.castShadow = true;

  const matrix = new THREE.Matrix4();
  const local = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  heads.forEach((head, index) => {
    quaternion.setFromAxisAngle(UP, head.yaw);
    const base = new THREE.Matrix4().compose(new THREE.Vector3(head.x, LAYER.sidewalk, head.z), quaternion, new THREE.Vector3(1, 1, 1));
    poleMesh.setMatrixAt(index, base);
    armMesh.setMatrixAt(index, matrix.copy(base).multiply(local.makeScale(head.arm, 1, 1)));
    boxMesh.setMatrixAt(index, matrix.copy(base).multiply(local.makeTranslation(head.arm, 5.7, 0)));
    [0.6, 0, -0.6].forEach((offset, bulbIndex) => {
      bulbMeshes[bulbIndex].setMatrixAt(index, matrix.copy(base).multiply(local.makeTranslation(head.arm + offset, 5.7, -0.2)));
    });
  });
  group.add(poleMesh, armMesh, boxMesh, ...bulbMeshes);

  const offColor = new THREE.Color('#2f3443');
  const onColors = [new THREE.Color('#ff4d5e'), new THREE.Color('#ffc93c'), new THREE.Color('#3ddc84')];
  // 신호 색 번호(GREEN 0, YELLOW 1, RED 2) → 켜질 전구 번호(빨강 0, 노랑 1, 초록 2)
  const bulbForColor = { [GREEN]: 2, [YELLOW]: 1, [RED]: 0 };

  function update(time) {
    heads.forEach((head, index) => {
      const activeBulb = bulbForColor[getSignalColor(head.signal, time)];
      bulbMeshes.forEach((mesh, bulbIndex) => mesh.setColorAt(index, bulbIndex === activeBulb ? onColors[bulbIndex] : offColor));
    });
    bulbMeshes.forEach(mesh => {
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    });
  }

  return { group, update };
}

/* ─────────────────────────────────────────────
 * 버스 정류장
 * ───────────────────────────────────────────── */

function attachBusStops(network, flatStops) {
  const stops = toPoints(flatStops || []);
  const shelters = [];
  for (const group of network.groups) {
    const lane = group.lanes[group.lanes.length - 1]; // 정류장은 맨 오른쪽 차로에
    if (lane.length < 30) continue;
    for (const stop of stops) {
      const hit = projectOntoPath(lane.path, stop);
      if (hit.side > 0 && hit.distance < group.laneWidth / 2 + 9 && hit.s > 8 && hit.s < lane.length - 12) {
        lane.busStops.push(hit.s);
        const sample = samplePath(lane.path, hit.s, {});
        const right = { x: -sample.dirZ, z: sample.dirX };
        const offset = group.laneWidth / 2 + 2.3;
        shelters.push({ x: sample.x + right.x * offset, z: sample.z + right.z * offset, yaw: Math.atan2(-sample.dirZ, sample.dirX) });
      }
    }
    lane.busStops.sort((a, b) => a - b);
  }
  return shelters;
}

// 정류장 모양: 지붕 + 기둥 둘 + 의자 + 동그란 표지판
function createShelterMeshes(shelters) {
  const group = new THREE.Group();
  if (shelters.length === 0) return group;

  const roof = new RoundedBoxGeometry(4, 0.28, 1.8, 2, 0.12);
  roof.translate(0, 3.1, 0.5);
  const poleA = new THREE.CylinderGeometry(0.09, 0.09, 3, 6);
  poleA.translate(-1.7, 1.5, 1.2);
  const poleB = poleA.clone();
  poleB.translate(3.4, 0, 0);
  const bench = new RoundedBoxGeometry(2.8, 0.25, 0.6, 2, 0.1);
  bench.translate(0, 0.8, 1.1);
  const signPole = new THREE.CylinderGeometry(0.07, 0.07, 3.4, 6);
  signPole.translate(2.6, 1.7, -0.2);
  const frame = mergeAll([roof, poleA, poleB, bench, signPole]);
  const sign = new THREE.CylinderGeometry(0.55, 0.55, 0.12, 16);
  sign.rotateX(Math.PI / 2);
  sign.translate(2.6, 3.5, -0.2);

  const frameMesh = new THREE.InstancedMesh(frame, new THREE.MeshStandardMaterial({ color: '#8fb7e8', roughness: 0.5 }), shelters.length);
  const signMesh = new THREE.InstancedMesh(sign, new THREE.MeshStandardMaterial({ color: '#6ca6ff', roughness: 0.4 }), shelters.length);
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  shelters.forEach((shelter, index) => {
    // 모델의 +x 가 도로 진행 방향, +z 가 인도 쪽
    quaternion.setFromAxisAngle(UP, shelter.yaw);
    matrix.compose(new THREE.Vector3(shelter.x, LAYER.sidewalk, shelter.z), quaternion, new THREE.Vector3(1, 1, 1));
    frameMesh.setMatrixAt(index, matrix);
    signMesh.setMatrixAt(index, matrix);
  });
  frameMesh.castShadow = true;
  signMesh.castShadow = true;
  group.add(frameMesh, signMesh);
  return group;
}

// 차 종류 하나(승용차 / 택시 / 버스)를 그리는 InstancedMesh 묶음
function createVehicleModel(type, capacity, sharedMaterials) {
  const geometries = createVehicleGeometries(type);
  const group = new THREE.Group();

  const body = new THREE.InstancedMesh(geometries.body, sharedMaterials.body, capacity);
  const windows = new THREE.InstancedMesh(geometries.windows, sharedMaterials.windows, capacity);
  const wheels = new THREE.InstancedMesh(geometries.wheels, sharedMaterials.wheels, capacity);
  const headlights = new THREE.InstancedMesh(geometries.headlights, sharedMaterials.headlights, capacity);
  const taillights = new THREE.InstancedMesh(geometries.taillights, sharedMaterials.taillights, capacity);
  const beam = new THREE.InstancedMesh(geometries.beam, sharedMaterials.beam, capacity);
  const meshes = [body, windows, wheels, headlights, taillights, beam];
  if (geometries.sign) meshes.push(new THREE.InstancedMesh(geometries.sign, sharedMaterials.taxiSign, capacity));

  for (const mesh of meshes) {
    mesh.count = 0;
    mesh.frustumCulled = false; // 차는 계속 움직이므로 화면 밖 판정을 하지 않는다
    group.add(mesh);
  }
  body.castShadow = true;
  windows.castShadow = true;
  body.receiveShadow = true;

  return { type, capacity, group, meshes, body, taillights, beam, vehicles: [] };
}

/* ─────────────────────────────────────────────
 * 교통 시뮬레이션
 * ───────────────────────────────────────────── */

export function createTraffic(data, { maxCars, maxBuses }) {
  const random = createRandom(2024);
  const network = buildLaneNetwork(data);
  const controllers = buildSignals(network, random);
  const shelters = attachBusStops(network, data.busStops);

  const group = new THREE.Group();
  group.name = 'traffic';

  const sharedMaterials = {
    ...createCarSurfaceMaterials(), // 차체·유리·타이어 (주차된 차와 같은 재질)
    headlights: new THREE.MeshBasicMaterial({ color: '#fff8e1' }),
    taillights: new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }),
    taxiSign: new THREE.MeshBasicMaterial({ color: '#fff3c4' }),
    beam: new THREE.MeshBasicMaterial({
      map: createRadialTexture('rgba(255, 226, 160, 1)', 'rgba(255, 226, 160, 0)'),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  };

  const models = {
    // 무작위로 고르다 보면 비율이 조금씩 흔들리므로 종류마다 여유를 둔다
    car: createVehicleModel('car', Math.ceil(maxCars * 0.62), sharedMaterials),
    suv: createVehicleModel('suv', Math.ceil(maxCars * 0.46), sharedMaterials),
    taxi: createVehicleModel('taxi', Math.ceil(maxCars * 0.16) + 1, sharedMaterials),
    bus: createVehicleModel('bus', Math.max(1, maxBuses), sharedMaterials),
  };
  for (const model of Object.values(models)) group.add(model.group);

  const signalMeshes = createSignalMeshes(controllers);
  group.add(signalMeshes.group);
  group.add(createShelterMeshes(shelters));

  // 차가 나타나는 곳: 디오라마 가장자리에서 들어오는 차선 / 안쪽 아무 차선 (차가 갑자기 많이 필요할 때)
  const entryLanes = network.lanes.filter(lane => lane.isEntry && lane.length > 10);
  const entryWeights = entryLanes.map(lane => lane.group.weight / lane.group.lanes.length);
  const interiorLanes = network.lanes.filter(lane => lane.length > 16);
  const interiorWeights = interiorLanes.map(lane => (lane.length * lane.group.weight) / lane.group.lanes.length);
  const busEntryLanes = entryLanes.filter(lane => lane.group.major);
  const busInteriorLanes = interiorLanes.filter(lane => lane.group.major && lane.index === lane.group.lanes.length - 1);

  const connectorCache = new Map();
  let vehicles = [];
  let simTime = 0;
  let spawnBudget = 0;
  let busSpawnBudget = 0;
  let speedFactor = 1;
  let target = { cars: 0, buses: 0 };
  const stats = { ratio: 1, queued: 0 };

  /* ── 교차로 연결로 ── */
  function getConnector(fromLane, toLane) {
    const key = `${fromLane.id}>${toLane.id}`;
    if (connectorCache.has(key)) return connectorCache.get(key);

    const p0 = fromLane.path.points[fromLane.path.points.length - 1];
    const p2 = toLane.path.points[0];
    const d0 = fromLane.endHeading;
    const d2 = toLane.startHeading;
    const gap = Math.hypot(p2.x - p0.x, p2.z - p0.z);

    // 들어오는 방향 직선과 나가는 방향 직선이 만나는 점을 곡선의 조절점으로
    let control = null;
    const denominator = d0.x * d2.z - d0.z * d2.x;
    if (Math.abs(denominator) > 0.15) {
      const t = ((p2.x - p0.x) * d2.z - (p2.z - p0.z) * d2.x) / denominator;
      if (t > 0 && t < gap * 1.5) control = { x: p0.x + d0.x * t, z: p0.z + d0.z * t };
    }
    if (!control) control = { x: (p0.x + p2.x) / 2, z: (p0.z + p2.z) / 2 };

    const points = [];
    const steps = gap < 1 ? 1 : 8;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const a = (1 - t) * (1 - t);
      const b = 2 * (1 - t) * t;
      const c = t * t;
      points.push({ x: a * p0.x + b * control.x + c * p2.x, z: a * p0.z + b * control.z + c * p2.z });
    }
    const connector = createPath(points);
    // 꺾이는 정도: 1 = 직진, 0 = 직각, 음수 = 유턴
    connector.straightness = d0.x * d2.x + d0.z * d2.z;
    connectorCache.set(key, connector);
    return connector;
  }

  /* ── 다음 차선 고르기 ── */
  function chooseNextLane(lane, vehicle) {
    if (lane.isExit) return null;
    const all = network.outgoing[lane.group.toNode];
    let candidates = all.filter(group => group.edge !== lane.group.edge);
    if (candidates.length === 0) candidates = all; // 막다른 길: 유턴
    if (candidates.length === 0) return null;

    const weights = candidates.map(group => {
      const heading = group.lanes[0].startHeading;
      const straightness = lane.endHeading.x * heading.x + lane.endHeading.z * heading.z;
      return group.weight * (0.35 + Math.max(0, straightness) * 1.2);
    });
    const nextGroup = pickWeighted(candidates, weights, random);
    const heading = nextGroup.lanes[0].startHeading;
    const straightness = lane.endHeading.x * heading.x + lane.endHeading.z * heading.z;
    const turnSide = lane.endHeading.x * heading.z - lane.endHeading.z * heading.x; // + 우회전, − 좌회전
    const lastIndex = nextGroup.lanes.length - 1;

    let index;
    if (vehicle.type === 'bus') index = lastIndex; // 버스는 맨 오른쪽 차로
    else if (straightness < 0.5 && turnSide > 0) index = lastIndex; // 우회전 → 맨 오른쪽
    else if (straightness < 0.5 && turnSide < 0) index = 0; // 좌회전 → 맨 왼쪽
    else {
      // 직진: 지금 차로 번호와 비슷하게 (가끔 옆 차로로)
      const drift = random() < 0.2 ? (random() < 0.5 ? -1 : 1) : 0;
      index = clamp(lane.index + drift, 0, lastIndex);
    }
    return nextGroup.lanes[index];
  }

  function planNext(vehicle) {
    vehicle.nextLane = chooseNextLane(vehicle.lane, vehicle);
    vehicle.nextConnector = vehicle.nextLane ? getConnector(vehicle.lane, vehicle.nextLane) : null;
  }

  // 지금 도로 위의 승용차 수 (세단 + SUV + 택시, 버스 제외)
  function countPassengerCars() {
    return models.car.vehicles.length + models.suv.vehicles.length + models.taxi.vehicles.length;
  }

  /* ── 차 만들기 / 없애기 ── */
  function createVehicle(type, lane, s, speed) {
    const model = models[type];
    if (model.vehicles.length >= model.capacity) return null;
    const spec = VEHICLE_SPECS[type];
    let colorHex;
    if (type === 'taxi') colorHex = PALETTE.taxi;
    else if (type === 'bus') colorHex = pick(PALETTE.buses, random);
    else colorHex = pick(PALETTE.cars, random); // 세단·SUV
    const vehicle = {
      type,
      model,
      lane,
      s,
      speed,
      length: spec.length * spec.scale,
      desiredFactor: spec.speedFactor * (0.88 + random() * 0.22),
      color: new THREE.Color(colorHex),
      connector: null,
      previousLane: null,
      nextLane: null,
      nextConnector: null,
      laneIndex: 0,
      yaw: 0,
      age: 0,
      stuckTime: 0,
      braking: false,
      blockedBy: null,
      committedLane: null,
      servedStops: new Set(),
      dwell: 0,
      removed: false,
    };
    model.vehicles.push(vehicle);
    vehicles.push(vehicle);
    lane.vehicles.push(vehicle);
    sortLane(lane);
    planNext(vehicle);
    return vehicle;
  }

  function removeVehicle(vehicle) {
    if (vehicle.removed) return;
    vehicle.removed = true;
    removeFrom(vehicle.lane.vehicles, vehicle);
    if (vehicle.previousLane) removeFrom(vehicle.previousLane.exiting, vehicle);
    const list = vehicle.model.vehicles;
    const index = list.indexOf(vehicle);
    const last = list.pop();
    if (last !== vehicle && index >= 0) list[index] = last;
  }

  // 차선 안의 차를 뒤 → 앞 순서로 정렬 (거의 정렬된 상태라 삽입 정렬이 빠르다)
  function sortLane(lane) {
    const list = lane.vehicles;
    for (let i = 1; i < list.length; i++) {
      const item = list[i];
      let j = i - 1;
      while (j >= 0 && list[j].s > item.s) {
        list[j + 1] = list[j];
        j--;
      }
      list[j + 1] = item;
    }
    for (let i = 0; i < list.length; i++) list[i].laneIndex = i;
  }

  // 차선 위 s 근처에 자리가 비어 있는지
  function hasRoom(lane, s, length) {
    for (const other of lane.vehicles) {
      if (Math.abs(other.s - s) < (other.length + length) / 2 + 6) return false;
    }
    return true;
  }

  function spawnAtEntry(type) {
    const lanes = type === 'bus' ? busEntryLanes : entryLanes;
    if (lanes.length === 0) return null;
    const weights = type === 'bus' ? lanes.map(() => 1) : entryWeights;
    const lane = pickWeighted(lanes, weights, random);
    const spec = VEHICLE_SPECS[type];
    const length = spec.length * spec.scale;
    if (!hasRoom(lane, length / 2, length)) return null;
    const first = lane.vehicles[0];
    const speed = Math.min(lane.group.desiredSpeed * 0.7, first ? first.speed : Infinity);
    return createVehicle(type, lane, length / 2, speed);
  }

  function spawnInterior(type) {
    const lanes = type === 'bus' ? busInteriorLanes : interiorLanes;
    if (lanes.length === 0) return null;
    const weights = type === 'bus' ? lanes.map(lane => lane.length) : interiorWeights;
    const lane = pickWeighted(lanes, weights, random);
    const spec = VEHICLE_SPECS[type];
    const length = spec.length * spec.scale;
    const s = length / 2 + random() * Math.max(0, lane.length - length - 4);
    if (!hasRoom(lane, s, length)) return null;
    return createVehicle(type, lane, s, lane.group.desiredSpeed * 0.5);
  }

  /* ── 앞을 막는 것 찾기 (앞차, 빨간불, 버스 정류장) ── */
  function findObstacle(vehicle) {
    const lane = vehicle.lane;
    const halfLength = vehicle.length / 2;
    let gap = Infinity;
    let leaderSpeed = 0;
    let blockedBy = null;

    const ahead = lane.vehicles[vehicle.laneIndex + 1];
    if (ahead) {
      gap = ahead.s - vehicle.s - (ahead.length / 2 + halfLength);
      leaderSpeed = ahead.speed;
      blockedBy = 'vehicle';
    } else {
      const remaining = lane.length - vehicle.s;
      // 이 차선 끝을 지나 교차로 안에 있는 차들
      for (const other of lane.exiting) {
        const progress = other.connector ? other.connector.length + other.s : 0;
        const candidate = remaining + progress - (other.length / 2 + halfLength);
        if (candidate < gap) {
          gap = candidate;
          leaderSpeed = other.speed;
          blockedBy = 'vehicle';
        }
      }
      // 다음 차선의 맨 뒤 차 (다른 곳에서 합류하는 차 포함)
      if (vehicle.nextLane) {
        const next = vehicle.nextLane.vehicles[0];
        if (next && next !== vehicle) {
          const candidate = remaining + vehicle.nextConnector.length + next.s - (next.length / 2 + halfLength);
          if (candidate < gap) {
            gap = candidate;
            leaderSpeed = next.speed;
            blockedBy = 'vehicle';
          }
        }
      }
    }

    // 신호등: 앞범퍼가 정지선(차선 끝)을 아직 안 넘었을 때
    if (lane.group.signal && vehicle.committedLane !== lane) {
      const color = getSignalColor(lane.group.signal, simTime);
      if (color !== GREEN) {
        const distanceToLine = lane.length - (vehicle.s + halfLength) - 0.5;
        const stoppingDistance = (vehicle.speed * vehicle.speed) / (2 * IDM.comfortableBraking);
        const mustStop = distanceToLine >= 0 && (color === RED || distanceToLine > stoppingDistance);
        if (mustStop) {
          if (distanceToLine < gap) {
            gap = Math.max(distanceToLine, 0.05);
            leaderSpeed = 0;
            blockedBy = 'signal';
          }
        } else if (color === YELLOW && distanceToLine >= 0) {
          vehicle.committedLane = lane; // 노란불에 못 서면 그냥 지나간다
        }
      }
    }

    // 버스 정류장
    if (vehicle.type === 'bus' && lane.busStops.length > 0) {
      const front = vehicle.s + halfLength;
      for (const stopS of lane.busStops) {
        if (vehicle.servedStops.has(stopS) || stopS - front < -2) continue;
        const candidate = Math.max(stopS - front, 0.05);
        if (candidate < gap) {
          gap = candidate;
          leaderSpeed = 0;
          blockedBy = 'stop';
        }
        break;
      }
    }

    vehicle.blockedBy = blockedBy;
    return { gap, leaderSpeed };
  }

  function getDesiredSpeed(vehicle) {
    let desired = vehicle.lane.group.desiredSpeed * vehicle.desiredFactor * speedFactor;
    // 교차로에서 꺾을 때는 천천히
    if (vehicle.s < 0 && vehicle.connector) {
      desired *= 0.4 + 0.6 * Math.max(0, vehicle.connector.straightness);
    } else if (vehicle.nextConnector && vehicle.nextConnector.straightness < 0.7) {
      const remaining = vehicle.lane.length - vehicle.s;
      const turnSpeed = desired * (0.4 + 0.6 * Math.max(0, vehicle.nextConnector.straightness));
      desired = Math.min(desired, turnSpeed + remaining * 0.35);
    }
    return Math.max(desired, 1);
  }

  function computeAcceleration(vehicle) {
    const desired = getDesiredSpeed(vehicle);
    const { gap, leaderSpeed } = findObstacle(vehicle);
    const speed = vehicle.speed;
    const freeRoad = 1 - Math.pow(speed / desired, IDM.exponent);
    if (gap === Infinity) return IDM.maxAcceleration * freeRoad;
    const approachSpeed = speed - leaderSpeed;
    const desiredGap =
      IDM.minGap +
      Math.max(0, speed * IDM.timeHeadway + (speed * approachSpeed) / (2 * Math.sqrt(IDM.maxAcceleration * IDM.comfortableBraking)));
    const ratio = desiredGap / Math.max(gap, 0.05);
    return IDM.maxAcceleration * (freeRoad - ratio * ratio);
  }

  /* ── 차선을 넘어갈 때 ── */
  function shouldVanishAtJunction() {
    const active = countPassengerCars();
    return active > target.cars * 1.08 && random() < 0.35;
  }

  function advanceLane(vehicle) {
    // 교차로를 다 지나 새 차선에 들어섰으면 이전 차선의 "교차로 안" 명단에서 뺀다
    if (vehicle.s >= 0 && vehicle.previousLane) {
      removeFrom(vehicle.previousLane.exiting, vehicle);
      vehicle.previousLane = null;
      vehicle.connector = null;
    }

    while (!vehicle.removed && vehicle.s >= vehicle.lane.length) {
      const lane = vehicle.lane;
      const vanish = vehicle.type !== 'bus' && shouldVanishAtJunction();
      if (lane.isExit || !vehicle.nextLane || vanish) {
        removeVehicle(vehicle); // 디오라마 밖으로 나가거나, 차가 너무 많으면 사라진다
        return;
      }
      const overflow = vehicle.s - lane.length;
      removeFrom(lane.vehicles, vehicle);
      if (vehicle.previousLane) removeFrom(vehicle.previousLane.exiting, vehicle);

      vehicle.previousLane = lane;
      lane.exiting.push(vehicle);
      vehicle.connector = vehicle.nextConnector;
      vehicle.lane = vehicle.nextLane;
      vehicle.lane.vehicles.push(vehicle);
      vehicle.s = -vehicle.connector.length + overflow;
      vehicle.committedLane = null;
      vehicle.servedStops.clear();
      planNext(vehicle);

      if (vehicle.s >= 0) {
        removeFrom(lane.exiting, vehicle);
        vehicle.previousLane = null;
        vehicle.connector = null;
      }
    }
  }

  /* ── 한 단계 진행 ── */
  function step(dt) {
    simTime += dt;
    const accelerations = vehicles.map(computeAcceleration);

    vehicles.forEach((vehicle, index) => {
      const acceleration = clamp(accelerations[index], -9, IDM.maxAcceleration);
      const newSpeed = Math.max(0, vehicle.speed + acceleration * dt);
      vehicle.s += (vehicle.speed + newSpeed) * 0.5 * dt;
      vehicle.speed = newSpeed;
      vehicle.age += dt;
      vehicle.braking = acceleration < -1 || newSpeed < 0.4;
      vehicle.stuckTime = newSpeed < 0.2 ? vehicle.stuckTime + dt : 0;

      // 버스: 정류장 앞에 멈췄으면 잠깐 기다렸다가 출발
      if (vehicle.blockedBy === 'stop' && newSpeed < 0.3) {
        vehicle.dwell += dt;
        if (vehicle.dwell > BUS_DWELL_SECONDS) {
          const front = vehicle.s + vehicle.length / 2;
          const stopS = vehicle.lane.busStops.find(s => !vehicle.servedStops.has(s) && s - front >= -2);
          if (stopS !== undefined) vehicle.servedStops.add(stopS);
          vehicle.dwell = 0;
        }
      }
    });

    for (const vehicle of vehicles) {
      if (vehicle.removed) continue;
      // 신호 대기 줄의 맨 앞차가 아닌데 너무 오래 못 움직이면 사라지게 (꽉 막힘 방지)
      if (vehicle.stuckTime > STUCK_LIMIT_SECONDS && vehicle.blockedBy !== 'signal') {
        removeVehicle(vehicle);
        continue;
      }
      advanceLane(vehicle);
    }

    vehicles = vehicles.filter(vehicle => !vehicle.removed);
    for (const lane of network.lanes) {
      if (lane.vehicles.length > 0) sortLane(lane);
    }
  }

  /* ── 새 차 내보내기 ── */
  function spawnVehicles(dt) {
    const activeCars = countPassengerCars();
    const missingCars = target.cars - activeCars;
    if (missingCars > 0) {
      spawnBudget = Math.min(spawnBudget + dt * (1.5 + missingCars * 0.06), 30);
      // 많이 모자라면(시간을 휙 넘겼을 때) 안쪽 도로에도 바로 나타난다
      const interiorChance = clamp(missingCars / Math.max(target.cars, 1), 0.08, 0.9);
      while (spawnBudget >= 1) {
        spawnBudget -= 1;
        const type = pickPassengerType(random);
        if (random() < interiorChance) spawnInterior(type);
        else spawnAtEntry(type);
      }
    } else {
      spawnBudget = 0;
    }

    if (models.bus.vehicles.length < target.buses) {
      busSpawnBudget += dt * 0.4;
      if (busSpawnBudget >= 1) {
        busSpawnBudget = 0;
        if (random() < 0.5) spawnInterior('bus');
        else spawnAtEntry('bus');
      }
    }
  }

  /* ── 막힘 정도 측정 ── */
  function measure(dt) {
    let speedSum = 0;
    let desiredSum = 0;
    let queued = 0;
    for (const vehicle of vehicles) {
      if (!vehicle.lane.group.major) continue;
      // 신호 대기 줄의 맨 앞차, 정류장 버스는 "막힘"으로 치지 않는다
      if ((vehicle.blockedBy === 'signal' || vehicle.blockedBy === 'stop') && vehicle.speed < 1) continue;
      speedSum += vehicle.speed;
      desiredSum += vehicle.lane.group.desiredSpeed * vehicle.desiredFactor;
      if (vehicle.speed < 1.2) queued++;
    }
    const ratio = desiredSum > 0 ? speedSum / desiredSum : 1;
    const ease = 1 - Math.exp(-dt * 0.4);
    stats.ratio += (ratio - stats.ratio) * ease;
    stats.queued = queued;
  }

  /* ── 그리기 ── */
  const pose = { x: 0, z: 0, dirX: 1, dirZ: 0 };
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const tailDay = new THREE.Color('#c9505a');
  const tailNight = new THREE.Color('#ff5a64');
  const brakeColor = new THREE.Color('#ff1f3a').multiplyScalar(1.6);
  const tailColor = new THREE.Color();

  function samplePose(vehicle) {
    if (vehicle.s < 0 && vehicle.connector) samplePath(vehicle.connector, vehicle.connector.length + vehicle.s, pose);
    else samplePath(vehicle.lane.path, vehicle.s, pose);
    return pose;
  }

  function render(dt, nightFactor) {
    tailColor.copy(tailDay).lerp(tailNight, nightFactor);
    sharedMaterials.beam.opacity = nightFactor * 0.42;
    sharedMaterials.headlights.color.set(nightFactor > 0.3 ? '#fff2b0' : '#fff8e1');
    sharedMaterials.taxiSign.color.set(nightFactor > 0.3 ? '#ffe680' : '#fff3c4');

    for (const model of Object.values(models)) {
      const list = model.vehicles;
      for (let i = 0; i < list.length; i++) {
        const vehicle = list[i];
        samplePose(vehicle);
        if (Math.abs(pose.dirX) + Math.abs(pose.dirZ) > 0.01) {
          const targetYaw = Math.atan2(-pose.dirZ, pose.dirX);
          vehicle.yaw = vehicle.age < 0.06 ? targetYaw : lerpAngle(vehicle.yaw, targetYaw, 1 - Math.exp(-dt * 10));
        }
        const pop = easeOutBack(Math.min(1, vehicle.age / 0.4));
        position.set(pose.x, LAYER.road, pose.z);
        quaternion.setFromAxisAngle(UP, vehicle.yaw);
        scale.set(pop, pop, pop);
        matrix.compose(position, quaternion, scale);
        for (const mesh of model.meshes) mesh.setMatrixAt(i, matrix);
        model.body.setColorAt(i, vehicle.color);
        model.taillights.setColorAt(i, vehicle.braking ? brakeColor : tailColor);
      }
      for (const mesh of model.meshes) {
        mesh.count = list.length;
        mesh.instanceMatrix.needsUpdate = true;
      }
      if (model.body.instanceColor) model.body.instanceColor.needsUpdate = true;
      if (model.taillights.instanceColor) model.taillights.instanceColor.needsUpdate = true;
      model.beam.visible = nightFactor > 0.03;
    }
  }

  /* ── 밖에서 부르는 함수 ── */

  /**
   * 시간대별 목표 차량 수
   * @param {number} density 0 ~ 1 (출퇴근 시간 1)
   */
  function setDensity(density) {
    target = {
      cars: Math.round(maxCars * clamp(density, 0.04, 1)),
      buses: Math.max(1, Math.round(maxBuses * clamp(density * 1.2, 0.2, 1))),
    };
    // 많이 붐비면 다들 조금 천천히 (막힘이 잘 보이도록)
    speedFactor = 1 - 0.22 * clamp((density - 0.75) / 0.25, 0, 1);
  }

  function update(dt, { nightFactor }) {
    // 프레임이 끊겨도 시뮬레이션이 튀지 않게 잘게 나눠서 계산
    const steps = Math.min(4, Math.ceil(dt / 0.05));
    const stepDt = Math.min(dt, 0.2) / steps;
    for (let i = 0; i < steps; i++) step(stepDt);
    spawnVehicles(dt);
    measure(dt);
    signalMeshes.update(simTime);
    render(dt, nightFactor);
  }

  function getStats() {
    const ratio = stats.ratio;
    let level = 'smooth';
    if (ratio < 0.4 || stats.queued > 120) level = 'jam';
    else if (ratio < 0.65 || stats.queued > 50) level = 'slow';
    return {
      cars: countPassengerCars(),
      buses: models.bus.vehicles.length,
      speedRatio: ratio,
      level,
      signals: controllers.length,
    };
  }

  // 처음 열었을 때 길이 비어 있지 않도록 미리 채운다
  function populate(density) {
    setDensity(density);
    let guard = target.cars * 3;
    while (countPassengerCars() < target.cars && guard-- > 0) {
      spawnInterior(pickPassengerType(random));
    }
    guard = target.buses * 4;
    while (models.bus.vehicles.length < target.buses && guard-- > 0) spawnInterior('bus');
  }

  return { group, update, setDensity, populate, getStats };
}
