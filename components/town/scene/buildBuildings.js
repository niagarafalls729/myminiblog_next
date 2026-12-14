/**
 * 건물: 벽(아파트 창문 / 상가 유리벽) + 옥상 난간(파라펫) + 옥상 소품 + 시청 깃발
 *
 * 수천 채를 하나씩 Mesh 로 만들면 느리니까 벽은 벽 무늬(스타일)별로, 지붕은 지붕끼리 한 덩어리로 합친다.
 * 건물마다 다른 색은 "꼭짓점 색(vertex color)"으로 칠한다.
 * 어떤 무늬·색을 쓸지는 buildingLooks.js, 벽 무늬 그림은 facadeTextures.js 에 있다.
 *
 * 좌표 규칙: 바닥 다각형은 넓이 공식 Σ(a.x·b.z − b.x·a.z)/2 가 양수가 되는 방향으로 돈다.
 *            이때 변(dx, dz)의 바깥쪽 법선은 (dz, −dx) 이다.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { PALETTE, SCALE } from './config';
import { FACADE_STYLES, createLookPicker } from './buildingLooks';
import { createFacadeTexture } from './facadeTextures';
import { clamp, createRandom, lerp, pick, toPoints } from './geometryHelpers';
import { createBuildingDetails } from './buildingDetails';
import { createSnowyMaterial } from './materials';

const CORNER_RADIUS = 0; // 모서리를 둥글게 깎는 반지름(m). 0 이면 실제 건물처럼 각진 모서리
const SMOOTH_TURN = (22 * Math.PI) / 180; // 이보다 덜 꺾이는 꼭짓점은 각 없이 매끈하게 잇는다
const WINDOW_CELL_WIDTH = 3.4; // 창문 한 칸 가로(m)
const WINDOW_CELL_HEIGHT = SCALE.floorHeight; // 창문 한 칸 세로(m) = 한 층 높이
const BLANK_U = [0.9, 1.1]; // 창문 무늬에서 "벽만 있는" 가로 구간 (짧은 벽·꺾이는 곳에 쓴다)
const LID_OVERHANG = 0.12; // 옥상 난간이 벽보다 튀어나온 길이 (거의 벽과 같은 면)
const LID_THICKNESS = 1.1; // 옥상 난간(파라펫) 높이
const NIGHT_GRID = 16; // 밤 창문 불빛 무늬 칸 수 (16 x 16 칸마다 켜짐/꺼짐이 다르다)

// 시청은 OSM 에 높이·층수 정보가 없어 3층으로 "추정"된다(실제로는 그보다 높다).
// 추정값일 때만 최소 높이를 둔다. GIS건물통합정보 등으로 실제 높이가 들어오면 그 값을 그대로 쓴다.
const CITY_HALL_GUESS_MIN_HEIGHT = 30;

/**
 * 실제 높이(m) → 디오라마에 보이는 높이
 * @param heightSource 높이 출처 (build-town-data 의 hs: 'gis' | 'gisFloors' | 'osm' | 'osmLevels' | 'guess')
 *                     없으면 추정값('guess')으로 본다
 */
export function toDisplayHeight(realHeight, kind, heightSource) {
  let height = clamp(realHeight * SCALE.buildingHeight, SCALE.minBuildingHeight, SCALE.maxBuildingHeight);
  const isGuess = !heightSource || heightSource === 'guess';
  if (kind === 'cityhall' && isGuess) height = Math.max(height, CITY_HALL_GUESS_MIN_HEIGHT);
  return height;
}

/** 옥상 난간까지 포함한 건물 꼭대기 높이 (이름표 위치 등에 쓴다) */
export function toRoofTopHeight(realHeight, kind, heightSource) {
  return toDisplayHeight(realHeight, kind, heightSource) + LID_THICKNESS;
}

/**
 * @param options.maxAnisotropy 창문 무늬를 비스듬히 볼 때 흐려지지 않게
 * @param options.obstacles createTownObstacles(data) 결과 (간판을 길 쪽 벽에 달 때, 아파트 단지를 묶을 때 쓴다)
 */
