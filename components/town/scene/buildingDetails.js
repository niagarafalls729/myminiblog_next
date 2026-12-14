/**
 * 건물 디테일
 *  - 아파트: 옆벽(좁은 쪽 벽) 꼭대기 근처의 큰 동 번호("101"), 옥상의 옥탑(엘리베이터 기계실·계단실)
 *  - 상가 : 길 쪽 벽에 층마다 가로 간판, 모서리에 세로 간판 (밤이 되면 불이 켜진다)
 *
 * buildBuildings.js 가 건물을 세우면서 모아 준 목록(entries)으로 만든다.
 * 간판 글자는 "편의점·약국·학원"처럼 흔한 업종 이름만 쓴다 (실제 상호·브랜드는 쓰지 않는다).
 *
 * 좌표 규칙: 바닥 다각형은 넓이가 양수가 되는 방향으로 돈다 → 변(dx, dz)의 바깥쪽 법선은 (dz, −dx)
 */
import * as THREE from 'three';
import { SCALE } from './config';
import { createRandom, pick } from './geometryHelpers';
import { isPointInPolygon } from './spatialIndex';

const FONT_FAMILY = '"Pretendard", "Malgun Gothic", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';

/* ── 아파트 ── */
const APARTMENT_MIN_HEIGHT = 18; // 이보다 낮은 주거 건물은 동 번호를 달지 않는다 (m)
const COMPLEX_CLUSTER_DISTANCE = 70; // 단지 경계가 없을 때, 이 거리 안의 아파트끼리 한 단지로 본다 (m)
const NUMBER_CELL = { width: 192, height: 72, columns: 16 }; // 동 번호 아틀라스 한 칸 (px)
const MAX_NUMBERS = 880; // 아틀라스에 넣을 수 있는 서로 다른 동 번호 수 (16 × 55 칸, 높이 3960px)
const GABLE_BAND = { top: 0.15, height: 1.8 }; // 옆벽 꼭대기 색띠: 지붕 아래 몇 m 부터, 높이 (m)
const PENTHOUSE = { length: 5.5, height: 3.4 }; // 옥탑 크기 (m)

/* ── 상가 간판 ── */
const SIGN_WORDS = [
  '편의점', '약국', '치킨', '카페', '분식', '수학학원', '영어학원', '미용실',
  '부동산', '안경원', 'PC방', '노래방', '한의원', '치과', '세탁소', '정육점',
  '베이커리', '김밥', '호프', '국밥', '피아노', '태권도', '마트', '내과',
  '소아과', '네일', '꽃집', '반찬가게', '휴대폰', '떡볶이', '삼겹살', '독서실',
];
const VERTICAL_SIGN_WORDS = ['약국', '치과', '내과', '학원', '노래방', 'PC방', '호프', '한의원', '안과', '병원', '당구장', '모텔', '사우나', '스크린골프', '피부과', '정형외과'];
// [바탕색, 글자색] — 우리나라 간판처럼 원색 위주, 너무 형광 같지는 않게
const SIGN_COLORS = [
  ['#c4362c', '#ffffff'], ['#1f5ea6', '#ffffff'], ['#2d8549', '#ffffff'], ['#efc02f', '#2a2a2a'],
  ['#f4f2ec', '#c4362c'], ['#f4f2ec', '#1f5ea6'], ['#24262a', '#efc02f'], ['#e2742a', '#ffffff'],
  ['#6a3f9c', '#ffffff'], ['#13807f', '#ffffff'], ['#24262a', '#ffffff'], ['#f4f2ec', '#2d8549'],
];
const SIGN_CELL = { width: 1024, height: 64 }; // 가로 간판 한 칸: 아주 길게 그리고 필요한 폭만 잘라 쓴다 (px)
const VERTICAL_CELL = { width: 64, height: 320 }; // 세로 간판 한 칸 (px)
const SIGN_FRAME = '#3c3f44'; // 간판 테두리·옆면
const SIGN_DEPTH = 0.22; // 간판 두께 (m)
const STOREFRONT_LENGTH = 7; // 가게 한 칸 폭 (m)
const FLOOR = SCALE.floorHeight;

