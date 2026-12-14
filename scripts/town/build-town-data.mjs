#!/usr/bin/env node
/**
 * ─────────────────────────────────────────────────────────────
 *  동네 디오라마 지도 데이터 만들기 (안양시청 일대)
 * ─────────────────────────────────────────────────────────────
 *
 * OpenStreetMap(Overpass API) 원본 데이터를 읽어서
 * 3D 장면(components/town)에서 바로 쓰는 가벼운 JSON 으로 바꾼다.
 *
 * 사용법 (front/myminiblog_next 폴더에서 실행)
 *   - 원본을 새로 받아서 변환:   node scripts/town/build-town-data.mjs --fetch
 *   - 받아 둔 원본으로 변환만:   node scripts/town/build-town-data.mjs --raw <원본 JSON 경로>
 *
 *   추가 옵션
 *   - --save-raw <경로>  --fetch 로 받은 OSM 원본을 파일로 저장 (다음에 --raw 로 다시 쓸 수 있다)
 *   - --gis <폴더>       국토교통부 GIS건물통합정보 SHP(압축 푼 폴더)로 건물 높이를 채운다
 *                        (자세한 내용은 scripts/town/gisBuildingHeights.mjs)
 *
 * 결과 파일: public/town/anyang-cityhall.json
 *
 * 좌표 규칙 (3D 장면도 같은 규칙을 쓴다)
 *   - 단위는 미터, 안양시청 중심이 (0, 0)
 *   - x 는 동쪽이 +,  z 는 남쪽이 +
 *     (Three.js 는 y 가 위쪽이라, 위에서 내려다보면 화면 위쪽이 북쪽이 된다)
 *   - 다각형(건물·공원 등)은 모두 같은 방향으로 맞춰 둔다.
 *     → 변의 진행 방향이 (dx, dz) 이면 바깥쪽 법선은 (dz, -dx) 이다.
 *
 * 지도 출처: © OpenStreetMap contributors (ODbL) → 화면에 출처를 꼭 표시한다.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyGisHeights } from './gisBuildingHeights.mjs';

const PROJECT_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..'
);

/* =============================================================
 * 1. 설정
 * ============================================================= */

const CONFIG = {
  name: '안양시청 일대',
  // 안양시청 건물(OSM way 82085825)의 중심 좌표
  center: { lat: 37.3942868, lon: 126.9568682 },
  // 중심에서 사방으로 몇 m 까지 담을지 (1300 → 2.6km × 2.6km)
  halfSize: 1300,
  // 원본을 받을 때는 가장자리를 조금 넓게 받는다 (잘라낼 여유)
  fetchMargin: 60,
  outputFile: path.join(PROJECT_ROOT, 'public/town/anyang-cityhall.json'),
  overpassUrls: [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
    'https://overpass.private.coffee/api/interpreter',
    'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  ],
  // 나무 위치를 매번 똑같이 만들기 위한 난수 시드
  randomSeed: 20261214,
  // 나무가 너무 많으면 느려지므로 최대 개수를 정한다
  maxTrees: 9000,
};

// 층 하나의 높이(m). 층수만 있고 높이가 없는 건물은 "층수 × 이 값" 으로 계산한다.
const FLOOR_HEIGHT = 3.2;

// 층수 정보가 없는 건물의 기본 층수 (건물 종류별 추정값)
const DEFAULT_LEVELS = {
  apartments: 15,
  residential: 5,
  house: 2,
  detached: 2,
  commercial: 6,
  retail: 3,
  office: 8,
  hotel: 10,
  public: 4,
  civic: 4,
  government: 5,
  townhall: 5,
  school: 4,
  kindergarten: 2,
  university: 5,
  hospital: 7,
  church: 3,
  warehouse: 2,
  industrial: 3,
  parking: 4,
  garage: 1,
  roof: 1,
  service: 1,
  yes: 3,
};

// 차가 다니는 도로 종류별 기본 폭(m)과 방향별 차로 수
//  - twoWay: 양방향 도로 전체 폭,  oneWay: 일방통행(또는 상·하행이 따로 그려진 도로) 폭
const ROAD_STYLE = {
  motorway: { twoWay: 28, oneWay: 14, lanesPerDir: 3 },
  trunk: { twoWay: 26, oneWay: 13, lanesPerDir: 3 },
  primary: { twoWay: 24, oneWay: 12, lanesPerDir: 3 },
  secondary: { twoWay: 20, oneWay: 10, lanesPerDir: 2 },
  tertiary: { twoWay: 12, oneWay: 7, lanesPerDir: 1 },
  unclassified: { twoWay: 8, oneWay: 5, lanesPerDir: 1 },
  residential: { twoWay: 7, oneWay: 4.5, lanesPerDir: 1 },
  living_street: { twoWay: 6, oneWay: 4, lanesPerDir: 1 },
  service: { twoWay: 5, oneWay: 3.5, lanesPerDir: 1 },
};

// 차량 시뮬레이션(교통 체증)에 쓰는 도로. service(단지 안 길, 주차장 통로)는 그리기만 한다.
const TRAFFIC_ROAD_TYPES = new Set([
  'motorway',
  'trunk',
  'primary',
  'secondary',
  'tertiary',
  'unclassified',
  'residential',
  'living_street',
]);

// 사람만 다니는 길
const FOOT_PATH_TYPES = new Set([
  'footway',
  'pedestrian',
  'path',
  'steps',
  'cycleway',
  'track',
]);

// 화면에 이름표를 띄울 건물 (이름이 이 글자로 시작하면 표시)
const LABEL_BUILDING_NAMES = [
  '안양시청',
  '안양시의회',
  '평촌도서관',
  '동안구청',
  '롯데백화점',
  '이마트',
  '뉴코아아울렛',
  '안양소방서',
];

/* =============================================================
 * 2. 실행 인자 읽기
 * ============================================================= */

function readArgs() {
  const args = process.argv.slice(2);
  const options = { fetch: false, raw: null, saveRaw: null, gis: null };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--fetch') options.fetch = true;
    if (args[i] === '--raw') options.raw = args[i + 1];
    if (args[i] === '--save-raw') options.saveRaw = args[i + 1];
    if (args[i] === '--gis') options.gis = args[i + 1];
  }
  if (!options.fetch && !options.raw) {
    console.log(
      '사용법: node scripts/town/build-town-data.mjs --fetch [--save-raw <경로>]  또는  --raw <원본 JSON 경로>\n' +
        '        건물 높이를 GIS건물통합정보로 채우려면 --gis <SHP 폴더> 를 덧붙인다'
    );
    process.exit(1);
  }
  return options;
}