export function buildBuildings(data, { maxAnisotropy = 4, obstacles } = {}) {
  const group = new THREE.Group();
  group.name = 'buildings';
  const random = createRandom(7);

  // 벽은 무늬(스타일)마다 한 묶음: 90년대 아파트 / 새 아파트 / 빌라 / 사무실 / 유리 빌딩 / 대형 매장 / 학교
  const walls = {};
  for (const style of Object.keys(FACADE_STYLES)) walls[style] = createBuffer(true);
  const getLook = createLookPicker();
  const roofs = createBuffer(false);
  const rooftopProps = [];
  const detailEntries = []; // 동 번호·옥탑·간판을 달 건물 목록 (buildingDetails.js)
  let cityHallRoof = null;

  for (const building of data.buildings) {
    const points = cleanOutline(toPoints(building.p));
    if (points.length < 3 || Math.abs(signedArea(points)) < 6) continue;

    const height = toDisplayHeight(building.h, building.k, building.hs);
    // 연식·구조·단지·종류로 벽 무늬와 색을 고른다 (같은 단지는 같은 색)
    const { style, wallColor, roofColor, parapetColor, accentColor } = getLook(building, points, random);

    const outline = createSoftOutline(points, CORNER_RADIUS);
    addWalls(walls[style], outline, height, wallColor, random);
    // 난간 옆면(아파트·학교는 옥상색, 나머지는 벽색보다 어둡게) + 윗면은 옥상 바닥색
    addLid(roofs, outline, height, parapetColor, roofColor);

    if (building.k === 'cityhall') {
      cityHallRoof = { ...getCentroid(points), y: height + LID_THICKNESS };
    } else {
      addRooftopProps(rooftopProps, points, height + LID_THICKNESS, random);
    }
    detailEntries.push({ building, points, height, wallColor, roofColor, accentColor, style });
  }

  /* ── 벽: 창문 무늬(낮) + 켜진 창문 불빛(밤) ── */
  const nightTexture = createNightWindowTexture(createRandom(99));
  nightTexture.repeat.set(1 / NIGHT_GRID, 1 / NIGHT_GRID);
  nightTexture.anisotropy = maxAnisotropy;

  const wallMaterials = [];
  for (const style of Object.keys(walls)) {
    if (walls[style].vertexCount === 0) continue; // 이 모양의 건물이 하나도 없으면 건너뛴다
    const windowTexture = createFacadeTexture(style);
    windowTexture.anisotropy = maxAnisotropy;
    const { roughness, metalness, lit } = FACADE_STYLES[style];
    const wallMaterial = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: windowTexture,
      // 창이 없는 벽(대형 매장)은 밤에도 불빛 무늬를 켜지 않는다
      emissive: lit ? '#ffffff' : '#000000',
      emissiveMap: lit ? nightTexture : null,
      emissiveIntensity: 0,
      roughness,
      metalness,
    });
    const wallMesh = new THREE.Mesh(toGeometry(walls[style]), wallMaterial);
    wallMesh.castShadow = true;
    wallMesh.receiveShadow = true;
    group.add(wallMesh);
    wallMaterials.push(wallMaterial);
  }

  /* ── 옥상 난간 + 옥상 바닥 (눈이 오면 윗면이 하얗게) ── */
  const roofMesh = new THREE.Mesh(toGeometry(roofs), createSnowyMaterial({ vertexColors: true, roughness: 0.92 }, 1));
  roofMesh.castShadow = true;
  roofMesh.receiveShadow = true;
  group.add(roofMesh);

  /* ── 옥상 소품 (실외기, 물탱크) ── */
  group.add(createRooftopPropMeshes(rooftopProps));

  /* ── 아파트 동 번호·옥탑, 상가 간판 ── */
  const details = obstacles ? createBuildingDetails(detailEntries, { obstacles }) : null;
  if (details) group.add(details.group);

  /* ── 시청 옥상 깃발 ── */
  const flag = cityHallRoof ? createFlag(cityHallRoof) : null;
  if (flag) group.add(flag.group);

  // 밤이 되면 창문 불이 켜진다 (nightFactor: 0 = 낮, 1 = 밤)
  function setNight(nightFactor, lateNight = 0) {
    // 새벽에는 잠든 집이 많아서 조금 어둡게
    const intensity = nightFactor * lerp(1.15, 0.55, lateNight);
    for (const wallMaterial of wallMaterials) wallMaterial.emissiveIntensity = intensity;
    details?.setNight(nightFactor);
  }

  function update(elapsed, wind) {
    flag?.update(elapsed, wind);
  }

  return { group, setNight, update, cityHallRoof };
}

