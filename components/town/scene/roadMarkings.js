/**
 * 도로 노면 표시 (차선 말고 나머지)
 *  - 정지선      : 큰길 횡단보도 앞, 들어오는 쪽 차로에만 굵은 흰 선
 *  - 차로 화살표 : 교차로 앞 20m 쯤, 차로마다 직진 화살표 (신호등 교차로의 가장 안쪽 차로는 좌회전)
 *  - 어린이보호구역: 학교 가까운 차도를 붉게 칠하고 "어린이보호구역" 글씨
 *
 * buildRoads.js 가 정리한 도로 목록(edges: category, points, w, ln, ow …)을 받아 쓴다.
 */
import * as THREE from 'three';
import { LAYER, PALETTE } from './config';
import { clampToSquare, createFlatQuad, createFlatRect, createPath, mergeAll, samplePath } from './geometryHelpers';
import { createSnowyMaterial } from './materials';

const STOP_LINE = { width: 0.45, gap: 3.2 }; // 정지선 폭, 횡단보도 가운데에서 떨어진 거리 (m)
const ARROW = { distance: 22, minRoadLength: 48 }; // 교차로에서 화살표까지 거리, 화살표를 그릴 최소 도로 길이 (m)
// 학교에서 distance 안이면 보호구역, 글씨끼리는 textSpacing 이상 떨어뜨린다 (m)
const SCHOOL_ZONE = { distance: 70, minLength: 20, textLength: 7, textSpacing: 45 };
const SCHOOL_TEXT_LINES = ['어린이', '보호구역']; // 운전자가 먼저 읽는 줄부터 (가까운 쪽 → 먼 쪽)
const FONT_FAMILY = '"Pretendard", "Malgun Gothic", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';

/**
 * @param data public/town/*.json
 * @param edges buildRoads 가 정리한 도로 목록
 * @param obstacles createTownObstacles(data) 결과 (학교 위치)
 */
export function buildRoadMarkings(data, edges, obstacles) {
  const group = new THREE.Group();
  group.name = 'roadMarkings';
  const half = data.meta.size / 2;

  const white = [...buildStopLines(data.crossings), ...buildLaneArrows(edges, data.roads.nodes)];
  const school = buildSchoolZones(edges, obstacles);

  addFlatMesh(group, school.red, createSnowyMaterial({ color: PALETTE.schoolZone, roughness: 0.85 }, 0.35), half);
  addFlatMesh(group, white, createSnowyMaterial({ color: PALETTE.laneWhite, roughness: 0.8 }, 0.3), half);
  if (school.texts.length > 0) {
    const material = new THREE.MeshStandardMaterial({ map: createSchoolTextTexture(), transparent: true, alphaTest: 0.4, roughness: 0.8 });
    addFlatMesh(group, school.texts, material, half);
  }
  return group;
}

function addFlatMesh(group, geometries, material, half) {
  const merged = clampToSquare(mergeAll(geometries), half);
  if (!merged) return;
  const mesh = new THREE.Mesh(merged, material);
  mesh.receiveShadow = true;
  group.add(mesh);
}

/* ─────────────────────────────────────────────
 * 정지선
 * ───────────────────────────────────────────── */

/**
 * 횡단보도(crossing)의 dir = 차가 다니는 방향, side = 그 오른쪽.
 * 우측통행이므로 +dir 로 달리는 차는 오른쪽 절반(side 쪽)에서 횡단보도 앞(-dir 쪽)에 멈춘다.
 */
function buildStopLines(crossings) {
  const geometries = [];
  for (const crossing of crossings) {
    if (crossing.w < 9) continue; // 큰길만
    const dirX = Math.cos(crossing.a);
    const dirZ = Math.sin(crossing.a);
    const sideX = -dirZ;
    const sideZ = dirX;
    const span = Math.max(3, Math.floor(crossing.w / 1.1)) * 1.1; // 횡단보도 줄무늬 전체 폭과 같게
    const lineLength = span / 2 - 0.3;
    for (const sign of [1, -1]) {
      // sign = 1: +dir 로 달리는 차 (오른쪽 절반, 횡단보도 -dir 쪽에 멈춤)
      const along = -sign * STOP_LINE.gap;
      const across = sign * (0.3 + lineLength / 2);
      const x = crossing.x + dirX * along + sideX * across;
      const z = crossing.z + dirZ * along + sideZ * across;
      geometries.push(createFlatRect(x, z, sideX, sideZ, lineLength, STOP_LINE.width, LAYER.laneMark));
    }
  }
  return geometries;
}

/* ─────────────────────────────────────────────
 * 차로 화살표
 * ───────────────────────────────────────────── */