/* =============================================================
 * 3. 좌표 변환 (위도·경도 → 시청 기준 미터 좌표)
 * ============================================================= */

const EARTH_RADIUS = 6378137;
const DEG = Math.PI / 180;
const METERS_PER_DEG_LAT = DEG * EARTH_RADIUS;
const METERS_PER_DEG_LON =
  DEG * EARTH_RADIUS * Math.cos(CONFIG.center.lat * DEG);

function project(lat, lon) {
  return {
    x: (lon - CONFIG.center.lon) * METERS_PER_DEG_LON,
    z: (CONFIG.center.lat - lat) * METERS_PER_DEG_LAT,
  };
}

/* =============================================================
 * 4. 원본 데이터 받기 (Overpass API)
 * ============================================================= */

function buildOverpassQuery() {
  const half = CONFIG.halfSize + CONFIG.fetchMargin;
  const south = CONFIG.center.lat - half / METERS_PER_DEG_LAT;
  const north = CONFIG.center.lat + half / METERS_PER_DEG_LAT;
  const west = CONFIG.center.lon - half / METERS_PER_DEG_LON;
  const east = CONFIG.center.lon + half / METERS_PER_DEG_LON;
  const bbox = [south, west, north, east].map(v => v.toFixed(6)).join(',');

  return `[out:json][timeout:300][maxsize:536870912];
(
  way["building"](${bbox});
  relation["building"]["type"="multipolygon"](${bbox});
  way["highway"](${bbox});
  way["railway"](${bbox});
  way["waterway"](${bbox});
  way["natural"](${bbox});
  relation["natural"="water"](${bbox});
  way["leisure"](${bbox});
  relation["leisure"](${bbox});
  way["landuse"](${bbox});
  relation["landuse"](${bbox});
  way["amenity"](${bbox});
  node["natural"="tree"](${bbox});
  node["highway"~"traffic_signals|crossing|bus_stop"](${bbox});
  node["railway"="station"](${bbox});
);
out body geom;`;
}

async function fetchFromOverpass() {
  const body = 'data=' + encodeURIComponent(buildOverpassQuery());
  for (const url of CONFIG.overpassUrls) {
    try {
      console.log(`원본 받는 중: ${url}`);
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'town-diorama-builder/1.0',
        },
        body,
        signal: AbortSignal.timeout(330_000),
      });
      const text = await response.text();
      if (response.ok && text.trim().startsWith('{')) {
        return JSON.parse(text);
      }
      // 응답 앞부분을 보여 줘서 왜 실패했는지(시간 초과, 과부하 등) 알 수 있게 한다
      const preview = text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160);
      console.warn(`  실패 (${response.status}: ${preview}) → 다음 서버로`);
    } catch (error) {
      console.warn(`  실패 (${error.message}) → 다음 서버로`);
    }
  }
  throw new Error('모든 Overpass 서버에서 원본을 받지 못했습니다.');
}

/* =============================================================
 * 5. 도형 도우미 함수
 * ============================================================= */

const round1 = value => Math.round(value * 10) / 10;

// 점 목록을 [x1, z1, x2, z2, ...] 처럼 납작한 배열로 바꾼다 (JSON 크기를 줄이기 위해)
const flatten = points => points.flatMap(p => [round1(p.x), round1(p.z)]);

const isInsideSquare = (p, half) => Math.abs(p.x) <= half && Math.abs(p.z) <= half;

function distance(a, b) {
  return Math.hypot(b.x - a.x, b.z - a.z);
}

function polylineLength(points) {
  let length = 0;
  for (let i = 1; i < points.length; i++) length += distance(points[i - 1], points[i]);
  return length;
}

// 다각형의 부호 있는 넓이 (양수/음수로 점의 진행 방향을 알 수 있다)
function signedArea(points) {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    sum += a.x * b.z - b.x * a.z;
  }
  return sum / 2;
}

// 다각형의 무게중심
function centroid(points) {
  let area = 0;
  let cx = 0;
  let cz = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const cross = a.x * b.z - b.x * a.z;
    area += cross;
    cx += (a.x + b.x) * cross;
    cz += (a.z + b.z) * cross;
  }
  if (Math.abs(area) < 1e-6) {
    // 넓이가 거의 0 이면 단순 평균
    const sum = points.reduce((acc, p) => ({ x: acc.x + p.x, z: acc.z + p.z }), { x: 0, z: 0 });
    return { x: sum.x / points.length, z: sum.z / points.length };
  }
  return { x: cx / (3 * area), z: cz / (3 * area) };
}

// 점이 다각형 안에 있는지 (반직선 교차 방식)
function pointInPolygon(x, z, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i];
    const b = points[j];
    const crosses = a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x;
    if (crosses) inside = !inside;
  }
  return inside;
}

// 점과 선분 사이의 거리
function distanceToSegment(px, pz, a, b) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const lengthSquared = dx * dx + dz * dz;
  let t = lengthSquared > 0 ? ((px - a.x) * dx + (pz - a.z) * dz) / lengthSquared : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (a.x + dx * t), pz - (a.z + dz * t));
}

// 다각형 정리: 닫는 점 제거, 너무 가까운 점 제거, 거의 일직선인 점 제거, 방향 통일
function cleanRing(points) {
  let ring = points.slice();
  if (ring.length > 1 && distance(ring[0], ring[ring.length - 1]) < 0.01) ring.pop();

  // 0.3m 보다 가까운 점은 하나로 합친다
  ring = ring.filter((p, i) => i === 0 || distance(p, ring[i - 1]) > 0.3);
  if (ring.length > 2 && distance(ring[0], ring[ring.length - 1]) < 0.3) ring.pop();

  // 앞뒤 점을 잇는 선에서 0.25m 도 안 벗어난 점은 빼도 모양이 그대로다
  let changed = true;
  while (changed && ring.length > 3) {
    changed = false;
    for (let i = 0; i < ring.length; i++) {
      const prev = ring[(i - 1 + ring.length) % ring.length];
      const next = ring[(i + 1) % ring.length];
      if (distanceToSegment(ring[i].x, ring[i].z, prev, next) < 0.25) {
        ring.splice(i, 1);
        changed = true;
        break;
      }
    }
  }
  if (ring.length < 3) return null;

  // 방향 통일 (signedArea 가 양수가 되도록)
  if (signedArea(ring) < 0) ring.reverse();
  return ring;
}