/* ─────────────────────────────────────────────
 * 바닥 다각형 다듬기
 * ───────────────────────────────────────────── */

function signedArea(points) {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    sum += a.x * b.z - b.x * a.z;
  }
  return sum / 2;
}

// 너무 가까운 점을 빼고, 도는 방향을 통일한다
function cleanOutline(points) {
  const cleaned = [];
  for (const point of points) {
    const last = cleaned[cleaned.length - 1];
    if (!last || Math.hypot(point.x - last.x, point.z - last.z) > 0.4) cleaned.push(point);
  }
  while (cleaned.length > 2) {
    const first = cleaned[0];
    const last = cleaned[cleaned.length - 1];
    if (Math.hypot(first.x - last.x, first.z - last.z) > 0.4) break;
    cleaned.pop();
  }
  if (signedArea(cleaned) < 0) cleaned.reverse();
  return cleaned;
}

function getCentroid(points) {
  let x = 0;
  let z = 0;
  for (const point of points) {
    x += point.x;
    z += point.z;
  }
  return { x: x / points.length, z: z / points.length };
}

function normalize2(x, z) {
  const length = Math.hypot(x, z) || 1;
  return { x: x / length, z: z / length };
}

/**
 * 모서리를 둥글게 깎은 외곽선을 만든다.
 * 점마다 법선(nIn: 들어오는 변 쪽, nOut: 나가는 변 쪽)을 같이 저장한다.
 *  - 둥근 모서리 / 거의 일직선인 곳: nIn = nOut → 매끈하게 보인다
 *  - 너무 좁아서 못 깎은 모서리: nIn ≠ nOut → 각지게 보인다
 *  - arcAfter: 이 점에서 다음 점까지가 둥근 모서리(호)인지
 */
function createSoftOutline(points, maxRadius) {
  const count = points.length;
  const outline = [];

  for (let i = 0; i < count; i++) {
    const prev = points[(i - 1 + count) % count];
    const current = points[i];
    const next = points[(i + 1) % count];
    const inLength = Math.hypot(current.x - prev.x, current.z - prev.z);
    const outLength = Math.hypot(next.x - current.x, next.z - current.z);
    const dirIn = { x: (current.x - prev.x) / inLength, z: (current.z - prev.z) / inLength };
    const dirOut = { x: (next.x - current.x) / outLength, z: (next.z - current.z) / outLength };
    const normalIn = { x: dirIn.z, z: -dirIn.x };
    const normalOut = { x: dirOut.z, z: -dirOut.x };

    // 꺾이는 각도 (+ 는 볼록한 모서리, − 는 오목한 모서리)
    const turn = Math.atan2(dirIn.x * dirOut.z - dirIn.z * dirOut.x, dirIn.x * dirOut.x + dirIn.z * dirOut.z);
    const absTurn = Math.abs(turn);

    // 1) 거의 일직선 → 꺾임 없이 매끈하게
    if (absTurn < SMOOTH_TURN) {
      const normal = normalize2(normalIn.x + normalOut.x, normalIn.z + normalOut.z);
      outline.push({ x: current.x, z: current.z, nIn: normal, nOut: normal, arcAfter: false, hard: false });
      continue;
    }

    // 2) 양옆 변 길이의 40% 안에서 깎을 수 있는 만큼 둥글게
    const tanHalf = Math.tan((Math.PI - absTurn) / 2);
    const radius = Math.min(maxRadius, 0.4 * Math.min(inLength, outLength) * tanHalf);

    // 3) 너무 좁거나 거의 되돌아가는 뾰족한 모서리 → 각진 그대로
    if (radius < 0.35 || absTurn > Math.PI * 0.92) {
      outline.push({ x: current.x, z: current.z, nIn: normalIn, nOut: normalOut, arcAfter: false, hard: true });
      continue;
    }

    const tangentDistance = radius / tanHalf;
    const convexSign = turn > 0 ? 1 : -1;
    const start = { x: current.x - dirIn.x * tangentDistance, z: current.z - dirIn.z * tangentDistance };
    const center = {
      x: start.x - convexSign * radius * normalIn.x,
      z: start.z - convexSign * radius * normalIn.z,
    };
    const steps = Math.max(2, Math.ceil(absTurn / (Math.PI / 10)));

    for (let step = 0; step <= steps; step++) {
      // 법선을 normalIn 에서 normalOut 까지 조금씩 돌리면서 호 위의 점을 찍는다
      const angle = (turn * step) / steps;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const normal = { x: normalIn.x * cos - normalIn.z * sin, z: normalIn.x * sin + normalIn.z * cos };
      outline.push({
        x: center.x + convexSign * radius * normal.x,
        z: center.z + convexSign * radius * normal.z,
        nIn: normal,
        nOut: normal,
        arcAfter: step < steps,
        hard: false,
      });
    }
  }
  return outline;
}