/**
 * @param entries buildBuildings 가 모은 건물 목록 [{ building, points, height, wallColor, roofColor }]
 * @param options.obstacles createTownObstacles(data) 결과 (단지 경계, 길 위치)
 * @returns {{ group, setNight }}
 */
export function createBuildingDetails(entries, { obstacles }) {
  const group = new THREE.Group();
  group.name = 'buildingDetails';
  const random = createRandom(2024);

  const apartments = entries.filter(entry => entry.building.k === 'home' && entry.height >= APARTMENT_MIN_HEIGHT);
  const shops = entries.filter(entry => entry.building.k === 'shop');

  group.add(createApartmentNumbers(apartments, obstacles));
  group.add(createPenthouses(apartments));
  const signs = createShopSigns(shops, obstacles, random);
  group.add(signs.group);

  return { group, setNight: signs.setNight };
}

/* ─────────────────────────────────────────────
 * 공통: 외곽선 도우미
 * ───────────────────────────────────────────── */

// 외곽선의 변 목록 { a, b, length, dirX, dirZ, normalX, normalZ, midX, midZ }
function getEdges(points) {
  return points.map((a, i) => {
    const b = points[(i + 1) % points.length];
    const length = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const dirX = (b.x - a.x) / length;
    const dirZ = (b.z - a.z) / length;
    return { a, b, length, dirX, dirZ, normalX: dirZ, normalZ: -dirX, midX: (a.x + b.x) / 2, midZ: (a.z + b.z) / 2 };
  });
}

function getCenter(points) {
  let x = 0;
  let z = 0;
  for (const point of points) {
    x += point.x;
    z += point.z;
  }
  return { x: x / points.length, z: z / points.length };
}

/* ─────────────────────────────────────────────
 * 사각 면 쌓기 (간판·번호판을 한 덩어리 도형으로 합치기 위한 버퍼)
 * ───────────────────────────────────────────── */

function createQuadBuffer() {
  return { positions: [], normals: [], uvs: [], indices: [] };
}

/**
 * 네 꼭짓점(바깥에서 봤을 때 왼쪽 아래 → 오른쪽 아래 → 오른쪽 위 → 왼쪽 위)으로 사각형 한 장을 넣는다
 * @param uv [u0, v0, u1, v1] 텍스처에서 쓸 범위
 */
function pushQuad(buffer, corners, normal, uv) {
  const start = buffer.positions.length / 3;
  for (const corner of corners) buffer.positions.push(corner.x, corner.y, corner.z);
  for (let i = 0; i < 4; i++) buffer.normals.push(normal.x, normal.y, normal.z);
  const [u0, v0, u1, v1] = uv;
  buffer.uvs.push(u0, v0, u1, v0, u1, v1, u0, v1);
  buffer.indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
}

/**
 * 상자 하나 (간판). 축 세 개로 방향을 정한다
 *  - right: 앞면에서 봤을 때 오른쪽, up: 위, front: 앞면이 보는 쪽
 * @param faces { front, back, side } 면마다 쓸 텍스처 범위 (back 이 없으면 side 와 같게)
 */