/**
 * 다각형을 네모 범위 안쪽만 남기고 잘라낸다 (Sutherland–Hodgman 방식)
 * 디오라마 가장자리에서 건물·공원이 칼로 자른 듯 깔끔하게 끊긴다.
 */
function clipPolygonToSquare(points, half) {
  const lerpAtX = (a, b, x) => ({ x, z: a.z + ((b.z - a.z) * (x - a.x)) / (b.x - a.x) });
  const lerpAtZ = (a, b, z) => ({ x: a.x + ((b.x - a.x) * (z - a.z)) / (b.z - a.z), z });
  const edges = [
    { inside: p => p.x >= -half, cross: (a, b) => lerpAtX(a, b, -half) },
    { inside: p => p.x <= half, cross: (a, b) => lerpAtX(a, b, half) },
    { inside: p => p.z >= -half, cross: (a, b) => lerpAtZ(a, b, -half) },
    { inside: p => p.z <= half, cross: (a, b) => lerpAtZ(a, b, half) },
  ];

  let output = points;
  for (const edge of edges) {
    const input = output;
    output = [];
    for (let i = 0; i < input.length; i++) {
      const current = input[i];
      const previous = input[(i + input.length - 1) % input.length];
      const currentIn = edge.inside(current);
      const previousIn = edge.inside(previous);
      if (currentIn) {
        if (!previousIn) output.push(edge.cross(previous, current));
        output.push(current);
      } else if (previousIn) {
        output.push(edge.cross(previous, current));
      }
    }
    if (output.length === 0) break;
  }
  return output;
}

/**
 * 선분 a→b 중 네모 범위 안에 들어오는 구간을 [t0, t1] 로 돌려준다 (Liang–Barsky 방식)
 * 범위를 완전히 벗어나면 null
 */
function clipSegment(a, b, half) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  let t0 = 0;
  let t1 = 1;
  const checks = [
    [-dx, a.x + half],
    [dx, half - a.x],
    [-dz, a.z + half],
    [dz, half - a.z],
  ];
  for (const [p, q] of checks) {
    if (p === 0) {
      if (q < 0) return null;
      continue;
    }
    const r = q / p;
    if (p < 0) {
      if (r > t1) return null;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return null;
      if (r < t1) t1 = r;
    }
  }
  return { t0, t1 };
}

/**
 * 선(도로 등)을 네모 범위로 자른다.
 * 범위를 나갔다 들어오면 여러 조각으로 나뉜다.
 * 경계에서 잘린 점에는 cut: true 와 고유 key 를 붙인다 (차가 들어오고 나가는 입구가 된다).
 */
function clipPolylineToSquare(points, half, wayId) {
  const runs = [];
  let run = null;
  const lerp = (a, b, t, suffix) => ({
    key: `cut:${wayId}:${suffix}`,
    x: a.x + (b.x - a.x) * t,
    z: a.z + (b.z - a.z) * t,
    cut: true,
  });

  if (isInsideSquare(points[0], half)) run = [points[0]];

  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const current = points[i];
    const prevIn = isInsideSquare(prev, half);
    const currentIn = isInsideSquare(current, half);

    if (prevIn && currentIn) {
      run.push(current);
      continue;
    }
    const clipped = clipSegment(prev, current, half);
    if (!clipped) continue;

    if (prevIn && !currentIn) {
      // 안 → 밖 : 경계에서 끝낸다
      run.push(lerp(prev, current, clipped.t1, `${i}b`));
      runs.push(run);
      run = null;
    } else if (!prevIn && currentIn) {
      // 밖 → 안 : 경계에서 시작한다
      run = [lerp(prev, current, clipped.t0, `${i}a`), current];
    } else if (clipped.t1 - clipped.t0 > 1e-6) {
      // 밖 → 밖 이지만 범위를 가로지른다
      runs.push([lerp(prev, current, clipped.t0, `${i}a`), lerp(prev, current, clipped.t1, `${i}b`)]);
    }
  }
  if (run && run.length >= 2) runs.push(run);
  return runs;
}

// 멀티폴리곤(relation)의 바깥 조각들을 이어 붙여 닫힌 고리로 만든다
function stitchRings(memberGeometries) {
  const same = (a, b) => Math.abs(a.lat - b.lat) < 1e-7 && Math.abs(a.lon - b.lon) < 1e-7;
  const pieces = memberGeometries.filter(g => g && g.length >= 2).map(g => g.slice());
  const rings = [];

  while (pieces.length) {
    let ring = pieces.shift();
    let extended = true;
    while (!same(ring[0], ring[ring.length - 1]) && extended) {
      extended = false;
      for (let i = 0; i < pieces.length; i++) {
        const piece = pieces[i];
        const end = ring[ring.length - 1];
        if (same(end, piece[0])) ring = ring.concat(piece.slice(1));
        else if (same(end, piece[piece.length - 1])) ring = ring.concat(piece.slice(0, -1).reverse());
        else continue;
        pieces.splice(i, 1);
        extended = true;
        break;
      }
    }
    if (ring.length >= 4 && same(ring[0], ring[ring.length - 1])) rings.push(ring);
  }
  return rings;
}

// 원본 요소에서 바깥 고리(위도·경도 목록)들을 꺼낸다
function getOuterRings(element) {
  if (element.type === 'way') {
    const geometry = element.geometry || [];
    const first = geometry[0];
    const last = geometry[geometry.length - 1];
    const closed = first && last && first.lat === last.lat && first.lon === last.lon;
    return closed && geometry.length >= 4 ? [geometry] : [];
  }
  if (element.type === 'relation') {
    const outers = (element.members || [])
      .filter(m => m.type === 'way' && (m.role === 'outer' || m.role === ''))
      .map(m => m.geometry);
    return stitchRings(outers);
  }
  return [];
}