// 외곽선을 바깥으로 distance 만큼 넓힌다 (지붕 처마)
function offsetOutlinePoint(point, distance) {
  const direction = normalize2(point.nIn.x + point.nOut.x, point.nIn.z + point.nOut.z);
  const cosine = Math.max(0.5, direction.x * point.nIn.x + direction.z * point.nIn.z);
  const scale = distance / cosine;
  return { x: point.x + direction.x * scale, z: point.z + direction.z * scale, nIn: point.nIn, nOut: point.nOut };
}

/* ─────────────────────────────────────────────
 * 합칠 도형을 모아 두는 버퍼
 * ───────────────────────────────────────────── */

function createBuffer(withUv) {
  return { positions: [], normals: [], colors: [], uvs: withUv ? [] : null, indices: [], vertexCount: 0 };
}

function pushVertex(buffer, x, y, z, nx, ny, nz, color, u = 0, v = 0) {
  buffer.positions.push(x, y, z);
  buffer.normals.push(nx, ny, nz);
  buffer.colors.push(color.r, color.g, color.b);
  if (buffer.uvs) buffer.uvs.push(u, v);
  return buffer.vertexCount++;
}

// 삼각형이 원하는 쪽(위 +1 / 아래 −1)을 보도록 감는 순서를 맞춰서 넣는다
function pushTriangleFacing(buffer, a, b, c, upSign) {
  const p = buffer.positions;
  const ax = p[a * 3];
  const az = p[a * 3 + 2];
  const normalY = (p[b * 3 + 2] - az) * (p[c * 3] - ax) - (p[b * 3] - ax) * (p[c * 3 + 2] - az);
  if (normalY * upSign >= 0) buffer.indices.push(a, b, c);
  else buffer.indices.push(a, c, b);
}

function toGeometry(buffer) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(buffer.positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(buffer.normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(buffer.colors, 3));
  if (buffer.uvs) geometry.setAttribute('uv', new THREE.Float32BufferAttribute(buffer.uvs, 2));
  geometry.setIndex(buffer.indices);
  geometry.computeBoundingSphere();
  return geometry;
}

/* ─────────────────────────────────────────────
 * 벽
 * ───────────────────────────────────────────── */