function pushBox(buffer, center, axes, size, faces) {
  const { right, up, front } = axes;
  const halfW = size.width / 2;
  const halfH = size.height / 2;
  const halfD = size.depth / 2;
  const corner = (r, u, f) => ({
    x: center.x + right.x * r * halfW + up.x * u * halfH + front.x * f * halfD,
    y: center.y + right.y * r * halfW + up.y * u * halfH + front.y * f * halfD,
    z: center.z + right.z * r * halfW + up.z * u * halfH + front.z * f * halfD,
  });
  const negate = v => ({ x: -v.x, y: -v.y, z: -v.z });
  // 앞
  pushQuad(buffer, [corner(-1, -1, 1), corner(1, -1, 1), corner(1, 1, 1), corner(-1, 1, 1)], front, faces.front);
  // 뒤 (뒤에서 봤을 때 왼쪽 아래부터)
  pushQuad(buffer, [corner(1, -1, -1), corner(-1, -1, -1), corner(-1, 1, -1), corner(1, 1, -1)], negate(front), faces.back || faces.side);
  // 오른쪽·왼쪽
  pushQuad(buffer, [corner(1, -1, 1), corner(1, -1, -1), corner(1, 1, -1), corner(1, 1, 1)], right, faces.side);
  pushQuad(buffer, [corner(-1, -1, -1), corner(-1, -1, 1), corner(-1, 1, 1), corner(-1, 1, -1)], negate(right), faces.side);
  // 위·아래
  pushQuad(buffer, [corner(-1, 1, 1), corner(1, 1, 1), corner(1, 1, -1), corner(-1, 1, -1)], up, faces.side);
  pushQuad(buffer, [corner(-1, -1, -1), corner(1, -1, -1), corner(1, -1, 1), corner(-1, -1, 1)], negate(up), faces.side);
}

function toGeometry(buffer) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(buffer.positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(buffer.normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(buffer.uvs, 2));
  geometry.setIndex(buffer.indices);
  return geometry;
}

function createCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function toTexture(canvas) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/* ─────────────────────────────────────────────
 * 아파트 동 번호
 * ───────────────────────────────────────────── */

/**
 * 아파트 옆벽 꼭대기에 단지 색띠와 동 번호를 붙인다.
 *  - 동 번호: GIS건물통합정보의 실제 동 번호(building.dn)가 있으면 그것을,
 *    없으면 단지로 묶어 101동부터 차례로 매긴 번호를 쓴다 (북쪽 줄부터, 같은 줄에서는 서쪽부터)
 *  - 색띠: 단지마다 다른 색 (buildingLooks.js 의 accentColor)
 */
function createApartmentNumbers(apartments, obstacles) {
  const group = new THREE.Group();
  if (apartments.length === 0) return group;

  groupIntoComplexes(apartments, obstacles); // entry.number 에 순서 번호를 매긴다
  for (const entry of apartments) {
    if (entry.building.dn) entry.number = entry.building.dn; // 실제 동 번호가 있으면 그것으로
  }

  // 실제로 쓰는 번호만 아틀라스에 그린다 (번호 → 칸 위치)
  const numbers = [...new Set(apartments.map(entry => entry.number))].sort((a, b) => a - b).slice(0, MAX_NUMBERS);
  const cellOf = new Map(numbers.map((number, index) => [number, index]));
  const atlas = createNumberAtlas(numbers);
  const buffer = createQuadBuffer();
  const band = { positions: [], normals: [], colors: [], indices: [] };
  for (const entry of apartments) {
    const gables = getGableEdges(entry.points);
    if (entry.accentColor) {
      for (const edge of gables) addGableBand(band, edge, entry.height, entry.accentColor);
    }
    const cell = cellOf.get(entry.number);
    if (cell === undefined) continue;
    const column = cell % NUMBER_CELL.columns;
    const row = Math.floor(cell / NUMBER_CELL.columns);
    const uv = [
      (column * NUMBER_CELL.width) / atlas.width,
      1 - ((row + 1) * NUMBER_CELL.height) / atlas.height,
      ((column + 1) * NUMBER_CELL.width) / atlas.width,
      1 - (row * NUMBER_CELL.height) / atlas.height,
    ];
    for (const edge of gables) {
      const width = Math.min(edge.length * 0.7, 11); // 멀리서도 보이게 크게 (실제 아파트 동 번호도 몇 m 짜리다)
      const height = (width * NUMBER_CELL.height) / NUMBER_CELL.width;
      // 색띠가 있으면 그 아래에 번호를 단다
      const top = entry.accentColor ? entry.height - GABLE_BAND.top - GABLE_BAND.height - 0.6 : entry.height - 1.4;
      const bottom = top - height;
      const halfWidth = width / 2;
      // 바깥에서 봤을 때 왼쪽 = 변의 끝(b) 쪽
      const left = { x: edge.midX + edge.dirX * halfWidth, z: edge.midZ + edge.dirZ * halfWidth };
      const right = { x: edge.midX - edge.dirX * halfWidth, z: edge.midZ - edge.dirZ * halfWidth };
      const out = 0.06; // 벽에서 살짝 띄운다 (겹쳐서 깜빡이지 않게)
      const offsetX = edge.normalX * out;
      const offsetZ = edge.normalZ * out;
      pushQuad(
        buffer,
        [
          { x: left.x + offsetX, y: bottom, z: left.z + offsetZ },
          { x: right.x + offsetX, y: bottom, z: right.z + offsetZ },
          { x: right.x + offsetX, y: top, z: right.z + offsetZ },
          { x: left.x + offsetX, y: top, z: left.z + offsetZ },
        ],
        { x: edge.normalX, y: 0, z: edge.normalZ },
        uv
      );
    }
  }

  if (band.indices.length > 0) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(band.positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(band.normals, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(band.colors, 3));
    geometry.setIndex(band.indices);
    const bandMesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }));
    bandMesh.receiveShadow = true;
    group.add(bandMesh);
  }

  if (buffer.indices.length === 0) return group;
  const material = new THREE.MeshStandardMaterial({ map: toTexture(atlas), transparent: true, alphaTest: 0.35, roughness: 0.8 });
  const mesh = new THREE.Mesh(toGeometry(buffer), material);
  mesh.receiveShadow = true;
  group.add(mesh);
  return group;
}

