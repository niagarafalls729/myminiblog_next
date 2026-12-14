/**
 * ─────────────────────────────────────────────────────────────
 *  국토교통부 GIS건물통합정보(브이월드)로 건물 높이 채우기
 * ─────────────────────────────────────────────────────────────
 *
 * OSM 건물 외곽선은 그대로 두고, 같은 자리에 있는 GIS건물통합정보 건물의
 * 높이(A16)와 지상층수(A26)를 가져와 붙인다.
 * (OSM 은 시청 반경 1.5km 건물의 60% 넘게 높이·층수 정보가 없다)
 *
 *  - 데이터: 브이월드 국가중점데이터 'GIS건물통합정보' (레이어 AL_D010, SHP)
 *            https://www.vworld.kr/dtmk/dtmk_ntads_s002.do?svcCde=NA&dsId=18 (로그인 후 내려받기)
 *  - 라이선스: CC BY → 화면 아래 출처에 "국토교통부 GIS건물통합정보"를 적는다
 *  - 좌표계: 2023-08-08 이후 배포분은 EPSG:5186 (GRS80 중부원점). .prj 파일로 확인한다.
 *
 * 결과 파일에는 높이·층수와, 건물 모양을 구별하는 데 쓰는 값만 넣는다.
 *  - yr: 사용승인 연도 (연식에 따라 외관 스타일을 바꾼다)
 *  - st: 구조 (s 철골·철골철근콘크리트 / c 철근콘크리트 / m 벽돌·조적 등)
 *  - cx: 같은 단지(같은 건물명)끼리 묶는 번호 (건물명 자체는 넣지 않고 숫자로 바꾼 값만)
 *  - dn: 아파트 동 번호 (예: "101동" → 101)
 * 또 OSM 에 없는 건물은 GIS 외곽선으로 새로 만들어 넣는다 (OSM 은 건물이 많이 빠져 있다).
 * 지번·고유번호(PNU)·위반건축물 여부 같은 필지 정보는 읽지도 않는다.
 *
 * 외부 패키지 없이 동작하도록 SHP/DBF 읽기와 좌표 변환을 직접 구현했다.
 */

import fs from 'node:fs';
import path from 'node:path';

const DEG = Math.PI / 180;

// 읽어 올 DBF 필드 (브이월드 컬럼 정의서 AL_D010 기준)
const FIELD = {
  height: 'A16', // 높이(m)
  floors: 'A26', // 지상층_수
  usage: 'A9', // 건축물용도명 (OSM 에 없는 건물의 종류를 정할 때 쓴다)
  name: 'A24', // 건물명 (단지 묶음 번호를 만드는 데만 쓴다. 결과 파일에는 넣지 않는다)
  structure: 'A11', // 건축물구조명
  approvalDate: 'A13', // 사용승인일자 (예: 1993-07-26)
  dongName: 'A25', // 건물동명 (예: 101동)
};

// OSM 에 없는 GIS 건물을 새로 넣을 때: 이보다 작거나 낮은 건물(창고·부속건물)은 뺀다
const ADD_MISSING = { minArea: 30, minHeight: 3, maxOsmShare: 0.25 };

// OSM 건물 바닥의 이만큼 이상을 덮어야 "같은 건물"로 본다
const MIN_OVERLAP_SHARE = 0.3;

// 이 범위를 벗어난 값은 잘못 들어간 값으로 보고 쓰지 않는다
const HEIGHT_RANGE = { min: 2, max: 300 }; // m
const FLOORS_RANGE = { min: 1, max: 80 }; // 층
const METERS_PER_FLOOR_RANGE = { min: 2, max: 10 }; // 높이 ÷ 층수가 이 범위 밖이면 층수를 믿는다

// .prj 파일이 없을 때 쓰는 기본 좌표계: EPSG:5186 (Korea 2000 / Central Belt 2010)
const EPSG_5186 = {
  name: 'EPSG:5186 (기본값)',
  semiMajorAxis: 6378137,
  inverseFlattening: 298.257222101,
  centralMeridian: 127,
  latitudeOfOrigin: 38,
  scaleFactor: 1,
  falseEasting: 200000,
  falseNorthing: 600000,
};