// 벽 한 칸 (a → b 변을 세운 사각형). 바깥에서 봤을 때 앞면이 되도록 감는다
function addWallQuad(buffer, a, b, bottomY, topY, color, u0, u1, v0, v1) {
  const aBottom = pushVertex(buffer, a.x, bottomY, a.z, a.nOut.x, 0, a.nOut.z, color, u0, v0);
  const bBottom = pushVertex(buffer, b.x, bottomY, b.z, b.nIn.x, 0, b.nIn.z, color, u1, v0);
  const bTop = pushVertex(buffer, b.x, topY, b.z, b.nIn.x, 0, b.nIn.z, color, u1, v1);
  const aTop = pushVertex(buffer, a.x, topY, a.z, a.nOut.x, 0, a.nOut.z, color, u0, v1);
  buffer.indices.push(aBottom, bTop, bBottom, aBottom, aTop, bTop);
}

/**
 * 벽을 세운다. 창문이 칸에 딱 맞도록 "곧은 구간" 길이에 맞춰 창문 칸 수를 정하고,
 * 둥근 모서리에는 창문이 없는 벽 부분만 보이게 한다.
 */
function addWalls(buffer, outline, height, color, random) {
  const count = outline.length;
  const rows = Math.max(1, Math.round(height / WINDOW_CELL_HEIGHT));
  // 건물마다 밤 불빛 무늬를 다르게 (정수 칸만큼 밀기)
  const offsetU = Math.floor(random() * NIGHT_GRID);
  const offsetV = Math.floor(random() * NIGHT_GRID);
  const v0 = offsetV;
  const v1 = offsetV + rows;

  const segments = outline.map((point, i) => {
    const next = outline[(i + 1) % count];
    return { a: point, b: next, length: Math.hypot(next.x - point.x, next.z - point.z), arc: point.arcAfter };
  });

  // 창문 줄이 새로 시작되는 곳: 호의 시작/끝, 각진 모서리
  const isRunStart = i => segments[i].arc || segments[(i - 1 + count) % count].arc || outline[i].hard;
  let startIndex = 0;
  for (let i = 0; i < count; i++) {
    if (isRunStart(i)) {
      startIndex = i;
      break;
    }
  }

  let i = 0;
  while (i < count) {
    const segment = segments[(startIndex + i) % count];

    // 둥근 모서리: 창문 없는 벽
    if (segment.arc) {
      addWallQuad(buffer, segment.a, segment.b, 0, height, color, BLANK_U[0] + offsetU, BLANK_U[1] + offsetU, v0, v1);
      i++;
      continue;
    }

    // 곧은 구간을 모은다
    const run = [segment];
    let j = i + 1;
    while (j < count && !isRunStart((startIndex + j) % count)) {
      run.push(segments[(startIndex + j) % count]);
      j++;
    }
    const runLength = run.reduce((sum, item) => sum + item.length, 0);
    const columns = runLength >= 2.2 ? Math.max(1, Math.round(runLength / WINDOW_CELL_WIDTH)) : 0;

    let along = 0;
    for (const item of run) {
      let u0 = BLANK_U[0];
      let u1 = BLANK_U[1];
      if (columns > 0) {
        u0 = (along / runLength) * columns;
        u1 = ((along + item.length) / runLength) * columns;
      }
      addWallQuad(buffer, item.a, item.b, 0, height, color, u0 + offsetU, u1 + offsetU, v0, v1);
      along += item.length;
    }
    i = j;
  }
}

/* ─────────────────────────────────────────────
 * 옥상 난간 (벽 위에 얹힌 낮은 담 + 옥상 바닥)
 * ───────────────────────────────────────────── */