function buildLaneArrows(edges, nodes) {
  // 노드마다 붙은 "차가 다니는 길" 수 → 3 이상이면 교차로
  const degree = new Array(nodes.length).fill(0);
  for (const edge of edges) {
    if (!edge.t) continue;
    degree[edge.a]++;
    degree[edge.b]++;
  }

  const geometries = [];
  const sample = {};
  for (const edge of edges) {
    if (edge.category !== 'main') continue;
    const path = createPath(edge.points);
    if (path.length < ARROW.minRoadLength) continue;
    const lanes = Math.max(1, edge.ln || 1);

    // a → b 방향 차들 (b 가 교차로일 때, b 앞에 화살표)
    if (degree[edge.b] >= 3) {
      samplePath(path, path.length - ARROW.distance, sample);
      const offsets = getLaneOffsets(edge, lanes, 1);
      offsets.forEach((offset, k) => {
        const isInnermost = k === 0 && lanes >= 2 && nodes[edge.b][3];
        addArrow(geometries, sample, sample.dirX, sample.dirZ, offset, isInnermost ? 'left' : 'straight');
      });
    }
    // b → a 방향 차들 (양방향 도로만)
    if (!edge.ow && degree[edge.a] >= 3) {
      samplePath(path, ARROW.distance, sample);
      const offsets = getLaneOffsets(edge, lanes, -1);
      offsets.forEach((offset, k) => {
        const isInnermost = k === 0 && lanes >= 2 && nodes[edge.a][3];
        // 거꾸로 달리는 차 기준으로 보면 오른쪽이 반대가 되므로 offset 부호를 뒤집는다
        addArrow(geometries, sample, -sample.dirX, -sample.dirZ, -offset, isInnermost ? 'left' : 'straight');
      });
    }
  }
  return geometries;
}

/**
 * 차로 가운데 위치 (도로 중심선에서 오른쪽(+) 거리, a → b 방향 기준). 가장 안쪽(중앙선 쪽) 차로부터.
 * @param direction 1: a → b 로 달리는 차로, -1: b → a 로 달리는 차로
 */
function getLaneOffsets(edge, lanes, direction) {
  const offsets = [];
  if (edge.ow) {
    // 일방통행: 도로 전체가 한 방향, 가장 왼쪽 차로가 "안쪽"
    const laneWidth = edge.w / lanes;
    for (let k = 0; k < lanes; k++) offsets.push(-edge.w / 2 + laneWidth * (k + 0.5));
    return offsets;
  }
  const laneWidth = edge.w / 2 / lanes;
  for (let k = 0; k < lanes; k++) offsets.push(direction * laneWidth * (k + 0.5));
  return offsets;
}

/**
 * 화살표 하나: 몸통(직사각형) + 머리(삼각형). 좌회전은 몸통 끝에서 왼쪽으로 꺾인다.
 * @param point 도로 중심선 위의 점
 * @param travelX, travelZ 차가 달리는 방향
 * @param offset 달리는 방향 기준 오른쪽(+)으로 떨어진 거리
 */
function addArrow(target, point, travelX, travelZ, offset, kind) {
  const rightX = -travelZ;
  const rightZ = travelX;
  const baseX = point.x + rightX * offset;
  const baseZ = point.z + rightZ * offset;
  const y = LAYER.laneMark;
  // (u: 달리는 방향, v: 오른쪽) → 월드 좌표
  const at = (u, v) => [baseX + travelX * u + rightX * v, baseZ + travelZ * u + rightZ * v];
  const shaftWidth = 0.32;

  if (kind === 'straight') {
    // 몸통 3.6m + 머리 1.6m (길쭉하게: 운전자가 멀리서도 읽을 수 있게)
    const [cx, cz] = at(-0.8, 0);
    target.push(createFlatRect(cx, cz, travelX, travelZ, 3.6, shaftWidth, y));
    target.push(createFlatQuad([at(1.0, -0.55), at(1.0, 0.55), at(2.6, 0), at(2.6, 0)], y));
    return;
  }

  // 좌회전: 곧은 몸통 → 왼쪽으로 꺾인 몸통 → 왼쪽을 가리키는 머리
  const [cx, cz] = at(-1.0, 0);
  target.push(createFlatRect(cx, cz, travelX, travelZ, 3.2, shaftWidth, y));
  const [turnX, turnZ] = at(0.6 - shaftWidth / 2, -0.55);
  target.push(createFlatRect(turnX, turnZ, -rightX, -rightZ, 1.1 + shaftWidth, shaftWidth, y));
  const tipU = 0.6 - shaftWidth / 2;
  target.push(createFlatQuad([at(tipU - 0.6, -1.1), at(tipU + 0.6, -1.1), at(tipU, -2.2), at(tipU, -2.2)], y));
}

/* ─────────────────────────────────────────────
 * 어린이보호구역
 * ───────────────────────────────────────────── */

/**
 * 학교 가까운 큰길·골목길 구간을 붉게 칠하고, 구간이 시작되는 곳에 "어린이보호구역" 글씨를 쓴다.
 * 글씨는 들어오는 운전자 쪽에서 읽히도록 (글자 아래가 운전자 쪽) 각 방향 차로에 하나씩.
 */