/**
 * 옆벽 꼭대기 색띠 한 장 (벽 폭 거의 전체, 벽에서 살짝 띄운다)
 * 90년대 아파트는 옆벽 위쪽에 단지 색으로 띠·무늬를 칠한 경우가 많다.
 */
function addGableBand(band, edge, buildingHeight, color) {
  const top = buildingHeight - GABLE_BAND.top;
  const bottom = top - GABLE_BAND.height;
  const halfWidth = (edge.length * 0.96) / 2;
  const out = 0.05;
  const left = { x: edge.midX + edge.dirX * halfWidth + edge.normalX * out, z: edge.midZ + edge.dirZ * halfWidth + edge.normalZ * out };
  const right = { x: edge.midX - edge.dirX * halfWidth + edge.normalX * out, z: edge.midZ - edge.dirZ * halfWidth + edge.normalZ * out };
  const start = band.positions.length / 3;
  band.positions.push(left.x, bottom, left.z, right.x, bottom, right.z, right.x, top, right.z, left.x, top, left.z);
  for (let i = 0; i < 4; i++) {
    band.normals.push(edge.normalX, 0, edge.normalZ);
    band.colors.push(color.r, color.g, color.b);
  }
  band.indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
}

/**
 * 아파트를 단지별로 묶고 단지마다 101동부터 entry.number 를 매긴다 → [[단지1 아파트…], [단지2 …]]
 * OSM 단지 경계(landuse=residential) 안이면 그 경계로, 아니면 가까운 아파트끼리 묶는다.
 */