/* =============================================================
 * 1. 파일 찾기
 * ============================================================= */

/** 폴더(하위 폴더 포함)에서 .shp 파일과 짝이 되는 .dbf/.prj/.cpg 를 찾는다 */
function findShapefileSets(folder) {
  const sets = [];
  const walk = directory => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
        continue;
      }
      if (!entry.name.toLowerCase().endsWith('.shp')) continue;

      const base = fullPath.slice(0, -4);
      const sibling = extension => {
        const candidates = [base + extension, base + extension.toUpperCase()];
        return candidates.find(candidate => fs.existsSync(candidate)) || null;
      };
      const dbf = sibling('.dbf');
      if (!dbf) {
        console.warn(`  ! ${entry.name} 의 .dbf 파일이 없어 건너뜁니다`);
        continue;
      }
      sets.push({ shp: fullPath, dbf, prj: sibling('.prj'), cpg: sibling('.cpg') });
    }
  };
  walk(folder);
  return sets;
}

/* =============================================================
 * 2. 좌표계 (.prj) → 위도·경도 변환 함수
 * ============================================================= */

/** .prj (WKT) 글에서 횡메르카토르 매개변수를 읽는다 */
function parseProjection(prjText) {
  const readParameter = name => {
    const match = prjText.match(new RegExp(`PARAMETER\\["${name}",\\s*([-+0-9.eE]+)\\]`, 'i'));
    return match ? parseFloat(match[1]) : null;
  };
  const spheroid = prjText.match(/SPHEROID\["([^"]+)",\s*([0-9.]+),\s*([0-9.]+)/i);

  if (!spheroid) throw new Error('.prj 에서 타원체(SPHEROID) 정보를 찾지 못했습니다.');
  if (/bessel/i.test(spheroid[1])) {
    throw new Error(
      '옛 좌표계(Bessel, EPSG:5174) 파일입니다. 2023-08-08 이후 배포된 파일(EPSG:5186)을 받아 주세요.'
    );
  }
  if (!/Transverse_Mercator/i.test(prjText)) {
    throw new Error('횡메르카토르(TM) 좌표계가 아닙니다. EPSG:5186 / 5179 파일만 처리할 수 있습니다.');
  }

  const projection = {
    name: prjText.match(/PROJCS\["([^"]+)"/i)?.[1] || 'TM',
    semiMajorAxis: parseFloat(spheroid[2]),
    inverseFlattening: parseFloat(spheroid[3]),
    centralMeridian: readParameter('Central_Meridian'),
    latitudeOfOrigin: readParameter('Latitude_Of_Origin'),
    scaleFactor: readParameter('Scale_Factor') ?? 1,
    falseEasting: readParameter('False_Easting'),
    falseNorthing: readParameter('False_Northing'),
  };
  for (const [key, value] of Object.entries(projection)) {
    if (value === null || Number.isNaN(value)) throw new Error(`.prj 에 ${key} 값이 없습니다.`);
  }
  return projection;
}

/**
 * 횡메르카토르(TM) 평면 좌표 → 위도·경도 (도)
 * Snyder, "Map Projections: A Working Manual" (USGS, 1987) 의 역변환 공식.
 * 중앙 경선 근처(안양은 127°에서 0.05°)에서는 오차가 1mm 도 안 된다.
 */