function buildSchoolZones(edges, obstacles) {
  const red = [];
  const texts = [];
  const textSpots = []; // 이미 쓴 글씨 자리 (도로가 짧게 끊겨 있어도 글씨가 겹쳐 찍히지 않게)
  const sample = {};
  const isNearSchool = (x, z) => Boolean(obstacles.schools.findNearest(x, z, SCHOOL_ZONE.distance));
  const addText = (point, travelX, travelZ, laneOffset, textWidth) => {
    if (textSpots.some(spot => Math.hypot(spot.x - point.x, spot.z - point.z) < SCHOOL_ZONE.textSpacing)) return;
    textSpots.push({ x: point.x, z: point.z });
    texts.push(createRoadText(point, travelX, travelZ, laneOffset, textWidth));
  };

  for (const edge of edges) {
    if (edge.category === 'service') continue;
    for (const run of collectRuns(edge.points, 2, isNearSchool)) {
      const path = createPath(run);
      if (path.length < SCHOOL_ZONE.minLength) continue;
      red.push(createRoadRibbon(run, edge.w - 0.3, LAYER.road + 0.015));

      const laneOffset = edge.ow ? 0 : edge.w / 4;
      const textWidth = Math.min(edge.ow ? edge.w - 1 : edge.w / 2 - 0.6, 3.2);
      if (textWidth < 1.5) continue;
      // a → b 로 들어오는 차: 구간 시작에서 조금 들어간 곳, 오른쪽 차로
      samplePath(path, Math.min(6, path.length / 3), sample);
      addText(sample, sample.dirX, sample.dirZ, laneOffset, textWidth);
      // b → a 로 들어오는 차 (양방향만): 구간 끝에서 조금 들어간 곳
      if (!edge.ow) {
        samplePath(path, Math.max(path.length - 6, (path.length * 2) / 3), sample);
        addText(sample, -sample.dirX, -sample.dirZ, laneOffset, textWidth);
      }
    }
  }
  return { red, texts };
}

// 선을 step 간격으로 따라가며 test(x, z) 가 참인 구간만 모은다
function collectRuns(points, step, test) {
  const path = createPath(points);
  const runs = [];
  let current = [];
  const sample = {};
  const count = Math.max(1, Math.ceil(path.length / step));
  for (let i = 0; i <= count; i++) {
    samplePath(path, (path.length * i) / count, sample);
    if (test(sample.x, sample.z)) {
      current.push({ x: sample.x, z: sample.z });
    } else {
      if (current.length >= 2) runs.push(current);
      current = [];
    }
  }
  if (current.length >= 2) runs.push(current);
  return runs;
}

// 선을 따라 납작한 띠 (짧은 직선 조각을 이어 붙인다: 붉은 포장은 2m 간격 점이라 충분히 매끈하다)
function createRoadRibbon(points, width, y) {
  const pieces = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    if (length < 0.01) continue;
    // 조각 사이 틈이 보이지 않게 조금씩 겹친다
    pieces.push(createFlatRect((a.x + b.x) / 2, (a.z + b.z) / 2, (b.x - a.x) / length, (b.z - a.z) / length, length + 0.3, width, y));
  }
  return mergeAll(pieces);
}

/**
 * 길바닥 글씨 한 장: 운전자가 달리는 방향(travel)이 글자의 "위", 오른쪽이 글자의 오른쪽.
 * 실제 노면 글씨처럼 진행 방향으로 길쭉하게 늘린다.
 */
function createRoadText(point, travelX, travelZ, laneOffset, width) {
  const rightX = -travelZ;
  const rightZ = travelX;
  const cx = point.x + rightX * laneOffset;
  const cz = point.z + rightZ * laneOffset;
  const halfW = width / 2;
  const halfL = SCHOOL_ZONE.textLength / 2;
  const corner = (r, u) => [cx + rightX * r * halfW + travelX * u * halfL, cz + rightZ * r * halfW + travelZ * u * halfL];
  // 순서: 왼쪽 아래 → 오른쪽 아래 → 오른쪽 위 → 왼쪽 위 (createFlatQuad 가 uv 를 이 순서로 붙인다)
  return createFlatQuad([corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)], LAYER.laneMark + 0.004);
}

/**
 * "어린이 / 보호구역" 흰 글씨 (바탕 투명).
 * 실제 노면 글씨처럼 두 줄로, 글자를 세로로 길게 늘린다. 운전자에게 가까운 줄(먼저 읽는 줄)이 캔버스 아래쪽.
 */
function createSchoolTextTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const context = canvas.getContext('2d');
  context.fillStyle = '#f2f1ec';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = `800 56px ${FONT_FAMILY}`;
  const lineHeight = canvas.height / SCHOOL_TEXT_LINES.length;
  SCHOOL_TEXT_LINES.forEach((line, i) => {
    const centerY = canvas.height - lineHeight * (i + 0.5); // 첫 줄은 아래
    context.save();
    context.translate(canvas.width / 2, centerY);
    context.scale(1, 2.1); // 세로로 길쭉하게
    context.fillText(line, 0, 0, canvas.width * 0.94);
    context.restore();
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