// 같은 시드면 항상 같은 순서의 난수를 만든다 (mulberry32)
function createRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let r = Math.imul(state ^ (state >>> 15), 1 | state);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

// 공간을 격자로 나눠서 "이 근처에 뭐가 있지?" 를 빠르게 찾는다
class GridIndex {
  constructor(cellSize) {
    this.cellSize = cellSize;
    this.cells = new Map();
  }

  insertBox(minX, minZ, maxX, maxZ, item) {
    const size = this.cellSize;
    for (let ix = Math.floor(minX / size); ix <= Math.floor(maxX / size); ix++) {
      for (let iz = Math.floor(minZ / size); iz <= Math.floor(maxZ / size); iz++) {
        const key = `${ix},${iz}`;
        if (!this.cells.has(key)) this.cells.set(key, []);
        this.cells.get(key).push(item);
      }
    }
  }

  query(x, z) {
    return this.cells.get(`${Math.floor(x / this.cellSize)},${Math.floor(z / this.cellSize)}`) || [];
  }
}

function boundsOf(points) {
  let minX = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x);
    minZ = Math.min(minZ, p.z);
    maxX = Math.max(maxX, p.x);
    maxZ = Math.max(maxZ, p.z);
  }
  return { minX, minZ, maxX, maxZ };
}

/* =============================================================
 * 6. 건물
 * ============================================================= */

function parseMeters(value) {
  if (!value) return null;
  const number = parseFloat(String(value).replace(',', '.'));
  return Number.isFinite(number) && number > 0 ? number : null;
}

// 높이 출처(hs): 'osm' = OSM height 태그, 'osmLevels' = OSM 층수로 계산, 'guess' = 건물 종류로 추정
// (--gis 를 쓰면 나중에 'gis' / 'gisFloors' 로 바뀐다)
function estimateBuildingHeight(tags) {
  const height = parseMeters(tags.height);
  const levels = parseFloat(tags['building:levels']);
  if (height) {
    return { height, levels: levels || Math.max(1, Math.round(height / FLOOR_HEIGHT)), source: 'osm' };
  }
  if (levels > 0) {
    return { height: levels * FLOOR_HEIGHT + 1, levels, source: 'osmLevels' };
  }
  const guess = DEFAULT_LEVELS[tags.building] ?? 3;
  return { height: guess * FLOOR_HEIGHT + 1, levels: guess, source: 'guess' };
}

// 색을 고르기 쉽게 건물 종류를 몇 가지로 묶는다
function buildingKind(tags) {
  const type = tags.building;
  if (tags.name === '안양시청') return 'cityhall';
  if (['apartments', 'residential', 'house', 'detached', 'dormitory', 'terrace'].includes(type)) return 'home';
  if (['commercial', 'retail', 'office', 'hotel', 'supermarket'].includes(type)) return 'shop';
  if (['public', 'civic', 'government', 'townhall', 'fire_station', 'police'].includes(type)) return 'public';
  if (['school', 'kindergarten', 'university', 'college'].includes(type)) return 'school';
  if (type === 'hospital') return 'hospital';
  if (['church', 'temple', 'religious'].includes(type)) return 'church';
  return 'etc';
}

function processBuildings(elements) {
  const half = CONFIG.halfSize;
  const buildings = [];

  for (const element of elements) {
    const tags = element.tags || {};
    if (!tags.building || element.type === 'node') continue;
    if (tags.location === 'underground' || tags.building === 'construction') continue;

    for (const ring of getOuterRings(element)) {
      const local = ring.map(p => project(p.lat, p.lon));
      const clipped = clipPolygonToSquare(local, half);
      if (clipped.length < 3) continue;
      const cleaned = cleanRing(clipped);
      if (!cleaned) continue;
      const area = Math.abs(signedArea(cleaned));
      if (area < 8) continue; // 너무 작은 조각(컨테이너, 잘린 귀퉁이 등)은 뺀다

      const { height, levels, source } = estimateBuildingHeight(tags);
      const building = {
        k: buildingKind(tags),
        h: round1(height),
        lv: Math.round(levels),
        hs: source,
        p: flatten(cleaned),
      };
      if (tags.name) building.n = tags.name;
      buildings.push(building);
    }
  }
  return buildings;
}

/**
 * OSM 에 없어서 GIS건물통합정보 외곽선으로 새로 만든 건물을 넣는다
 * (사각형 밖은 자르고, 너무 작은 조각은 뺀다)
 */
function addMissingGisBuildings(buildings, missing) {
  const half = CONFIG.halfSize;
  let added = 0;
  for (const item of missing) {
    const clipped = clipPolygonToSquare(item.ring, half);
    if (clipped.length < 3) continue;
    const cleaned = cleanRing(clipped);
    if (!cleaned || Math.abs(signedArea(cleaned)) < 8) continue;
    const { ring, ...fields } = item; // ring 은 위에서 자르고 정리했으니 나머지 값만 쓴다
    buildings.push({ ...fields, p: flatten(cleaned), src: 'gis' });
    added++;
  }
  console.log(`  GIS 건물 ${added}채 추가 → 건물 모두 ${buildings.length}채`);
}

/* =============================================================
 * 7. 길 그래프 (차도 · 보행로)
 * ============================================================= */

function parseOneway(tags, baseType) {
  const value = tags.oneway;
  if (value === 'yes' || value === 'true' || value === '1') return 1;
  if (value === '-1' || value === 'reverse') return -1;
  if (tags.junction === 'roundabout' || baseType === 'motorway') return 1;
  return 0;
}

// 도로 종류(primary_link 등)를 기본 종류로 바꾼다
function baseRoadType(highway) {
  return highway ? highway.replace(/_link$/, '') : highway;
}

// 차도 폭과 방향별 차로 수 계산
function roadShape(tags, baseType, oneway) {
  const style = ROAD_STYLE[baseType];
  const lanes = parseInt(tags.lanes, 10);
  const taggedWidth = parseMeters(tags.width);
  const isLink = tags.highway.endsWith('_link');

  let lanesPerDir;
  let width;
  if (oneway) {
    lanesPerDir = lanes > 0 ? lanes : isLink ? 1 : style.lanesPerDir;
    width = lanes > 0 ? lanes * 3.2 + 0.6 : isLink ? 6 : style.oneWay;
  } else {
    lanesPerDir = lanes > 0 ? Math.max(1, Math.ceil(lanes / 2)) : style.lanesPerDir;
    width = lanes > 0 ? lanes * 3.2 + (lanes >= 4 ? 2 : 0) : style.twoWay;
  }
  if (taggedWidth) width = taggedWidth;
  return { lanesPerDir, width: round1(width) };
}