export function createInverseTransverseMercator(projection) {
  const a = projection.semiMajorAxis;
  const f = 1 / projection.inverseFlattening;
  const e2 = 2 * f - f * f; // 이심률²
  const e4 = e2 * e2;
  const e6 = e4 * e2;
  const ep2 = e2 / (1 - e2); // 제2이심률²
  const k0 = projection.scaleFactor;
  const lon0 = projection.centralMeridian * DEG;
  const lat0 = projection.latitudeOfOrigin * DEG;

  // 적도에서 위도 phi 까지의 자오선 호 길이
  const meridianArc = phi =>
    a *
    ((1 - e2 / 4 - (3 * e4) / 64 - (5 * e6) / 256) * phi -
      ((3 * e2) / 8 + (3 * e4) / 32 + (45 * e6) / 1024) * Math.sin(2 * phi) +
      ((15 * e4) / 256 + (45 * e6) / 1024) * Math.sin(4 * phi) -
      ((35 * e6) / 3072) * Math.sin(6 * phi));

  const m0 = meridianArc(lat0);
  const e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
  const muScale = a * (1 - e2 / 4 - (3 * e4) / 64 - (5 * e6) / 256);

  return function toLatLon(x, y) {
    // 1) 북쪽 거리로 "발 위도(footpoint latitude)" phi1 을 구한다
    const mu = (m0 + (y - projection.falseNorthing) / k0) / muScale;
    const phi1 =
      mu +
      ((3 * e1) / 2 - (27 * e1 ** 3) / 32) * Math.sin(2 * mu) +
      ((21 * e1 ** 2) / 16 - (55 * e1 ** 4) / 32) * Math.sin(4 * mu) +
      ((151 * e1 ** 3) / 96) * Math.sin(6 * mu) +
      ((1097 * e1 ** 4) / 512) * Math.sin(8 * mu);

    // 2) 동쪽 거리만큼 위도·경도를 보정한다
    const sinPhi1 = Math.sin(phi1);
    const cosPhi1 = Math.cos(phi1);
    const tanPhi1 = Math.tan(phi1);
    const c1 = ep2 * cosPhi1 * cosPhi1;
    const t1 = tanPhi1 * tanPhi1;
    const n1 = a / Math.sqrt(1 - e2 * sinPhi1 * sinPhi1);
    const r1 = (a * (1 - e2)) / Math.pow(1 - e2 * sinPhi1 * sinPhi1, 1.5);
    const d = (x - projection.falseEasting) / (n1 * k0);

    const lat =
      phi1 -
      ((n1 * tanPhi1) / r1) *
        ((d * d) / 2 -
          ((5 + 3 * t1 + 10 * c1 - 4 * c1 * c1 - 9 * ep2) * d ** 4) / 24 +
          ((61 + 90 * t1 + 298 * c1 + 45 * t1 * t1 - 252 * ep2 - 3 * c1 * c1) * d ** 6) / 720);
    const lon =
      lon0 +
      (d -
        ((1 + 2 * t1 + c1) * d ** 3) / 6 +
        ((5 - 2 * c1 + 28 * t1 - 3 * c1 * c1 + 8 * ep2 + 24 * t1 * t1) * d ** 5) / 120) /
        cosPhi1;

    return { lat: lat / DEG, lon: lon / DEG };
  };
}

/* =============================================================
 * 3. SHP / DBF 읽기 (큰 파일도 메모리에 다 올리지 않고 한 건씩 읽는다)
 * ============================================================= */

/** .cpg 에 적힌 글자 인코딩 (없으면 국내 공공데이터 기본값인 EUC-KR) */
function readEncoding(cpgPath) {
  if (!cpgPath) return 'euc-kr';
  const text = fs.readFileSync(cpgPath, 'latin1').trim();
  if (/utf-?8/i.test(text)) return 'utf-8';
  return 'euc-kr';
}

function openDbf(dbfPath, encoding) {
  const fd = fs.openSync(dbfPath, 'r');
  const header = Buffer.alloc(32);
  fs.readSync(fd, header, 0, 32, 0);
  const recordCount = header.readUInt32LE(4);
  const headerLength = header.readUInt16LE(8);
  const recordLength = header.readUInt16LE(10);

  // 필드 설명: 32바이트씩, 0x0D 가 나오면 끝
  const descriptors = Buffer.alloc(headerLength - 32);
  fs.readSync(fd, descriptors, 0, descriptors.length, 32);
  const fields = {};
  let offset = 1; // 레코드 첫 바이트는 삭제 표시('*')
  for (let i = 0; i + 32 <= descriptors.length && descriptors[i] !== 0x0d; i += 32) {
    const name = descriptors.toString('latin1', i, i + 11).replace(/\0[\s\S]*$/, '').trim();
    const type = String.fromCharCode(descriptors[i + 11]);
    const length = descriptors[i + 16];
    fields[name] = { type, length, offset };
    offset += length;
  }

  const decoder = new TextDecoder(encoding);
  const record = Buffer.alloc(recordLength);

  return {
    recordCount,
    hasField: name => Boolean(fields[name]),
    /** index 번째 레코드에서 원하는 필드만 꺼낸다 (지워진 레코드면 null) */
    read(index, names) {
      fs.readSync(fd, record, 0, recordLength, headerLength + index * recordLength);
      if (record[0] === 0x2a) return null;
      const values = {};
      for (const name of names) {
        const field = fields[name];
        if (!field) continue;
        const text = decoder
          .decode(record.subarray(field.offset, field.offset + field.length))
          .replace(/\0/g, '')
          .trim();
        values[name] = field.type === 'N' || field.type === 'F' ? (text === '' ? null : parseFloat(text)) : text;
      }
      return values;
    },
    close: () => fs.closeSync(fd),
  };
}

