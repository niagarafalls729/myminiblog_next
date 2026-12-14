/**
 * 공간 색인 (격자): "이 점 근처에 건물이나 길이 있나?"를 빨리 확인한다
 *
 * 주차 칸, 생울타리, 연석, 과속방지턱을 놓을 때
 * 건물·다른 길·보행로와 겹치지 않는지 확인하는 데 쓴다.
 */
import { toPoints } from './geometryHelpers';

// 주차 칸·생울타리가 들어가면 안 되는 땅
const BLOCKED_AREA_KINDS = new Set(['water', 'pitch', 'track', 'playground']);
// 보행로가 공원 안인지 판단할 때 쓰는 땅
const PARK_AREA_KINDS = new Set(['park', 'grass', 'wood']);
// 이 거리(m) 안에서 가장 가까운 건물이 아파트면 "단지 안"으로 본다
const COMPLEX_BUILDING_DISTANCE = 30;

function cellKey(cellX, cellZ) {
  return `${cellX},${cellZ}`;
}

// 점 (x, z) 에서 선분 (ax, az)-(bx, bz) 까지의 거리
function distanceToLine(x, z, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const lengthSquared = dx * dx + dz * dz;
  let t = lengthSquared > 0 ? ((x - ax) * dx + (z - az) * dz) / lengthSquared : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(ax + dx * t - x, az + dz * t - z);
}

function distanceToSegment(x, z, segment) {
  return distanceToLine(x, z, segment.ax, segment.az, segment.bx, segment.bz);
}

// 점에서 다각형 테두리까지의 가장 짧은 거리
function distanceToPolygonEdge(x, z, points) {
  let best = Infinity;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    best = Math.min(best, distanceToLine(x, z, points[j].x, points[j].z, points[i].x, points[i].z));
  }
  return best;
}

export function isPointInPolygon(x, z, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i];
    const b = points[j];
    if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
}

/**
 * 선분 색인: 길(선분)마다 반폭과 주인(owner) 정보를 둔다
 * @param cellSize 격자 한 칸 크기(m)
 */
export function createSegmentIndex(cellSize = 25) {
  const cells = new Map();
  let maxHalfWidth = 0;

  /**
   * @param a 시작점 {x, z}
   * @param b 끝점 {x, z}
   * @param halfWidth 길 반폭(m)
   * @param owner 어느 길의 선분인지 (자기 자신을 빼고 찾을 때 쓴다)
   * @param traffic 차가 다니는 길인지
   */
  function add(a, b, halfWidth, owner, traffic = false) {
    const segment = { ax: a.x, az: a.z, bx: b.x, bz: b.z, halfWidth, owner, traffic };
    maxHalfWidth = Math.max(maxHalfWidth, halfWidth);
    const minCellX = Math.floor(Math.min(a.x, b.x) / cellSize);
    const maxCellX = Math.floor(Math.max(a.x, b.x) / cellSize);
    const minCellZ = Math.floor(Math.min(a.z, b.z) / cellSize);
    const maxCellZ = Math.floor(Math.max(a.z, b.z) / cellSize);
    for (let cellX = minCellX; cellX <= maxCellX; cellX++) {
      for (let cellZ = minCellZ; cellZ <= maxCellZ; cellZ++) {
        const key = cellKey(cellX, cellZ);
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(segment);
      }
    }
  }

  /**
   * (x, z) 가 어떤 선분의 "반폭 + margin" 안에 들어가면 그 선분을, 아니면 null 을 돌려준다
   * @param margin 반폭에 더할 여유(m). 음수면 길 안쪽 깊숙이 들어갔을 때만 찾는다
   * @param ignoreOwner 이 주인의 선분은 무시한다 (자기 자신)
   * @param filter 이 조건을 만족하는 선분만 본다 (예: 차가 다니는 길만)
   */
  function findCovering(x, z, margin = 0, ignoreOwner = null, filter = null) {
    const reach = maxHalfWidth + Math.max(0, margin);
    const minCellX = Math.floor((x - reach) / cellSize);
    const maxCellX = Math.floor((x + reach) / cellSize);
    const minCellZ = Math.floor((z - reach) / cellSize);
    const maxCellZ = Math.floor((z + reach) / cellSize);
    for (let cellX = minCellX; cellX <= maxCellX; cellX++) {
      for (let cellZ = minCellZ; cellZ <= maxCellZ; cellZ++) {
        const list = cells.get(cellKey(cellX, cellZ));
        if (!list) continue;
        for (const segment of list) {
          if (segment.owner === ignoreOwner) continue;
          if (filter && !filter(segment)) continue;
          if (distanceToSegment(x, z, segment) < segment.halfWidth + margin) return segment;
        }
      }
    }
    return null;
  }

  return { add, findCovering };
}

/**
 * 다각형 색인: 점이 어떤 다각형(건물, 공원 …) 안에 있는지
 * @param cellSize 격자 한 칸 크기(m)
 */