/**
 * 길(way) 목록을 교차로 기준으로 잘라 "노드 + 간선" 그래프로 만든다.
 *  - 여러 길이 같이 쓰는 점(OSM 노드) = 교차로
 *  - 네모 경계에서 잘린 점 = 입구/출구 (cut)
 *  getEdgeProps(way) 가 null 을 돌려주면 그 길은 뺀다.
 */
function buildGraph(ways, getEdgeProps) {
  const half = CONFIG.halfSize;

  // 1) 각 노드가 몇 개의 길에 쓰이는지 센다
  const useCount = new Map();
  for (const way of ways) {
    for (const id of new Set(way.nodes)) useCount.set(id, (useCount.get(id) || 0) + 1);
  }

  const nodes = [];
  const nodeIndexByKey = new Map();
  const edges = [];

  const getNodeIndex = point => {
    if (!nodeIndexByKey.has(point.key)) {
      nodeIndexByKey.set(point.key, nodes.length);
      nodes.push({ key: point.key, x: point.x, z: point.z, cut: Boolean(point.cut), signal: false });
    }
    return nodeIndexByKey.get(point.key);
  };

  for (const way of ways) {
    const props = getEdgeProps(way);
    if (!props || !way.geometry || way.geometry.length < 2) continue;

    let points = way.nodes.map((id, i) => ({
      key: String(id),
      ...project(way.geometry[i].lat, way.geometry[i].lon),
    }));
    // 반대 방향 일방통행은 점 순서를 뒤집어서 "정방향 일방통행"으로 통일한다
    if (props.oneway === -1) {
      points = points.reverse();
      props.oneway = 1;
    }

    for (const run of clipPolylineToSquare(points, half, way.id)) {
      // 2) 교차로마다 잘라서 간선을 만든다
      let start = 0;
      for (let i = 1; i < run.length; i++) {
        const point = run[i];
        const isLast = i === run.length - 1;
        const isJunction = point.cut || (useCount.get(Number(point.key)) || 0) >= 2;
        if (!isLast && !isJunction) continue;

        const segment = run.slice(start, i + 1);
        if (polylineLength(segment) > 0.5) {
          edges.push({
            a: getNodeIndex(segment[0]),
            b: getNodeIndex(segment[segment.length - 1]),
            points: segment,
            ...props,
          });
        }
        start = i;
      }
    }
  }
  return { nodes, edges, nodeIndexByKey };
}

function processRoads(elements) {
  const roadWays = elements.filter(e => {
    const tags = e.tags || {};
    if (e.type !== 'way' || !tags.highway) return false;
    if (tags.area === 'yes') return false;
    if (tags.tunnel === 'yes' || parseInt(tags.layer, 10) < 0) return false; // 지하 도로는 안 보이므로 뺀다
    return Boolean(ROAD_STYLE[baseRoadType(tags.highway)]);
  });

  const graph = buildGraph(roadWays, way => {
    const tags = way.tags;
    const baseType = baseRoadType(tags.highway);
    const oneway = parseOneway(tags, baseType);
    const { lanesPerDir, width } = roadShape(tags, baseType, oneway !== 0);
    return {
      kind: baseType,
      width,
      lanesPerDir,
      oneway,
      traffic: TRAFFIC_ROAD_TYPES.has(baseType) && tags.access !== 'private' && tags.access !== 'no',
      // 서비스 도로 종류 (parking_aisle = 주차장 통로, driveway = 진입로, alley = 골목). 화면에서 주차 칸을 그릴 때 쓴다
      service: baseType === 'service' ? tags.service || '' : '',
      name: tags.name || '',
    };
  });

  return { graph, roadWays };
}

function processWalkways(elements) {
  const walkWays = elements.filter(e => {
    const tags = e.tags || {};
    if (e.type !== 'way' || !tags.highway) return false;
    if (tags.area === 'yes') return false;
    if (tags.tunnel === 'yes' || parseInt(tags.layer, 10) < 0) return false;
    const baseType = baseRoadType(tags.highway);
    return FOOT_PATH_TYPES.has(baseType) || (ROAD_STYLE[baseType] && baseType !== 'motorway' && baseType !== 'trunk');
  });

  return buildGraph(walkWays, way => {
    const tags = way.tags;
    const baseType = baseRoadType(tags.highway);
    if (FOOT_PATH_TYPES.has(baseType)) {
      // 보행로는 길 한가운데로 걷는다
      return { kind: baseType, offset: 0, width: baseType === 'pedestrian' ? 5 : 2.2, oneway: 0 };
    }
    // 차도는 양옆 인도로 걷는다 (도로 반폭 + 인도 절반)
    const oneway = parseOneway(tags, baseType);
    const { width } = roadShape(tags, baseType, oneway !== 0);
    const sidewalkOffset = baseType === 'service' ? width / 2 - 0.6 : width / 2 + 1.6;
    return { kind: 'sidewalk', offset: round1(sidewalkOffset), width: 2.2, oneway: 0 };
  });
}

// 신호등 노드를 가장 가까운 교차로에 붙인다
function attachSignals(roadGraph, elements) {
  const signals = elements.filter(e => e.type === 'node' && e.tags?.highway === 'traffic_signals');
  let attached = 0;
  for (const signal of signals) {
    const p = project(signal.lat, signal.lon);
    let best = null;
    let bestDistance = 25; // 25m 안에 있는 교차로만
    roadGraph.nodes.forEach((node, index) => {
      if (node.cut) return;
      const d = Math.hypot(node.x - p.x, node.z - p.z);
      if (d < bestDistance) {
        bestDistance = d;
        best = index;
      }
    });
    if (best !== null) {
      roadGraph.nodes[best].signal = true;
      attached++;
    }
  }
  return attached;
}