function addLid(buffer, outline, height, sideColor, topColor) {
  const lid = outline.map(point => offsetOutlinePoint(point, LID_OVERHANG));
  const count = lid.length;
  const bottomY = height;
  const topY = height + LID_THICKNESS;

  // 1) 옆면
  for (let i = 0; i < count; i++) {
    addWallQuad(buffer, lid[i], lid[(i + 1) % count], bottomY, topY, sideColor, 0, 0, 0, 0);
  }

  // 2) 윗면
  const topStart = buffer.vertexCount;
  lid.forEach(point => pushVertex(buffer, point.x, topY, point.z, 0, 1, 0, topColor));
  const contour = lid.map(point => new THREE.Vector2(point.x, point.z));
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(contour, [])) {
    pushTriangleFacing(buffer, topStart + a, topStart + b, topStart + c, 1);
  }

  // 3) 처마 밑 (벽과 뚜껑 가장자리 사이의 좁은 띠, 아래를 본다)
  for (let i = 0; i < count; i++) {
    const next = (i + 1) % count;
    const innerA = pushVertex(buffer, outline[i].x, bottomY, outline[i].z, 0, -1, 0, sideColor);
    const innerB = pushVertex(buffer, outline[next].x, bottomY, outline[next].z, 0, -1, 0, sideColor);
    const outerB = pushVertex(buffer, lid[next].x, bottomY, lid[next].z, 0, -1, 0, sideColor);
    const outerA = pushVertex(buffer, lid[i].x, bottomY, lid[i].z, 0, -1, 0, sideColor);
    pushTriangleFacing(buffer, innerA, innerB, outerB, -1);
    pushTriangleFacing(buffer, innerA, outerB, outerA, -1);
  }
}

/* ─────────────────────────────────────────────
 * 옥상 소품
 * ───────────────────────────────────────────── */

function isPointInPolygon(x, z, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i];
    const b = points[j];
    if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
}

function distanceToOutline(x, z, points) {
  let best = Infinity;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    best = Math.min(best, Math.hypot(a.x + dx * t - x, a.z + dz * t - z));
  }
  return best;
}

function addRooftopProps(list, points, roofY, random) {
  const area = Math.abs(signedArea(points));
  if (area < 140 || roofY < 7) return;
  const wanted = area > 900 ? 3 : area > 400 ? 2 : 1;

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

  let placed = 0;
  for (let attempt = 0; attempt < 14 && placed < wanted; attempt++) {
    const x = lerp(minX, maxX, 0.15 + random() * 0.7);
    const z = lerp(minZ, maxZ, 0.15 + random() * 0.7);
    if (!isPointInPolygon(x, z, points) || distanceToOutline(x, z, points) < 2.6) continue;
    const isTank = random() < 0.4;
    list.push({
      x,
      z,
      y: roofY,
      type: isTank ? 'tank' : 'box',
      color: isTank ? pick(PALETTE.rooftopProps.slice(2), random) : pick(PALETTE.rooftopProps.slice(0, 2), random),
      rotation: random() * Math.PI,
    });
    placed++;
  }
}