function groupIntoComplexes(apartments, obstacles) {
  const groups = new Map();
  const loose = [];
  for (const entry of apartments) {
    entry.center = getCenter(entry.points);
    const area = obstacles.complexes.find(entry.center.x, entry.center.z);
    if (area) {
      if (!groups.has(area)) groups.set(area, []);
      groups.get(area).push(entry);
    } else {
      loose.push(entry);
    }
  }

  // 경계가 없는 아파트: 가까운 것끼리 사슬처럼 묶기 (union-find)
  const parent = loose.map((_, i) => i);
  const findRoot = i => (parent[i] === i ? i : (parent[i] = findRoot(parent[i])));
  for (let i = 0; i < loose.length; i++) {
    for (let j = i + 1; j < loose.length; j++) {
      const distance = Math.hypot(loose[i].center.x - loose[j].center.x, loose[i].center.z - loose[j].center.z);
      if (distance < COMPLEX_CLUSTER_DISTANCE) parent[findRoot(i)] = findRoot(j);
    }
  }
  loose.forEach((entry, i) => {
    const key = `loose:${findRoot(i)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(entry);
  });

  // 단지 안에서 번호 매기기: 북쪽(z 가 작은 쪽) 줄부터, 줄 안에서는 서쪽부터
  const result = [];
  for (const list of groups.values()) {
    list.sort((a, b) => {
      const rowA = Math.round(a.center.z / 40);
      const rowB = Math.round(b.center.z / 40);
      return rowA !== rowB ? rowA - rowB : a.center.x - b.center.x;
    });
    list.forEach((entry, i) => {
      entry.number = 101 + i;
    });
    result.push(list);
  }
  return result;
}

/**
 * 옆벽: 가장 긴 변과 거의 직각이고, 7m 이상인 변 (판상형 아파트의 좁은 양쪽 벽)
 */
function getGableEdges(points) {
  const edges = getEdges(points);
  const longest = edges.reduce((best, edge) => (edge.length > best.length ? edge : best), edges[0]);
  return edges.filter(edge => {
    if (edge.length < 7 || edge.length > longest.length * 0.8) return false;
    const alignment = Math.abs(edge.dirX * longest.dirX + edge.dirZ * longest.dirZ);
    return alignment < 0.35;
  });
}

// 동 번호 아틀라스: 쓰는 번호들을 한 장에 (어두운 회색 굵은 글씨, 바탕은 투명)
function createNumberAtlas(numbers) {
  const rows = Math.max(1, Math.ceil(numbers.length / NUMBER_CELL.columns));
  const canvas = createCanvas(NUMBER_CELL.width * NUMBER_CELL.columns, NUMBER_CELL.height * rows);
  const context = canvas.getContext('2d');
  context.fillStyle = '#3d4450';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = `800 ${Math.round(NUMBER_CELL.height * 0.86)}px ${FONT_FAMILY}`;
  numbers.forEach((number, i) => {
    const column = i % NUMBER_CELL.columns;
    const row = Math.floor(i / NUMBER_CELL.columns);
    context.fillText(String(number), (column + 0.5) * NUMBER_CELL.width, (row + 0.54) * NUMBER_CELL.height, NUMBER_CELL.width * 0.92);
  });
  return canvas;
}

/* ─────────────────────────────────────────────
 * 아파트 옥탑 (엘리베이터 기계실·계단실)
 * ───────────────────────────────────────────── */

// 판상형 아파트는 계단실마다 옥탑이 있다: 긴 변을 따라 길이에 맞춰 1 ~ 3개
function createPenthouses(apartments) {
  const group = new THREE.Group();
  const placements = [];
  for (const entry of apartments) {
    const edges = getEdges(entry.points);
    const longest = edges.reduce((best, edge) => (edge.length > best.length ? edge : best), edges[0]);
    const center = getCenter(entry.points);
    // 긴 축(u)과 짧은 축(v) 방향으로 건물이 차지하는 범위
    let minU = Infinity;
    let maxU = -Infinity;
    let minV = Infinity;
    let maxV = -Infinity;
    for (const point of entry.points) {
      const u = (point.x - center.x) * longest.dirX + (point.z - center.z) * longest.dirZ;
      const v = (point.x - center.x) * longest.normalX + (point.z - center.z) * longest.normalZ;
      minU = Math.min(minU, u);
      maxU = Math.max(maxU, u);
      minV = Math.min(minV, v);
      maxV = Math.max(maxV, v);
    }
    const length = maxU - minU;
    const depth = Math.min((maxV - minV) * 0.55, 7);
    if (length < 10 || depth < 3) continue;
    const count = length > 60 ? 3 : length > 30 ? 2 : 1;
    const middleV = (minV + maxV) / 2;
    for (let i = 0; i < count; i++) {
      const u = minU + (length * (i + 0.5)) / count;
      const x = center.x + longest.dirX * u + longest.normalX * middleV;
      const z = center.z + longest.dirZ * u + longest.normalZ * middleV;
      if (!isPointInPolygon(x, z, entry.points)) continue;
      placements.push({
        x,
        z,
        y: entry.height,
        yaw: Math.atan2(-longest.dirZ, longest.dirX),
        width: PENTHOUSE.length,
        depth,
        color: entry.wallColor.clone().offsetHSL(0, 0, -0.04),
        capColor: entry.roofColor || new THREE.Color('#8f9296'), // 옥탑 지붕도 옥상과 같은 색 (초록 옥상이면 초록)
      });
    }
  }
  if (placements.length === 0) return group;

  // 상자 + 위에 얹은 얇은 지붕판 (지붕판이 살짝 튀어나온다)
  const body = new THREE.BoxGeometry(1, 1, 1);
  body.translate(0, 0.5, 0);
  const material = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 });
  const mesh = new THREE.InstancedMesh(body, material, placements.length);
  const capMesh = new THREE.InstancedMesh(body, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 }), placements.length);
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  placements.forEach((item, index) => {
    quaternion.setFromAxisAngle(up, item.yaw);
    matrix.compose(new THREE.Vector3(item.x, item.y, item.z), quaternion, new THREE.Vector3(item.width, PENTHOUSE.height, item.depth));
    mesh.setMatrixAt(index, matrix);
    mesh.setColorAt(index, item.color);
    matrix.compose(
      new THREE.Vector3(item.x, item.y + PENTHOUSE.height, item.z),
      quaternion,
      new THREE.Vector3(item.width + 0.5, 0.35, item.depth + 0.5)
    );
    capMesh.setMatrixAt(index, matrix);
    capMesh.setColorAt(index, item.capColor);
  });
  for (const instanced of [mesh, capMesh]) {
    instanced.castShadow = true;
    instanced.receiveShadow = true;
    group.add(instanced);
  }
  return group;
}

/* ─────────────────────────────────────────────
 * 상가 간판
 * ───────────────────────────────────────────── */

/**
 * 상가 건물의 길 쪽 벽마다
 *  - 1층: 가게 칸마다 가로 간판 (출입구 위)
 *  - 2 ~ 4층: 창문 위에 가로 간판 (가게마다 있을 수도, 없을 수도)
 *  - 모서리: 세로로 긴 돌출 간판
 * 높은 업무 빌딩(9층 이상)은 1층 간판만 단다.
 */
function createShopSigns(shops, obstacles, random) {
  const group = new THREE.Group();
  const horizontalAtlas = createHorizontalSignAtlas();
  const verticalAtlas = createVerticalSignAtlas();
  const horizontal = createQuadBuffer();
  const vertical = createQuadBuffer();

  for (const entry of shops) {
    const floors = Math.max(1, entry.building.lv || Math.round(entry.height / FLOOR));
    const signFloors = floors >= 9 ? 1 : Math.min(floors, 4);
    const edges = getStreetFacingEdges(entry.points, obstacles);
    for (const edge of edges) {
      addFacadeSigns(horizontal, edge, signFloors, horizontalAtlas, random);
      if (signFloors >= 3) addCornerSigns(vertical, edge, floors, verticalAtlas, random);
    }
  }

  const materials = [];
  for (const [buffer, atlas] of [
    [horizontal, horizontalAtlas],
    [vertical, verticalAtlas],
  ]) {
    if (buffer.indices.length === 0) continue;
    const texture = toTexture(atlas.canvas);
    const material = new THREE.MeshStandardMaterial({
      map: texture,
      emissive: '#ffffff',
      emissiveMap: texture,
      emissiveIntensity: 0,
      roughness: 0.55,
    });
    const mesh = new THREE.Mesh(toGeometry(buffer), material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    materials.push(material);
  }

  // 밤이 되면 간판 불이 켜진다
  function setNight(nightFactor) {
    for (const material of materials) material.emissiveIntensity = nightFactor * 0.85;
  }
  return { group, setNight };
}

/**
 * 길을 보는 벽: 벽 가운데에서 바깥으로 8m 나간 점이 길(+여유 6m) 위면 길 쪽 벽으로 본다.
 * 하나도 없으면 가장 긴 벽 하나만 쓴다.
 */
function getStreetFacingEdges(points, obstacles) {
  const edges = getEdges(points).filter(edge => edge.length >= 4.5);
  const facing = edges.filter(edge =>
    obstacles.roads.findCovering(edge.midX + edge.normalX * 8, edge.midZ + edge.normalZ * 8, 6)
  );
  if (facing.length > 0) return facing;
  const longest = edges.reduce((best, edge) => (!best || edge.length > best.length ? edge : best), null);
  return longest ? [longest] : [];
}

// 벽 하나에 층마다 가로 간판을 단다
function addFacadeSigns(buffer, edge, signFloors, atlas, random) {
  const shopCount = Math.max(1, Math.round(edge.length / STOREFRONT_LENGTH));
  const shopLength = edge.length / shopCount;
  const axes = {
    right: { x: -edge.dirX, y: 0, z: -edge.dirZ }, // 바깥에서 봤을 때 오른쪽 = 변의 시작(a) 쪽
    up: { x: 0, y: 1, z: 0 },
    front: { x: edge.normalX, y: 0, z: edge.normalZ },
  };
  for (let floor = 0; floor < signFloors; floor++) {
    const isGround = floor === 0;
    const height = isGround ? 0.9 : 0.75;
    const centerY = isGround ? 3.05 : floor * FLOOR + 2.55;
    for (let shop = 0; shop < shopCount; shop++) {
      if (!isGround && random() < 0.3) continue; // 위층은 빈 가게(간판 없음)도 있다
      const width = shopLength - 0.7;
      if (width < height * 3.6) continue;
      const along = (shop + 0.5) * shopLength;
      const center = {
        x: edge.a.x + edge.dirX * along + edge.normalX * (SIGN_DEPTH / 2 + 0.02),
        y: centerY,
        z: edge.a.z + edge.dirZ * along + edge.normalZ * (SIGN_DEPTH / 2 + 0.02),
      };
      const cell = Math.floor(random() * atlas.cellCount);
      pushBox(buffer, center, axes, { width, height, depth: SIGN_DEPTH }, {
        front: atlas.horizontalUV(cell, width / height),
        side: atlas.frameUV,
      });
    }
  }
}

// 벽 양끝 모서리 근처에 세로로 긴 돌출 간판 (반쯤만)
function addCornerSigns(buffer, edge, floors, atlas, random) {
  const height = Math.min(floors * FLOOR - 4.5, 9);
  if (height < 3) return;
  for (const end of [0.9, edge.length - 0.9]) {
    if (random() < 0.5) continue;
    const outward = 0.5 + 0.45; // 벽에서 0.5m 띄워서 0.9m 폭으로 튀어나온다
    const center = {
      x: edge.a.x + edge.dirX * end + edge.normalX * outward,
      y: 3.9 + height / 2,
      z: edge.a.z + edge.dirZ * end + edge.normalZ * outward,
    };
    // 간판 넓은 면이 길을 따라 걷는 사람 쪽(벽과 나란한 방향)을 본다
    const axes = {
      right: { x: edge.normalX, y: 0, z: edge.normalZ },
      up: { x: 0, y: 1, z: 0 },
      front: { x: edge.dirX, y: 0, z: edge.dirZ },
    };
    const cell = Math.floor(random() * atlas.cellCount);
    const uv = atlas.cellUV(cell);
    pushBox(buffer, center, axes, { width: 0.9, height, depth: 0.25 }, { front: uv, back: uv, side: atlas.frameUV });
  }
}

/**
 * 가로 간판 아틀라스: 한 칸이 아주 긴 띠(1024 x 64)이고 글자는 가운데에 있다.
 * 간판 비율(가로 ÷ 세로)에 맞춰 가운데에서 필요한 폭만 잘라 쓰면 글자가 늘어나지 않는다.
 * 맨 아래 한 칸은 테두리·옆면용 진한 회색.
 */
function createHorizontalSignAtlas() {
  const cellCount = SIGN_WORDS.length;
  const canvas = createCanvas(SIGN_CELL.width, SIGN_CELL.height * (cellCount + 1));
  const context = canvas.getContext('2d');
  const random = createRandom(77);
  SIGN_WORDS.forEach((word, i) => {
    const [background, foreground] = pick(SIGN_COLORS, random);
    const top = i * SIGN_CELL.height;
    context.fillStyle = background;
    context.fillRect(0, top, SIGN_CELL.width, SIGN_CELL.height);
    context.fillStyle = foreground;
    context.font = `700 ${Math.round(SIGN_CELL.height * 0.62)}px ${FONT_FAMILY}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    // 글자가 들어갈 가운데 폭: 비율 3.6 짜리 간판에서도 다 보이게
    const textWidth = (SIGN_CELL.height * 3.6) * 0.86;
    context.fillText(word, SIGN_CELL.width / 2, top + SIGN_CELL.height * 0.55, textWidth);
  });
  context.fillStyle = SIGN_FRAME;
  context.fillRect(0, cellCount * SIGN_CELL.height, SIGN_CELL.width, SIGN_CELL.height);

  const totalHeight = canvas.height;
  const vTop = i => 1 - (i * SIGN_CELL.height) / totalHeight;
  const vBottom = i => 1 - ((i + 1) * SIGN_CELL.height) / totalHeight;
  return {
    canvas,
    cellCount,
    // aspect = 간판 가로 ÷ 세로 → 가운데에서 그 비율만큼만 잘라 쓴다
    horizontalUV(cell, aspect) {
      const share = Math.min(1, (aspect * SIGN_CELL.height) / SIGN_CELL.width);
      return [0.5 - share / 2, vBottom(cell) + 0.001, 0.5 + share / 2, vTop(cell) - 0.001];
    },
    frameUV: [0.1, vBottom(cellCount) + 0.002, 0.9, vTop(cellCount) - 0.002],
  };
}