/** .shp 의 레코드를 하나씩 돌면서 callback(index, content) 를 부른다 */
function forEachShapeRecord(shpPath, callback) {
  const fd = fs.openSync(shpPath, 'r');
  const fileLength = fs.fstatSync(fd).size;
  const recordHeader = Buffer.alloc(8);
  let content = Buffer.alloc(64 * 1024);
  let position = 100; // 파일 머리말 100바이트 다음부터 레코드
  let index = 0;
  try {
    while (position + 8 <= fileLength) {
      fs.readSync(fd, recordHeader, 0, 8, position);
      const contentLength = recordHeader.readInt32BE(4) * 2; // 16비트 단위로 적혀 있다
      if (content.length < contentLength) content = Buffer.alloc(contentLength * 2);
      fs.readSync(fd, content, 0, contentLength, position + 8);
      callback(index, content.subarray(0, contentLength));
      position += 8 + contentLength;
      index++;
    }
  } finally {
    fs.closeSync(fd);
  }
}

const POLYGON_TYPES = [5, 15, 25]; // Polygon, PolygonZ, PolygonM

/** 다각형 레코드의 테두리 상자만 빠르게 읽는다 (다각형이 아니면 null) */
function readShapeBox(content) {
  if (content.length < 44 || !POLYGON_TYPES.includes(content.readInt32LE(0))) return null;
  return {
    minX: content.readDoubleLE(4),
    minY: content.readDoubleLE(12),
    maxX: content.readDoubleLE(20),
    maxY: content.readDoubleLE(28),
  };
}

/** 다각형 레코드의 고리(ring)들을 읽는다: [[ [x, y], ... ], ...] */
function readShapeRings(content) {
  const partCount = content.readInt32LE(36);
  const pointCount = content.readInt32LE(40);
  const partsStart = 44;
  const pointsStart = partsStart + partCount * 4;
  const rings = [];
  for (let part = 0; part < partCount; part++) {
    const start = content.readInt32LE(partsStart + part * 4);
    const end = part + 1 < partCount ? content.readInt32LE(partsStart + (part + 1) * 4) : pointCount;
    const ring = [];
    for (let i = start; i < end; i++) {
      const offset = pointsStart + i * 16;
      ring.push([content.readDoubleLE(offset), content.readDoubleLE(offset + 8)]);
    }
    if (ring.length >= 3) rings.push(ring);
  }
  return rings;
}

/* =============================================================
 * 4. 도형 계산 도우미 (미터 좌표 {x, z})
 * ============================================================= */

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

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

function polygonArea(points) {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    sum += a.x * b.z - b.x * a.z;
  }
  return Math.abs(sum) / 2;
}

function averagePoint(points) {
  let x = 0;
  let z = 0;
  for (const p of points) {
    x += p.x;
    z += p.z;
  }
  return { x: x / points.length, z: z / points.length };
}

/** 점이 고리 안에 있는지 (반직선 교차 횟수로 판단) */
function isPointInRing(x, z, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
}

/** GIS 건물 안에 있는지 (구멍이 있는 건물도 맞게: 고리마다 안/밖을 뒤집는다) */
function isPointInGisBuilding(x, z, gisBuilding) {
  const box = gisBuilding.box;
  if (x < box.minX || x > box.maxX || z < box.minZ || z > box.maxZ) return false;
  let inside = false;
  for (const ring of gisBuilding.rings) {
    if (isPointInRing(x, z, ring)) inside = !inside;
  }
  return inside;
}