// 횡단보도: 차도 위에 있는 crossing 노드에 도로 방향을 붙여 둔다 (줄무늬 방향)
function processCrossings(elements, roadWays) {
  const half = CONFIG.halfSize;
  const wayByNode = new Map();
  for (const way of roadWays) {
    way.nodes.forEach((id, index) => {
      if (!wayByNode.has(id)) wayByNode.set(id, { way, index });
    });
  }

  const crossings = [];
  for (const node of elements) {
    if (node.type !== 'node' || node.tags?.highway !== 'crossing') continue;
    const found = wayByNode.get(node.id);
    if (!found) continue;
    const { way, index } = found;
    const tags = way.tags;
    const baseType = baseRoadType(tags.highway);
    if (baseType === 'service') continue;

    const p = project(node.lat, node.lon);
    if (!isInsideSquare(p, half - 5)) continue;
    const prev = way.geometry[Math.max(0, index - 1)];
    const next = way.geometry[Math.min(way.geometry.length - 1, index + 1)];
    const a = project(prev.lat, prev.lon);
    const b = project(next.lat, next.lon);
    const oneway = parseOneway(tags, baseType);
    const { width } = roadShape(tags, baseType, oneway !== 0);

    crossings.push({
      x: round1(p.x),
      z: round1(p.z),
      a: Math.round(Math.atan2(b.z - a.z, b.x - a.x) * 1000) / 1000, // 도로가 뻗은 방향(라디안)
      w: width,
    });
  }
  return crossings;
}

/* =============================================================
 * 8. 면 (공원, 물, 운동장, 주차장 …)
 * ============================================================= */

function classifyArea(tags) {
  if (tags.natural === 'water' || tags.waterway === 'riverbank' || tags.amenity === 'fountain') return 'water';
  if (tags.leisure === 'pitch') return 'pitch';
  if (tags.leisure === 'track') return 'track';
  if (tags.leisure === 'playground') return 'playground';
  if (['park', 'garden', 'common', 'recreation_ground', 'dog_park'].includes(tags.leisure)) return 'park';
  if (['grass', 'village_green', 'meadow', 'flowerbed', 'recreation_ground'].includes(tags.landuse)) return 'grass';
  if (tags.landuse === 'forest' || ['wood', 'scrub', 'shrubbery', 'heath', 'grassland'].includes(tags.natural)) return 'wood';
  if (tags.amenity === 'parking' && !/underground|multi-storey/.test(tags.parking || '')) return 'parking';
  if (['school', 'kindergarten', 'university', 'college'].includes(tags.amenity) || tags.landuse === 'education') return 'school';
  if (tags.highway === 'pedestrian' || tags.place === 'square') return 'plaza';
  if (tags.landuse === 'residential') return 'residential';
  if (['commercial', 'retail'].includes(tags.landuse)) return 'commercial';
  return null;
}

function processAreas(elements) {
  const half = CONFIG.halfSize;
  const areas = [];
  for (const element of elements) {
    const tags = element.tags || {};
    if (tags.building) continue;
    const kind = classifyArea(tags);
    if (!kind) continue;
    // 보행자 광장은 area=yes 인 닫힌 길만 면으로 본다
    if (kind === 'plaza' && tags.highway && tags.area !== 'yes') continue;

    for (const ring of getOuterRings(element)) {
      const clipped = clipPolygonToSquare(ring.map(p => project(p.lat, p.lon)), half);
      if (clipped.length < 3) continue;
      const cleaned = cleanRing(clipped);
      if (!cleaned || Math.abs(signedArea(cleaned)) < 20) continue;
      const area = { k: kind, p: flatten(cleaned) };
      if (tags.name) area.n = tags.name;
      areas.push(area);
    }
  }
  return areas;
}

// 개천(선으로 그려진 물길)
function processStreams(elements) {
  const half = CONFIG.halfSize;
  const streams = [];
  for (const element of elements) {
    const tags = element.tags || {};
    if (element.type !== 'way' || !['stream', 'river', 'canal', 'ditch'].includes(tags.waterway)) continue;
    if (tags.tunnel === 'culvert' || tags.tunnel === 'yes') continue;
    const points = element.geometry.map((p, i) => ({ key: `${element.id}:${i}`, ...project(p.lat, p.lon) }));
    const width = parseMeters(tags.width) || (tags.waterway === 'river' ? 30 : tags.waterway === 'stream' ? 8 : 3);
    for (const run of clipPolylineToSquare(points, half, element.id)) {
      streams.push({ w: width, p: flatten(run) });
    }
  }
  return streams;
}

/* =============================================================
 * 9. 나무 심기
 * ============================================================= */

// 나무 종류 번호 (3D 장면과 같은 번호를 쓴다)
const TREE_TYPE = { ROUND: 0, CONE: 1, CHERRY: 2, GINKGO: 3 };