export function createPolygonIndex(cellSize = 40) {
  const cells = new Map();

  function add(points, info = null) {
    if (points.length < 3) return;
    const polygon = { points, info, minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
    for (const point of points) {
      polygon.minX = Math.min(polygon.minX, point.x);
      polygon.maxX = Math.max(polygon.maxX, point.x);
      polygon.minZ = Math.min(polygon.minZ, point.z);
      polygon.maxZ = Math.max(polygon.maxZ, point.z);
    }
    for (let cellX = Math.floor(polygon.minX / cellSize); cellX <= Math.floor(polygon.maxX / cellSize); cellX++) {
      for (let cellZ = Math.floor(polygon.minZ / cellSize); cellZ <= Math.floor(polygon.maxZ / cellSize); cellZ++) {
        const key = cellKey(cellX, cellZ);
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(polygon);
      }
    }
  }

  /** (x, z) 를 품은 다각형의 info 를 돌려준다 (없으면 null) */
  function find(x, z) {
    const list = cells.get(cellKey(Math.floor(x / cellSize), Math.floor(z / cellSize)));
    if (!list) return null;
    for (const polygon of list) {
      if (x < polygon.minX || x > polygon.maxX || z < polygon.minZ || z > polygon.maxZ) continue;
      if (isPointInPolygon(x, z, polygon.points)) return polygon.info ?? true;
    }
    return null;
  }

  /**
   * (x, z) 에서 maxDistance 안에 있는 가장 가까운 다각형 → { info, distance } (안에 있으면 거리 0, 없으면 null)
   * maxDistance 는 격자 한 칸(cellSize)보다 작게 쓴다 (둘레 한 칸까지만 살펴본다)
   */
  function findNearest(x, z, maxDistance) {
    let best = null;
    const seen = new Set();
    const cellX = Math.floor(x / cellSize);
    const cellZ = Math.floor(z / cellSize);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const list = cells.get(cellKey(cellX + dx, cellZ + dz));
        if (!list) continue;
        for (const polygon of list) {
          if (seen.has(polygon)) continue;
          seen.add(polygon);
          if (x < polygon.minX - maxDistance || x > polygon.maxX + maxDistance) continue;
          if (z < polygon.minZ - maxDistance || z > polygon.maxZ + maxDistance) continue;
          const distance = isPointInPolygon(x, z, polygon.points) ? 0 : distanceToPolygonEdge(x, z, polygon.points);
          if (distance <= maxDistance && (!best || distance < best.distance)) best = { info: polygon.info, distance };
        }
      }
    }
    return best;
  }

  return { add, find, findNearest, contains: (x, z) => find(x, z) !== null };
}

/**
 * 동네 장애물 색인 한 벌
 *  - buildings   : 건물 바닥
 *  - roads       : 모든 차도·단지 안 길 (반폭, 차가 다니는지)
 *  - footways    : 보행로 (차도 옆 인도는 roads 로 충분해서 뺀다)
 *  - blockedAreas: 물, 운동장, 트랙, 놀이터
 *  - parks       : 공원·잔디밭·숲 (보행로를 마사토로 칠할지 판단)
 *  - complexes   : 아파트 단지 경계 (보행로를 단지 보도블록으로 칠하고 생울타리를 심을지 판단)
 *  - schools     : 학교 (가까운 도로를 어린이보호구역으로)
 *  - isInApartmentComplex(x, z): 아파트 단지 안인지
 */
export function createTownObstacles(data) {
  const buildings = createPolygonIndex(40);
  for (const building of data.buildings) buildings.add(toPoints(building.p), building);

  const roads = createSegmentIndex(25);
  data.roads.edges.forEach((edge, index) => {
    const points = toPoints(edge.p);
    for (let i = 1; i < points.length; i++) {
      roads.add(points[i - 1], points[i], edge.w / 2, `road:${index}`, Boolean(edge.t));
    }
  });

  const footways = createSegmentIndex(25);
  data.walk.edges.forEach((edge, index) => {
    if (edge.off !== 0) return;
    const points = toPoints(edge.p);
    for (let i = 1; i < points.length; i++) footways.add(points[i - 1], points[i], edge.w / 2, `walk:${index}`);
  });

  const blockedAreas = createPolygonIndex(60);
  const parks = createPolygonIndex(60);
  const complexes = createPolygonIndex(60);
  const schools = createPolygonIndex(160); // 어린이보호구역 (학교에서 70m 안) 찾기용: 칸이 커야 findNearest 가 멀리까지 본다
  for (const area of data.areas) {
    const points = toPoints(area.p);
    if (BLOCKED_AREA_KINDS.has(area.k)) blockedAreas.add(points, area);
    if (PARK_AREA_KINDS.has(area.k)) parks.add(points, area);
    if (area.k === 'residential') complexes.add(points, area);
    if (area.k === 'school') schools.add(points, area);
  }

  /**
   * 아파트 단지 안인지: 단지 경계(landuse=residential) 안이거나, 30m 안의 가장 가까운 건물이 아파트(home)면 단지로 본다.
   * (OSM 에 단지 경계가 빠진 곳이 많아서 건물로 한 번 더 확인한다. 가장 가까운 건물이 상가면 상가 뒷길이다)
   */
  function isInApartmentComplex(x, z) {
    if (complexes.contains(x, z)) return true;
    const nearest = buildings.findNearest(x, z, COMPLEX_BUILDING_DISTANCE);
    return Boolean(nearest && nearest.info.k === 'home');
  }

  return { buildings, roads, footways, blockedAreas, parks, complexes, schools, isInApartmentComplex };
}