function createRooftopPropMeshes(props) {
  const group = new THREE.Group();
  const boxes = props.filter(prop => prop.type === 'box');
  const tanks = props.filter(prop => prop.type === 'tank');

  // 실외기: 둥근 상자
  const boxGeometry = new RoundedBoxGeometry(2.4, 1.4, 1.7, 2, 0.32);
  boxGeometry.translate(0, 0.7, 0);
  // 물탱크: 통 + 동그란 뚜껑
  const tankBody = new THREE.CylinderGeometry(1.05, 1.05, 1.8, 14);
  tankBody.translate(0, 0.9, 0);
  const tankCap = new THREE.SphereGeometry(1.05, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  tankCap.scale(1, 0.45, 1);
  tankCap.translate(0, 1.8, 0);
  const tankGeometry = mergeTwo(tankBody, tankCap);

  const material = createSnowyMaterial({ color: '#ffffff', roughness: 0.6 }, 1);
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3(1, 1, 1);
  const up = new THREE.Vector3(0, 1, 0);
  const color = new THREE.Color();

  for (const [list, geometry] of [
    [boxes, boxGeometry],
    [tanks, tankGeometry],
  ]) {
    if (list.length === 0) continue;
    const mesh = new THREE.InstancedMesh(geometry, material, list.length);
    list.forEach((prop, index) => {
      quaternion.setFromAxisAngle(up, prop.rotation);
      matrix.compose(new THREE.Vector3(prop.x, prop.y, prop.z), quaternion, scale);
      mesh.setMatrixAt(index, matrix);
      mesh.setColorAt(index, color.set(prop.color));
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

// 두 도형을 하나로 (BufferGeometryUtils 를 쓰지 않는 간단한 버전: 속성이 같은 경우만)
function mergeTwo(first, second) {
  const a = first.index ? first.toNonIndexed() : first;
  const b = second.index ? second.toNonIndexed() : second;
  const merged = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) {
    const left = a.getAttribute(name).array;
    const right = b.getAttribute(name).array;
    const joined = new Float32Array(left.length + right.length);
    joined.set(left, 0);
    joined.set(right, left.length);
    merged.setAttribute(name, new THREE.BufferAttribute(joined, a.getAttribute(name).itemSize));
  }
  first.dispose();
  second.dispose();
  return merged;
}

/* ─────────────────────────────────────────────
 * 시청 깃발 (바람에 펄럭인다)
 * ───────────────────────────────────────────── */

function createFlag(roof) {
  const group = new THREE.Group();
  group.position.set(roof.x, roof.y, roof.z);

  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.2, 11, 8),
    new THREE.MeshStandardMaterial({ color: '#f4f1ea', roughness: 0.4 })
  );
  pole.position.y = 5.5;
  pole.castShadow = true;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 8), new THREE.MeshStandardMaterial({ color: '#ffcf5c' }));
  knob.position.y = 11.1;

  // 깃발 천: 가로로 잘게 나눠서 물결 모양으로 움직인다
  const flagWidth = 5;
  const flagHeight = 3.2;
  const cloth = new THREE.PlaneGeometry(flagWidth, flagHeight, 14, 4);
  cloth.translate(flagWidth / 2 + 0.2, 9.2, 0);
  const basePositions = cloth.attributes.position.array.slice();
  const clothMesh = new THREE.Mesh(
    cloth,
    new THREE.MeshStandardMaterial({ map: createFlagTexture(), side: THREE.DoubleSide, roughness: 0.7 })
  );
  clothMesh.castShadow = true;

  group.add(pole, knob, clothMesh);

  function update(elapsed, wind = 0.3) {
    const position = cloth.attributes.position;
    for (let i = 0; i < position.count; i++) {
      const x = basePositions[i * 3] - 0.2; // 깃대에서 떨어진 거리
      const wave = Math.sin(x * 1.3 - elapsed * (3 + wind * 4)) * 0.28 * (x / flagWidth) * (0.6 + wind);
      position.setZ(i, basePositions[i * 3 + 2] + wave);
    }
    position.needsUpdate = true;
    cloth.computeVertexNormals();
  }

  return { group, update };
}

function createFlagTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 80;
  const context = canvas.getContext('2d');
  // 무늬 없는 흰 깃발 + 아래쪽 남색 띠 (특정 단체의 상징을 흉내 내지 않는다)
  context.fillStyle = '#f2f1ed';
  context.fillRect(0, 0, 128, 80);
  context.fillStyle = '#2f4f78';
  context.fillRect(0, 66, 128, 14);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/* ─────────────────────────────────────────────
 * 밤 창문 불빛 텍스처 (낮 벽 무늬는 facadeTextures.js)
 * ───────────────────────────────────────────── */

// 밤에 켜진 창문: 16 x 16 칸 중 일부만 따뜻한 색으로 빛난다 (검은색 = 꺼짐)
function createNightWindowTexture(random) {
  const cell = 32;
  const size = cell * NIGHT_GRID;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  context.fillStyle = '#000000';
  context.fillRect(0, 0, size, size);

  const lightColors = ['#ffd27f', '#ffe3a1', '#ffc46b', '#fff0c4', '#ffb86b', '#d6e6ff'];
  for (let row = 0; row < NIGHT_GRID; row++) {
    for (let column = 0; column < NIGHT_GRID; column++) {
      if (random() > 0.46) continue;
      context.fillStyle = pick(lightColors, random);
      context.fillRect(column * cell + cell * 0.12, row * cell + cell * 0.2, cell * 0.76, cell * 0.56);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}