function plantTrees({ elements, buildings, areas, roadGraph, walkGraph }) {
  const half = CONFIG.halfSize;
  const random = createRandom(CONFIG.randomSeed);

  // ── 나무를 심으면 안 되는 곳을 격자에 등록 ──
  const blockers = new GridIndex(20);

  const toPoints = flat => {
    const points = [];
    for (let i = 0; i < flat.length; i += 2) points.push({ x: flat[i], z: flat[i + 1] });
    return points;
  };

  // 건물
  for (const building of buildings) {
    const points = toPoints(building.p);
    const b = boundsOf(points);
    blockers.insertBox(b.minX - 2, b.minZ - 2, b.maxX + 2, b.maxZ + 2, { type: 'polygon', points, buffer: 1.8 });
  }
  // 물, 운동장, 주차장, 광장, 트랙, 놀이터
  for (const area of areas) {
    if (!['water', 'pitch', 'parking', 'plaza', 'track', 'playground'].includes(area.k)) continue;
    const points = toPoints(area.p);
    const b = boundsOf(points);
    blockers.insertBox(b.minX, b.minZ, b.maxX, b.maxZ, { type: 'polygon', points, buffer: 0.5 });
  }
  // 도로와 보행로 (선분 + 반폭)
  const addSegments = (graph, getHalfWidth) => {
    for (const edge of graph.edges) {
      const halfWidth = getHalfWidth(edge);
      for (let i = 1; i < edge.points.length; i++) {
        const a = edge.points[i - 1];
        const b = edge.points[i];
        blockers.insertBox(
          Math.min(a.x, b.x) - halfWidth,
          Math.min(a.z, b.z) - halfWidth,
          Math.max(a.x, b.x) + halfWidth,
          Math.max(a.z, b.z) + halfWidth,
          { type: 'segment', a, b, halfWidth }
        );
      }
    }
  };
  addSegments(roadGraph, edge => edge.width / 2 + 1.2);
  addSegments(walkGraph, edge => (edge.offset === 0 ? edge.width / 2 + 0.6 : 0));

  const isBlocked = (x, z) => {
    if (!isInsideSquare({ x, z }, half - 3)) return true;
    for (const item of blockers.query(x, z)) {
      if (item.type === 'segment') {
        if (item.halfWidth > 0 && distanceToSegment(x, z, item.a, item.b) < item.halfWidth) return true;
      } else if (pointInPolygon(x, z, item.points)) {
        return true;
      } else if (item.buffer) {
        for (let i = 0; i < item.points.length; i++) {
          const a = item.points[i];
          const b = item.points[(i + 1) % item.points.length];
          if (distanceToSegment(x, z, a, b) < item.buffer) return true;
        }
      }
    }
    return false;
  };

  // ── 나무끼리 너무 붙지 않게 (최소 간격) ──
  const planted = [];
  const spacing = new GridIndex(4);
  const isTooClose = (x, z, minGap) => {
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        for (const tree of spacing.query(x + dx * 4, z + dz * 4)) {
          if (Math.hypot(tree.x - x, tree.z - z) < minGap) return true;
        }
      }
    }
    return false;
  };
  const tryPlant = (x, z, type, minGap = 3.6) => {
    if (isBlocked(x, z) || isTooClose(x, z, minGap)) return false;
    const tree = { x, z, type, scale: 0.8 + random() * 0.45 };
    planted.push(tree);
    spacing.insertBox(x, z, x, z, tree);
    return true;
  };

  const pickParkTreeType = () => {
    const r = random();
    if (r < 0.2) return TREE_TYPE.CONE;
    if (r < 0.45) return TREE_TYPE.CHERRY;
    return TREE_TYPE.ROUND;
  };

  // 1) OSM 에 실제로 찍혀 있는 나무
  for (const node of elements) {
    if (node.type === 'node' && node.tags?.natural === 'tree') {
      const p = project(node.lat, node.lon);
      tryPlant(p.x, p.z, TREE_TYPE.ROUND, 2.5);
    }
  }

  // 2) 가로수 줄 (tree_row)
  for (const element of elements) {
    if (element.type !== 'way' || element.tags?.natural !== 'tree_row') continue;
    const points = element.geometry.map(p => project(p.lat, p.lon));
    walkAlong(points, 7, p => tryPlant(p.x, p.z, TREE_TYPE.GINKGO, 3));
  }

  // 3) 큰길 양옆 가로수 (은행나무 → 가을에 노랗게!)
  for (const edge of roadGraph.edges) {
    if (!['primary', 'secondary', 'tertiary'].includes(edge.kind)) continue;
    const offset = edge.width / 2 + 2.6;
    walkAlongWithNormal(edge.points, 10, (p, normal) => {
      tryPlant(p.x + normal.x * offset, p.z + normal.z * offset, TREE_TYPE.GINKGO, 6);
      tryPlant(p.x - normal.x * offset, p.z - normal.z * offset, TREE_TYPE.GINKGO, 6);
    });
  }

  // 4) 공원·잔디·숲, 아파트 단지 안에 흩뿌리기
  const scatterDensity = { park: 85, wood: 45, grass: 160, residential: 240, school: 600 };
  for (const area of areas) {
    const squareMetersPerTree = scatterDensity[area.k];
    if (!squareMetersPerTree) continue;
    const points = toPoints(area.p);
    const b = boundsOf(points);
    const count = Math.min(900, Math.round(Math.abs(signedArea(points)) / squareMetersPerTree));
    let attempts = count * 6;
    let plantedHere = 0;
    while (plantedHere < count && attempts-- > 0) {
      const x = b.minX + random() * (b.maxX - b.minX);
      const z = b.minZ + random() * (b.maxZ - b.minZ);
      if (!pointInPolygon(x, z, points)) continue;
      const type = area.k === 'wood' && random() < 0.5 ? TREE_TYPE.CONE : pickParkTreeType();
      if (tryPlant(x, z, type)) plantedHere++;
    }
  }

  // 너무 많으면 골고루 덜어낸다
  let trees = planted;
  if (trees.length > CONFIG.maxTrees) {
    const keepRatio = CONFIG.maxTrees / trees.length;
    trees = trees.filter(() => random() < keepRatio);
  }
  return trees.flatMap(t => [round1(t.x), round1(t.z), t.type, Math.round(t.scale * 100) / 100]);
}

// 선을 따라 일정 간격마다 callback(점) 호출
function walkAlong(points, step, callback) {
  walkAlongWithNormal(points, step, p => callback(p));
}

// 선을 따라 일정 간격마다 callback(점, 옆방향 단위벡터) 호출
function walkAlongWithNormal(points, step, callback) {
  let carry = step / 2;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const length = distance(a, b);
    if (length < 1e-6) continue;
    const dir = { x: (b.x - a.x) / length, z: (b.z - a.z) / length };
    const normal = { x: dir.z, z: -dir.x };
    let t = carry;
    while (t <= length) {
      callback({ x: a.x + dir.x * t, z: a.z + dir.z * t }, normal);
      t += step;
    }
    carry = t - length;
  }
}

/* =============================================================
 * 10. 이름표, 버스정류장
 * ============================================================= */