// 세로 간판 아틀라스: 글자를 위에서 아래로 한 글자씩 쌓는다. 오른쪽 끝 한 칸은 테두리용
function createVerticalSignAtlas() {
  const cellCount = VERTICAL_SIGN_WORDS.length;
  const canvas = createCanvas(VERTICAL_CELL.width * (cellCount + 1), VERTICAL_CELL.height);
  const context = canvas.getContext('2d');
  const random = createRandom(55);
  VERTICAL_SIGN_WORDS.forEach((word, i) => {
    const [background, foreground] = pick(SIGN_COLORS, random);
    const left = i * VERTICAL_CELL.width;
    context.fillStyle = background;
    context.fillRect(left, 0, VERTICAL_CELL.width, VERTICAL_CELL.height);
    context.fillStyle = foreground;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    const letters = [...word];
    const step = VERTICAL_CELL.height / Math.max(letters.length, 3);
    context.font = `700 ${Math.round(Math.min(step * 0.8, VERTICAL_CELL.width * 0.78))}px ${FONT_FAMILY}`;
    const startY = (VERTICAL_CELL.height - step * letters.length) / 2;
    letters.forEach((letter, k) => {
      context.fillText(letter, left + VERTICAL_CELL.width / 2, startY + step * (k + 0.55), VERTICAL_CELL.width * 0.9);
    });
  });
  context.fillStyle = SIGN_FRAME;
  context.fillRect(cellCount * VERTICAL_CELL.width, 0, VERTICAL_CELL.width, VERTICAL_CELL.height);

  const totalWidth = canvas.width;
  return {
    canvas,
    cellCount,
    cellUV(cell) {
      return [(cell * VERTICAL_CELL.width) / totalWidth + 0.001, 0, ((cell + 1) * VERTICAL_CELL.width) / totalWidth - 0.001, 1];
    },
    frameUV: [(cellCount * VERTICAL_CELL.width + 8) / totalWidth, 0.1, (totalWidth - 8) / totalWidth, 0.9],
  };
}