/** OSM 건물 바닥 안에 고르게 점을 찍는다 (겹치는 넓이를 어림하는 데 쓴다) */
function samplePointsInside(polygon) {
  const box = boundsOf(polygon);
  const spacing = clamp(Math.sqrt(polygonArea(polygon) / 300), 0.6, 4);
  const points = [];
  for (let z = box.minZ + spacing / 2; z < box.maxZ; z += spacing) {
    for (let x = box.minX + spacing / 2; x < box.maxX; x += spacing) {
      if (isPointInRing(x, z, polygon)) points.push({ x, z });
    }
  }
  if (points.length === 0) points.push(averagePoint(polygon));
  return points;
}

/** 근처 GIS 건물을 빨리 찾기 위한 격자 색인 */
function createGridIndex(items, cellSize) {
  const cells = new Map();
  const keyOf = (cx, cz) => `${cx},${cz}`;
  items.forEach((item, index) => {
    const { minX, minZ, maxX, maxZ } = item.box;
    for (let cx = Math.floor(minX / cellSize); cx <= Math.floor(maxX / cellSize); cx++) {
      for (let cz = Math.floor(minZ / cellSize); cz <= Math.floor(maxZ / cellSize); cz++) {
        const key = keyOf(cx, cz);
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(index);
      }
    }
  });
  return {
    query(box) {
      const found = new Set();
      for (let cx = Math.floor(box.minX / cellSize); cx <= Math.floor(box.maxX / cellSize); cx++) {
        for (let cz = Math.floor(box.minZ / cellSize); cz <= Math.floor(box.maxZ / cellSize); cz++) {
          for (const index of cells.get(keyOf(cx, cz)) || []) found.add(index);
        }
      }
      return [...found].map(index => items[index]);
    },
  };
}

/* =============================================================
 * 5. GIS 건물 불러오기 (시청 주변 사각형 안의 것만)
 * ============================================================= */