function processLabels(elements, buildings, areas) {
  const half = CONFIG.halfSize;
  const labels = [];
  const toPoints = flat => {
    const points = [];
    for (let i = 0; i < flat.length; i += 2) points.push({ x: flat[i], z: flat[i + 1] });
    return points;
  };

  // 건물 이름표 (같은 이름으로 시작하는 건물은 한 번만. 예: 롯데백화점 / 롯데백화점 식품관)
  const usedNames = new Set();
  for (const building of buildings) {
    if (!building.n) continue;
    const matchedName = LABEL_BUILDING_NAMES.find(name => building.n.startsWith(name));
    if (!matchedName || usedNames.has(matchedName)) continue;
    usedNames.add(matchedName);
    const c = centroid(toPoints(building.p));
    labels.push({
      n: building.n,
      x: round1(c.x),
      z: round1(c.z),
      y: building.h,
      hs: building.hs, // 높이 출처 (화면에서 건물과 같은 높이 규칙을 쓰려고 함께 저장)
      k: building.k === 'cityhall' ? 'cityhall' : 'building',
    });
  }

  // 공원 이름표 (어느 정도 큰 공원만)
  for (const area of areas) {
    if (!area.n || area.k !== 'park' || usedNames.has(area.n)) continue;
    const points = toPoints(area.p);
    if (Math.abs(signedArea(points)) < 4000) continue;
    usedNames.add(area.n);
    const c = centroid(points);
    labels.push({ n: area.n, x: round1(c.x), z: round1(c.z), y: 0, k: 'park' });
  }

  // 지하철역
  for (const node of elements) {
    if (node.type !== 'node' || node.tags?.railway !== 'station') continue;
    const p = project(node.lat, node.lon);
    const baseName = node.tags.name || '';
    if (!baseName || !isInsideSquare(p, half)) continue;
    const name = baseName.endsWith('역') ? baseName : `${baseName}역`;
    labels.push({ n: name, x: round1(p.x), z: round1(p.z), y: 0, k: 'station' });
  }
  return labels;
}

function processBusStops(elements) {
  const half = CONFIG.halfSize;
  return elements
    .filter(e => e.type === 'node' && e.tags?.highway === 'bus_stop')
    .map(e => project(e.lat, e.lon))
    .filter(p => isInsideSquare(p, half - 5))
    .flatMap(p => [round1(p.x), round1(p.z)]);
}

/* =============================================================
 * 11. 실행
 * ============================================================= */

async function main() {
  const options = readArgs();
  const raw = options.fetch
    ? await fetchFromOverpass()
    : JSON.parse(fs.readFileSync(path.resolve(options.raw), 'utf8'));
  if (options.saveRaw) {
    fs.writeFileSync(path.resolve(options.saveRaw), JSON.stringify(raw));
    console.log(`OSM 원본 저장: ${path.resolve(options.saveRaw)}`);
  }
  const elements = raw.elements || [];
  console.log(`원본 요소 ${elements.length}개`);

  const buildings = processBuildings(elements);

  // 건물 높이를 국토교통부 GIS건물통합정보로 채운다 (라벨 높이보다 먼저 해야 한다)
  const gisHeights = options.gis
    ? applyGisHeights(buildings, {
        gisPath: options.gis,
        project,
        halfSize: CONFIG.halfSize,
        floorHeight: FLOOR_HEIGHT,
      })
    : null;
  if (gisHeights) addMissingGisBuildings(buildings, gisHeights.missing);
  const { graph: roadGraph, roadWays } = processRoads(elements);
  const walkGraph = processWalkways(elements);
  const signalCount = attachSignals(roadGraph, elements);
  const crossings = processCrossings(elements, roadWays);
  const areas = processAreas(elements);
  const streams = processStreams(elements);
  const trees = plantTrees({ elements, buildings, areas, roadGraph, walkGraph });
  const labels = processLabels(elements, buildings, areas);
  const busStops = processBusStops(elements);

  const cityHall = labels.find(label => label.k === 'cityhall') || { x: 0, z: 0, y: 20 };

  const output = {
    meta: {
      name: CONFIG.name,
      center: CONFIG.center,
      size: CONFIG.halfSize * 2,
      source: '© OpenStreetMap contributors (ODbL)',
      osmTimestamp: raw.osm3s?.timestamp_osm_base || '',
      generatedAt: new Date().toISOString(),
      // 건물 높이 출처 (--gis 를 썼을 때만): 화면 아래 출처 표시에 쓴다
      buildingHeights: gisHeights
        ? {
            source: '국토교통부 GIS건물통합정보',
            license: 'CC BY',
            url: 'https://www.vworld.kr/dtmk/dtmk_ntads_s002.do?svcCde=NA&dsId=18',
            matched: gisHeights.matched,
            total: buildings.length,
          }
        : null,
    },
    cityHall: { x: cityHall.x, z: cityHall.z, h: cityHall.y },
    buildings,
    roads: {
      // 노드: [x, z, 경계 입구 여부(0/1), 신호등 여부(0/1)]
      nodes: roadGraph.nodes.map(n => [round1(n.x), round1(n.z), n.cut ? 1 : 0, n.signal ? 1 : 0]),
      edges: roadGraph.edges.map(e => ({
        a: e.a,
        b: e.b,
        k: e.kind,
        w: e.width,
        ln: e.lanesPerDir,
        ow: e.oneway,
        t: e.traffic ? 1 : 0,
        ...(e.service ? { sv: e.service } : {}), // 서비스 도로 종류 (있을 때만)
        p: flatten(e.points),
      })),
    },
    walk: {
      nodes: walkGraph.nodes.map(n => [round1(n.x), round1(n.z), n.cut ? 1 : 0]),
      edges: walkGraph.edges.map(e => ({
        a: e.a,
        b: e.b,
        k: e.kind,
        off: e.offset,
        w: e.width,
        p: flatten(e.points),
      })),
    },
    crossings,
    areas,
    streams,
    trees,
    labels,
    busStops,
  };

  fs.mkdirSync(path.dirname(CONFIG.outputFile), { recursive: true });
  fs.writeFileSync(CONFIG.outputFile, JSON.stringify(output));

  const sizeKb = Math.round(fs.statSync(CONFIG.outputFile).size / 1024);
  console.log('──────── 결과 ────────');
  console.log(`건물 ${buildings.length}채`);
  console.log(`차도 간선 ${roadGraph.edges.length}개 (차가 다니는 길 ${roadGraph.edges.filter(e => e.traffic).length}개), 신호등 ${signalCount}곳`);
  console.log(`보행로 간선 ${walkGraph.edges.length}개, 횡단보도 ${crossings.length}곳`);
  console.log(`면 ${areas.length}개, 개천 ${streams.length}개, 나무 ${trees.length / 4}그루`);
  console.log(`이름표: ${labels.map(l => l.n).join(', ')}`);
  console.log(`버스정류장 ${busStops.length / 2}곳`);
  console.log(`저장: ${path.relative(PROJECT_ROOT, CONFIG.outputFile)} (${sizeKb} KB)`);
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