function loadGisBuildings(sets, { project, halfSize, log }) {
  const keepWithin = halfSize + 150; // 가장자리에 걸친 건물도 놓치지 않게 여유를 둔다
  const gisBuildings = [];
  let scanned = 0;

  for (const set of sets) {
    const projection = set.prj ? parseProjection(fs.readFileSync(set.prj, 'latin1')) : EPSG_5186;
    if (!set.prj) log(`  ! ${path.basename(set.shp)}: .prj 가 없어 EPSG:5186 으로 봅니다`);
    const toLatLon = createInverseTransverseMercator(projection);
    const toLocal = (x, y) => {
      const { lat, lon } = toLatLon(x, y);
      return project(lat, lon);
    };

    const dbf = openDbf(set.dbf, readEncoding(set.cpg));
    if (!dbf.hasField(FIELD.height) && !dbf.hasField(FIELD.floors)) {
      dbf.close();
      throw new Error(`${path.basename(set.dbf)} 에 높이(A16)·층수(A26) 필드가 없습니다. GIS건물통합정보(AL_D010) 파일이 맞는지 확인해 주세요.`);
    }

    let keptInFile = 0;
    forEachShapeRecord(set.shp, (index, content) => {
      scanned++;
      const box = readShapeBox(content);
      if (!box) return;
      const center = toLocal((box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2);
      if (Math.abs(center.x) > keepWithin || Math.abs(center.z) > keepWithin) return;

      const rings = readShapeRings(content).map(ring => ring.map(([x, y]) => toLocal(x, y)));
      if (rings.length === 0) return;
      const values = index < dbf.recordCount ? dbf.read(index, Object.values(FIELD)) : null;
      if (!values) return;

      gisBuildings.push({
        rings,
        box: boundsOf(rings.flat()),
        center: averagePoint(rings[0]),
        height: values[FIELD.height],
        floors: values[FIELD.floors],
        usage: values[FIELD.usage] || '',
        name: values[FIELD.name] || '',
        structure: values[FIELD.structure] || '',
        approvalDate: values[FIELD.approvalDate] || '',
        dongName: values[FIELD.dongName] || '',
      });
      keptInFile++;
    });
    dbf.close();
    log(`  ${path.basename(set.shp)} (${projection.name}): 시청 주변 건물 ${keptInFile}채`);
  }

  log(`  GIS 건물 ${scanned.toLocaleString()}채 중 ${gisBuildings.length}채를 사용`);
  return gisBuildings;
}

/* =============================================================
 * 6. 건물 모양을 구별하는 값 (연식 · 구조 · 단지 · 동 번호)
 * ============================================================= */

/** "1993-07-26" → 1993 (이상한 값이면 null) */
function readYear(approvalDate) {
  const year = parseInt(String(approvalDate).slice(0, 4), 10);
  return year >= 1950 && year <= 2035 ? year : null;
}

/** 구조 이름 → s(철골 계열) / c(철근콘크리트) / m(벽돌·블록·목조 등) */
function readStructure(structure) {
  if (!structure) return null;
  if (structure.includes('철골')) return 's'; // 일반철골, 경량철골, 철골철근콘크리트
  if (structure.includes('콘크리트')) return 'c';
  return 'm';
}

/** "101동", "제101동" → 101 (아파트처럼 세 자리 이상 번호만) */
function readDongNumber(dongName, name) {
  const match = `${dongName} ${name}`.match(/(\d{3,4})\s*동/);
  return match ? parseInt(match[1], 10) : null;
}

/**
 * 같은 단지끼리 묶는 번호: 건물명에서 동 번호·괄호를 지운 뒤 숫자로 바꾼다
 * (예: "현대4차아파트 101동" 과 "현대4차아파트 102동" → 같은 번호)
 * 건물명 글자는 결과 파일에 넣지 않는다.
 */
function readComplexId(name) {
  const base = String(name)
    .replace(/\(.*?\)/g, '')
    .replace(/제?\s*\d+\s*동.*$/, '')
    .replace(/\s+/g, '');
  if (base.length < 2) return null;
  let hash = 2166136261;
  for (let i = 0; i < base.length; i++) {
    hash ^= base.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 100000;
}

/** GIS 건물의 구별 값을 건물에 붙인다 (값이 없는 항목은 붙이지 않는다) */
function attachLookFields(building, gisBuilding) {
  const year = readYear(gisBuilding.approvalDate);
  const structure = readStructure(gisBuilding.structure);
  const complexId = readComplexId(gisBuilding.name);
  const dong = readDongNumber(gisBuilding.dongName, gisBuilding.name);
  if (year) building.yr = year;
  if (structure) building.st = structure;
  if (complexId !== null) building.cx = complexId;
  if (dong) building.dn = dong;
}

/** 건축물용도명 → 화면에서 쓰는 건물 종류 */
function kindFromUsage(usage) {
  if (/공동주택|아파트|연립|다세대|단독주택|다가구|기숙사/.test(usage)) return 'home';
  if (/교육연구|학교/.test(usage)) return 'school';
  if (/의료/.test(usage)) return 'hospital';
  if (/종교/.test(usage)) return 'church';
  if (/공공용|교정|국방|방송통신/.test(usage)) return 'public';
  if (/업무|판매|근린생활|숙박|위락|문화|운동/.test(usage)) return 'shop';
  return 'etc';
}

/** 큰 고리(바깥 외곽선) 하나만 고른다 */
function largestRing(rings) {
  let best = rings[0];
  for (const ring of rings) if (polygonArea(ring) > polygonArea(best)) best = ring;
  return best;
}

/* =============================================================
 * 7. 높이 고르기
 * ============================================================= */

/** GIS 건물 한 채의 높이·층수를 검사해서 쓸 값을 고른다 (쓸 값이 없으면 null) */
export function pickGisHeight({ height, floors }, floorHeight) {
  const heightOk = Number.isFinite(height) && height >= HEIGHT_RANGE.min && height <= HEIGHT_RANGE.max;
  const floorsOk = Number.isFinite(floors) && floors >= FLOORS_RANGE.min && floors <= FLOORS_RANGE.max;

  if (heightOk && floorsOk) {
    // 둘 다 있으면 서로 맞는지 본다 (예: 20층인데 높이 3m 같은 잘못된 값 거르기)
    const metersPerFloor = height / floors;
    if (metersPerFloor >= METERS_PER_FLOOR_RANGE.min && metersPerFloor <= METERS_PER_FLOOR_RANGE.max) {
      return { height, floors: Math.round(floors), source: 'gis' };
    }
    return { height: floors * floorHeight + 1, floors: Math.round(floors), source: 'gisFloors' };
  }
  if (heightOk) {
    return { height, floors: Math.max(1, Math.round(height / floorHeight)), source: 'gis' };
  }
  if (floorsOk) {
    return { height: floors * floorHeight + 1, floors: Math.round(floors), source: 'gisFloors' };
  }
  return null;
}

/** OSM 건물 바닥을 가장 많이 덮는 GIS 건물을 찾는다 */
function findBestOverlap(polygon, index) {
  const candidates = index.query(boundsOf(polygon));
  if (candidates.length === 0) return null;

  const samples = samplePointsInside(polygon);
  const hits = new Map();
  for (const point of samples) {
    for (const candidate of candidates) {
      if (isPointInGisBuilding(point.x, point.z, candidate)) {
        hits.set(candidate, (hits.get(candidate) || 0) + 1);
      }
    }
  }

  let best = null;
  let bestHits = 0;
  for (const [candidate, count] of hits) {
    if (count > bestHits) {
      best = candidate;
      bestHits = count;
    }
  }
  if (!best) return null;
  return { gisBuilding: best, share: bestHits / samples.length };
}

/* =============================================================
 * 8. 밖에서 부르는 함수
 * ============================================================= */

/**
 * OSM 건물 목록에 GIS건물통합정보 높이를 채워 넣는다 (buildings 를 직접 고친다)
 *
 * @param {Array} buildings  build-town-data 의 건물 목록 ({ k, h, lv, hs, p, n })
 * @param {object} options
 *   - gisPath:     SHP 파일들이 들어 있는 폴더
 *   - project:     (lat, lon) → { x, z } 시청 기준 미터 좌표
 *   - halfSize:    지도 반쪽 크기(m)
 *   - floorHeight: 층 하나 높이(m)
 * @returns 결과 통계 (콘솔 출력과 meta 기록용) + missing: OSM 에 없는 GIS 건물
 *          missing 항목: { ring: [{x, z}], k, h, lv, hs, yr?, st?, cx?, dn? }
 *          (외곽선 자르기·정리는 build-town-data 가 한다)
 */
export function applyGisHeights(buildings, { gisPath, project, halfSize, floorHeight, log = console.log }) {
  const folder = path.resolve(gisPath);
  if (!fs.existsSync(folder)) throw new Error(`GIS 폴더가 없습니다: ${folder}`);
  const sets = findShapefileSets(folder);
  if (sets.length === 0) throw new Error(`${folder} 안에 .shp 파일이 없습니다. 내려받은 zip 을 풀어 주세요.`);

  log('GIS건물통합정보 읽는 중…');
  const gisBuildings = loadGisBuildings(sets, { project, halfSize, log });
  if (gisBuildings.length === 0) {
    throw new Error('파일에 안양시청 주변 건물이 하나도 없습니다. 경기도(안양시 동안구) 파일인지 확인해 주세요.');
  }

  const index = createGridIndex(gisBuildings, 40);
  const bySource = { gis: 0, gisFloors: 0, kept: 0 };
  const offsets = [];
  const usedGis = new Set(); // OSM 건물과 짝지어진 GIS 건물
  let cityHall = null;

  for (const building of buildings) {
    const polygon = [];
    for (let i = 0; i < building.p.length; i += 2) polygon.push({ x: building.p[i], z: building.p[i + 1] });

    const overlap = findBestOverlap(polygon, index);
    if (overlap && overlap.share >= MIN_OVERLAP_SHARE) {
      usedGis.add(overlap.gisBuilding);
      attachLookFields(building, overlap.gisBuilding);
    }
    const picked = overlap && overlap.share >= MIN_OVERLAP_SHARE ? pickGisHeight(overlap.gisBuilding, floorHeight) : null;
    if (!picked) {
      bySource.kept++;
      continue;
    }

    building.h = Math.round(picked.height * 10) / 10;
    building.lv = picked.floors;
    building.hs = picked.source;
    bySource[picked.source]++;

    // 좌표가 잘 맞는지 확인용: OSM 바닥 중심과 GIS 건물 중심 사이 거리
    const center = averagePoint(polygon);
    offsets.push(Math.hypot(center.x - overlap.gisBuilding.center.x, center.z - overlap.gisBuilding.center.z));

    if (building.k === 'cityhall') {
      cityHall = {
        height: building.h,
        floors: building.lv,
        share: Math.round(overlap.share * 100),
        usage: overlap.gisBuilding.usage,
      };
    }
  }

  const missing = findMissingBuildings(buildings, gisBuildings, usedGis, floorHeight, halfSize);
  log(`  OSM 에 없는 GIS 건물 ${missing.length}채를 새로 넣습니다`);

  offsets.sort((a, b) => a - b);
  const medianOffset = offsets.length ? offsets[Math.floor(offsets.length / 2)] : null;

  log(`  GIS 높이 사용 ${bySource.gis}채, GIS 층수로 계산 ${bySource.gisFloors}채, 기존 값 유지 ${bySource.kept}채`);
  if (medianOffset !== null) {
    log(`  OSM·GIS 건물 중심 거리 중앙값 ${medianOffset.toFixed(1)}m`);
    if (medianOffset > 8) log('  ! 거리가 너무 큽니다. 좌표계(.prj)가 맞는지 확인해 주세요.');
  }
  if (cityHall) {
    log(`  안양시청: ${cityHall.height}m · 지상 ${cityHall.floors}층 (${cityHall.usage}, 바닥 ${cityHall.share}% 겹침)`);
  } else {
    log('  ! 안양시청 건물은 GIS 건물과 짝을 찾지 못해 기존 추정값을 씁니다.');
  }

  return {
    gisBuildingCount: gisBuildings.length,
    matched: bySource.gis + bySource.gisFloors,
    bySource,
    medianOffset,
    cityHall,
    missing,
  };
}

/**
 * OSM 건물과 겹치지 않는 GIS 건물을 골라 새 건물로 만든다
 * (OSM 건물이 GIS 건물 바닥의 maxOsmShare 이상을 덮으면 이미 있는 건물로 본다)
 */
function findMissingBuildings(buildings, gisBuildings, usedGis, floorHeight, halfSize) {
  const osmPolygons = buildings.map(building => {
    const ring = [];
    for (let i = 0; i < building.p.length; i += 2) ring.push({ x: building.p[i], z: building.p[i + 1] });
    return { rings: [ring], box: boundsOf(ring) };
  });
  const osmIndex = createGridIndex(osmPolygons, 40);
  const missing = [];

  for (const gisBuilding of gisBuildings) {
    if (usedGis.has(gisBuilding)) continue;
    const center = gisBuilding.center;
    if (Math.abs(center.x) > halfSize || Math.abs(center.z) > halfSize) continue;
    const ring = largestRing(gisBuilding.rings);
    if (polygonArea(ring) < ADD_MISSING.minArea) continue;
    const picked = pickGisHeight(gisBuilding, floorHeight);
    if (!picked || picked.height < ADD_MISSING.minHeight) continue;

    // OSM 건물과 얼마나 겹치는지
    const samples = samplePointsInside(ring);
    const candidates = osmIndex.query(boundsOf(ring));
    let covered = 0;
    for (const point of samples) {
      if (candidates.some(candidate => isPointInGisBuilding(point.x, point.z, candidate))) covered++;
    }
    if (covered / samples.length > ADD_MISSING.maxOsmShare) continue;

    const building = {
      ring,
      k: kindFromUsage(gisBuilding.usage),
      h: Math.round(picked.height * 10) / 10,
      lv: picked.floors,
      hs: picked.source,
    };
    attachLookFields(building, gisBuilding);
    missing.push(building);
  }
  return missing;
}
