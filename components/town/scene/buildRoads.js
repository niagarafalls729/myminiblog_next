/**
 * 도로: 차도, 인도, 골목길, 단지 안 길, 교차로, 차선, 횡단보도, 보행로, 생울타리, 가로등
 *
 *  - 큰길(간선)          : 아스팔트 + 연석 + 보도블록 인도 + 차선
 *  - 골목길·이면도로      : 인도 턱 없이 건물 앞까지 아스팔트, 양옆 흰 실선(길가장자리구역선), 과속방지턱
 *  - 단지 안 길·상가 뒷길 : 좁은 아스팔트 + 과속방지턱 (주차 칸과 주차된 차는 buildParking.js)
 *  - 아파트 단지 안 길    : 주차 칸 반대쪽에 붉은 보도블록 인도 + 연석 + 생울타리
 *  - 보행로              : 단지 안은 붉은 보도블록 + 생울타리, 공원은 마사토, 광장은 화강석 판석
 */
import * as THREE from 'three';
import { LAYER, PALETTE } from './config';
import {
  applyPlanarUVs,
  clampToSquare,
  createFlatDisc,
  createFlatQuad,
  createFlatRect,
  createPath,
  createRadialTexture,
  createRandom,
  createRibbon,
  lerp,
  mergeAll,
  offsetPolyline,
  samplePath,
  toPoints,
} from './geometryHelpers';
import { createSnowyMaterial, createTownMaterial } from './materials';
import { createPavingTexture } from './pavingTextures';
import { buildRoadMarkings } from './roadMarkings';
import { createSegmentIndex } from './spatialIndex';

const SIDEWALK_WIDTH = 2.6; // 큰길 양옆 인도 폭(m). 골목길은 이 폭만큼 "길가장자리"가 된다
const MAIN_ROAD_KINDS = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary']);
const CURB_WIDTH = 0.22; // 연석 폭(m)
const EDGE_LINE_WIDTH = 0.15; // 골목길 흰 실선 폭(m)
// 과속방지턱: 길이(차가 지나가는 방향), 간격, 교차로에서 떨어뜨릴 거리 (m)
const SPEED_BUMP = { length: 3, alleySpacing: 45, serviceSpacing: 40, endMargin: 12 };
// 생울타리: 보행로 가장자리에서 offset 만큼 떨어져 pieceLength 짜리 덩어리를 gap 간격으로 심는다 (m)
const HEDGE = { width: 0.8, height: 0.75, pieceLength: 1.8, gap: 0.25, offset: 0.55 };
const HEDGE_GROUND_Y = 0.05; // 생울타리 아랫면 높이 (땅바닥보다 살짝 아래까지 내려 틈이 안 보이게)
// 아파트 단지 안 길 옆 보도: 폭, 연석 폭 (m)
const COMPLEX_SIDEWALK = { width: 1.8, curbWidth: 0.18 };
const PAVING_STYLES = ['sidewalk', 'complex', 'plaza', 'gravel'];
const UP = new THREE.Vector3(0, 1, 0);

/** 도로를 세 가지로 나눈다: 큰길(main) / 골목길·이면도로(alley) / 단지 안 길·상가 뒷길(service) */
export function getRoadCategory(edge) {
  if (MAIN_ROAD_KINDS.has(edge.k)) return 'main';
  if (edge.k === 'service') return 'service';
  return 'alley';
}

/**
 * @param data public/town/*.json
 * @param options.maxAnisotropy 바닥 무늬를 비스듬히 볼 때 흐려지지 않게 (renderer.capabilities.getMaxAnisotropy())
 * @param options.obstacles createTownObstacles(data) 결과 (건물·길 색인)
 * @param options.parkingPlan planParking() 결과 (주차 칸 자리: 그 위에는 인도·생울타리를 놓지 않는다)
 */
export function buildRoads(data, { maxAnisotropy = 1, obstacles, parkingPlan }) {
  const group = new THREE.Group();
  group.name = 'roads';
  const half = data.meta.size / 2;
  const edges = data.roads.edges.map((edge, index) => ({
    ...edge,
    index, // planParking 의 roadsideSide 에서 찾을 때 쓰는 도로 번호
    owner: `road:${index}`, // spatialIndex 의 owner 와 같은 이름
    category: getRoadCategory(edge),
    points: toPoints(edge.p),
  }));
  // 보도블록 줄이 길과 나란하도록 무늬를 동네 도로 격자 방향으로 돌린다
  const gridAngle = getDominantGridAngle(edges);
  const paving = createPavingMaterials(maxAnisotropy);
  const pavingUV = style => ({ tileSize: paving[style].tileSize, angle: gridAngle });

  /* ── 1. 차도 · 인도 · 골목길 가장자리 · 단지 안 길 ── */
  const surfaces = buildRoadSurfaces(edges, data.roads.nodes);
  const roadMaterial = createSnowyMaterial({ color: PALETTE.road, roughness: 0.92 }, 0.35);
  const serviceMaterial = createSnowyMaterial({ color: PALETTE.serviceRoad, roughness: 0.92 }, 0.5);
  addFlatMesh(group, surfaces.sidewalk, paving.sidewalk.material, half, pavingUV('sidewalk'));
  addFlatMesh(group, surfaces.alleyEdge, roadMaterial, half);
  addFlatMesh(group, surfaces.road, roadMaterial, half);
  addFlatMesh(group, surfaces.service, serviceMaterial, half);

  /* ── 2. 연석 (큰길 아스팔트와 인도 사이) ── */
  const curbMaterial = createSnowyMaterial({ color: PALETTE.curb, roughness: 0.85 }, 0.8);
  addFlatMesh(group, buildCurbs(edges, obstacles), curbMaterial, half);

  /* ── 3. 차선 ── */
  const markings = buildLaneMarkings(edges, obstacles);
  addFlatMesh(group, markings.yellow, new THREE.MeshStandardMaterial({ color: PALETTE.laneYellow, roughness: 0.8 }), half);
  addFlatMesh(group, markings.white, new THREE.MeshStandardMaterial({ color: PALETTE.laneWhite, roughness: 0.8 }), half);

  /* ── 4. 과속방지턱 (골목길, 단지 안 길, 상가 뒷길) ── */
  const bumps = buildSpeedBumps(edges, obstacles);
  addFlatMesh(group, bumps.yellow, createSnowyMaterial({ color: PALETTE.speedBumpYellow, roughness: 0.8 }, 0.35), half);
  addFlatMesh(group, bumps.white, createSnowyMaterial({ color: PALETTE.speedBumpWhite, roughness: 0.8 }, 0.35), half);

  /* ── 5. 횡단보도 + 양끝 점자블록 ── */
  const crosswalks = buildCrosswalks(data.crossings);
  addFlatMesh(group, crosswalks.stripes, createSnowyMaterial({ color: PALETTE.crosswalk, roughness: 0.7 }, 0.3), half);
  addFlatMesh(group, crosswalks.tactile, createSnowyMaterial({ color: PALETTE.tactile, roughness: 0.75 }, 0.5), half);

  /* ── 5-1. 정지선 · 차로 화살표 · 어린이보호구역 (roadMarkings.js) ── */
  group.add(buildRoadMarkings(data, edges, obstacles));

  /* ── 6. 보행로 (단지 안 / 공원 / 광장 / 계단) ── */
  const walkEdges = data.walk.edges
    .map((edge, index) => ({ ...edge, owner: `walk:${index}`, points: toPoints(edge.p) }))
    .filter(edge => edge.off === 0); // 차도 옆 인도는 1번에서 이미 그렸다
  const footwaysByStyle = { sidewalk: [], complex: [], plaza: [], gravel: [], steps: [] };
  for (const edge of walkEdges) {
    edge.style = classifyFootway(edge, obstacles);
    footwaysByStyle[edge.style].push(createRibbon(edge.points, edge.w, LAYER.footway));
  }

  /* ── 7. 아파트 단지 안 길 옆 보도 (붉은 보도블록) + 연석 ── */
  const complexSidewalks = buildComplexSidewalks(edges, obstacles, parkingPlan);
  footwaysByStyle.complex.push(...complexSidewalks.paving);
  addFlatMesh(group, complexSidewalks.curbs, curbMaterial, half);

  for (const style of PAVING_STYLES) {
    addFlatMesh(group, footwaysByStyle[style], paving[style].material, half, pavingUV(style));
  }
  addFlatMesh(group, footwaysByStyle.steps, createSnowyMaterial({ color: PALETTE.steps, roughness: 0.9 }, 0.8), half);

  /* ── 8. 생울타리 (단지 안 보행로 양옆 + 단지 보도 바깥쪽) ── */
  const isHedgeClear = createHedgeClearTest(obstacles, parkingPlan, complexSidewalks.index);
  const hedgeLines = [...getFootwayHedgeLines(walkEdges), ...complexSidewalks.hedgeLines];
  const hedgeMaterial = createTownMaterial({ color: PALETTE.hedge.spring, roughness: 0.95 }, { snow: 0.85 });
  const hedges = plantHedges(hedgeLines, isHedgeClear);
  const hedgeGeometry = clampToSquare(mergeAll(hedges.geometries), half);
  if (hedgeGeometry) {
    const hedgeMesh = new THREE.Mesh(hedgeGeometry, hedgeMaterial);
    hedgeMesh.castShadow = true;
    hedgeMesh.receiveShadow = true;
    group.add(hedgeMesh);
  }

  /* ── 9. 가로등 ── */
  const lamps = createStreetLamps(edges);
  group.add(lamps.group);

  // 비 오면 바닥이 반질반질 (거칠기를 낮춘다)
  const wetMaterials = [
    { material: roadMaterial, dry: 0.92, wet: 0.35 },
    { material: serviceMaterial, dry: 0.92, wet: 0.45 },
    ...PAVING_STYLES.map(style => ({ material: paving[style].material, dry: 0.95, wet: 0.6 })),
  ];
  function setWetness(wetness) {
    for (const item of wetMaterials) item.material.roughness = lerp(item.dry, item.wet, wetness);
  }

  // 계절: 생울타리 색 (늘푸른나무라 차이는 작다)
  function setSeason(season) {
    hedgeMaterial.color.set(PALETTE.hedge[season]);
  }

  return {
    group,
    setNight: lamps.setNight,
    setWetness,
    setSeason,
    walkEdges, // 보행로 (style: sidewalk / complex / plaza / gravel / steps) → 거리 시설물(벤치·보행등) 놓을 때 쓴다
    hedgeGaps: hedges.gaps, // 생울타리 틈 (드나드는 곳) → 단지 보행등을 세울 자리
  };
}

/* ─────────────────────────────────────────────
 * 공통 도우미
 * ───────────────────────────────────────────── */

// 같은 재질의 납작한 도형들을 하나로 합쳐서 그룹에 넣는다 (planarUV 가 있으면 바닥 무늬 UV 를 입힌다)
function addFlatMesh(group, geometries, material, half, planarUV = null) {
  const merged = clampToSquare(mergeAll(geometries), half);
  if (!merged) return null;
  if (planarUV) applyPlanarUVs(merged, planarUV.tileSize, planarUV.angle);
  const mesh = new THREE.Mesh(merged, material);
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

// 보도블록·판석·마사토 재질 (텍스처 색을 그대로 쓰도록 바탕색은 흰색)
function createPavingMaterials(maxAnisotropy) {
  const result = {};
  for (const style of PAVING_STYLES) {
    const { texture, tileSize } = createPavingTexture(style, maxAnisotropy);
    result[style] = {
      material: createSnowyMaterial({ color: '#ffffff', map: texture, roughness: 0.95 }, 0.85),
      tileSize,
    };
  }
  return result;
}

/**
 * 동네 도로 격자의 주된 방향(rad).
 * 큰길 방향을 길이로 가중 평균한다 (90° 돌린 방향은 같은 격자로 본다 → 각도를 4배 해서 평균)
 */
function getDominantGridAngle(edges) {
  let sumCos = 0;
  let sumSin = 0;
  for (const edge of edges) {
    if (edge.category !== 'main') continue;
    for (let i = 1; i < edge.points.length; i++) {
      const dx = edge.points[i].x - edge.points[i - 1].x;
      const dz = edge.points[i].z - edge.points[i - 1].z;
      const length = Math.hypot(dx, dz);
      const angle = Math.atan2(dz, dx);
      sumCos += Math.cos(angle * 4) * length;
      sumSin += Math.sin(angle * 4) * length;
    }
  }
  return Math.atan2(sumSin, sumCos) / 4;
}

// 선의 한가운데(길이 기준) 점 { x, z, dirX, dirZ }
function getMiddlePoint(points) {
  const path = createPath(points);
  return samplePath(path, path.length / 2, {});
}

/**
 * 선을 step 간격으로 따라가며 isClear(x, z, dirX, dirZ) 가 참인 구간만 모은다 → [[점, 점, …], …]
 * (연석·흰 실선·생울타리가 교차로나 다른 길 위로 지나가지 않게 끊을 때 쓴다)
 */
function collectClearRuns(points, step, isClear) {
  const path = createPath(points);
  const runs = [];
  let current = [];
  const sample = {};
  const count = Math.max(1, Math.ceil(path.length / step));
  for (let i = 0; i <= count; i++) {
    samplePath(path, (path.length * i) / count, sample);
    if (isClear(sample.x, sample.z, sample.dirX, sample.dirZ)) {
      current.push({ x: sample.x, z: sample.z });
    } else {
      if (current.length >= 2) runs.push(current);
      current = [];
    }
  }
  if (current.length >= 2) runs.push(current);
  return runs;
}

/**
 * 같은 길이 (교차로가 아닌 곳에서) 이어지는 다음 간선인지: 방향이 거의 같고 폭도 비슷하면 그렇다고 본다.
 * 이런 간선은 "다른 길"로 치지 않아야 연석·차선이 간선 이음매마다 끊기지 않는다.
 */
function isContinuation(segment, dirX, dirZ, halfWidth) {
  const dx = segment.bx - segment.ax;
  const dz = segment.bz - segment.az;
  const length = Math.hypot(dx, dz) || 1;
  const alignment = Math.abs((dx * dirX + dz * dirZ) / length);
  return alignment > 0.9 && Math.abs(segment.halfWidth - halfWidth) < 0.8;
}

/**
 * (x, z) 가 "다른 길" 안쪽에 있는지 (자기 자신과 이어지는 같은 길은 뺀다)
 * @param margin 길 반폭에 더할 여유(m). 음수면 그만큼 안쪽에 들어가야 겹친다고 본다
 */
function isOnOtherRoad(obstacles, edge, x, z, dirX, dirZ, margin) {
  const halfWidth = edge.w / 2;
  return Boolean(
    obstacles.roads.findCovering(x, z, margin, edge.owner, segment => !isContinuation(segment, dirX, dirZ, halfWidth))
  );
}

/* ─────────────────────────────────────────────
 * 1. 차도·인도 바닥
 * ───────────────────────────────────────────── */

/**
 * 바닥 도형 묶음
 *  - road     : 큰길·골목길 아스팔트 (+ 교차로 원판)
 *  - sidewalk : 큰길 양옆 인도 (보도블록)
 *  - alleyEdge: 골목길 양옆 길가장자리 (인도 턱 없이 아스팔트가 건물 앞까지)
 *  - service  : 단지 안 길·상가 뒷길
 */
function buildRoadSurfaces(edges, nodes) {
  // 노드(교차로)마다 붙어 있는 도로 중 가장 넓은 반폭 → 교차로 원판 크기
  const radius = {
    main: new Array(nodes.length).fill(0),
    alley: new Array(nodes.length).fill(0),
    service: new Array(nodes.length).fill(0),
  };
  for (const edge of edges) {
    const list = radius[edge.category];
    list[edge.a] = Math.max(list[edge.a], edge.w / 2);
    list[edge.b] = Math.max(list[edge.b], edge.w / 2);
  }

  const surfaces = { road: [], sidewalk: [], alleyEdge: [], service: [] };
  for (const edge of edges) {
    if (edge.category === 'service') {
      surfaces.service.push(createRibbon(edge.points, edge.w, LAYER.serviceRoad));
    } else if (edge.category === 'main') {
      surfaces.road.push(createRibbon(edge.points, edge.w, LAYER.road));
      surfaces.sidewalk.push(createRibbon(edge.points, edge.w + SIDEWALK_WIDTH * 2, LAYER.sidewalk));
    } else {
      surfaces.road.push(createRibbon(edge.points, edge.w, LAYER.road));
      surfaces.alleyEdge.push(createRibbon(edge.points, edge.w + SIDEWALK_WIDTH * 2, LAYER.alleyEdge));
    }
  }

  // 교차로 원판: 도로가 만나는 곳의 빈틈을 둥글게 메운다.
  // 디오라마 가장자리(잘린 점)는 칼로 자른 단면처럼 보이도록 원판을 넣지 않는다.
  nodes.forEach(([x, z, isCut], index) => {
    if (isCut) return;
    const roadRadius = Math.max(radius.main[index], radius.alley[index]);
    if (roadRadius > 0) surfaces.road.push(createFlatDisc(x, z, roadRadius, LAYER.road));
    if (radius.main[index] > 0) {
      surfaces.sidewalk.push(createFlatDisc(x, z, radius.main[index] + SIDEWALK_WIDTH, LAYER.sidewalk));
    }
    if (radius.alley[index] > 0) {
      surfaces.alleyEdge.push(createFlatDisc(x, z, radius.alley[index] + SIDEWALK_WIDTH, LAYER.alleyEdge));
    }
    if (radius.service[index] > 0) {
      surfaces.service.push(createFlatDisc(x, z, radius.service[index], LAYER.serviceRoad, 12));
    }
  });
  return surfaces;
}

/* ─────────────────────────────────────────────
 * 2. 연석
 * ───────────────────────────────────────────── */

// 큰길 아스팔트 가장자리의 밝은 콘크리트 띠. 다른 길(교차로, 단지 진입로)을 지나는 구간은 끊는다
function buildCurbs(edges, obstacles) {
  const geometries = [];
  for (const edge of edges) {
    if (edge.category !== 'main') continue;
    const isClear = (x, z, dirX, dirZ) => !isOnOtherRoad(obstacles, edge, x, z, dirX, dirZ, -0.05);
    for (const sign of [1, -1]) {
      const line = offsetPolyline(edge.points, sign * (edge.w / 2 + CURB_WIDTH / 2));
      for (const run of collectClearRuns(line, 1, isClear)) {
        geometries.push(createRibbon(run, CURB_WIDTH, LAYER.road + 0.012));
      }
    }
  }
  return geometries;
}

/* ─────────────────────────────────────────────
 * 3. 차선
 * ───────────────────────────────────────────── */

function buildLaneMarkings(edges, obstacles) {
  const yellow = [];
  const white = [];
  for (const edge of edges) {
    if (edge.category === 'main') addMainRoadMarkings(edge, yellow, white);
    else if (edge.category === 'alley') addAlleyMarkings(edge, obstacles, yellow, white);
  }
  return { yellow, white };
}

// 큰길: 양방향이면 노란 중앙선 두 줄, 차로 사이는 흰 점선
function addMainRoadMarkings(edge, yellow, white) {
  if (!edge.ow && edge.w >= 9) {
    yellow.push(createRibbon(offsetPolyline(edge.points, 0.28), 0.22, LAYER.laneMark));
    yellow.push(createRibbon(offsetPolyline(edge.points, -0.28), 0.22, LAYER.laneMark));
  }

  if (edge.ln >= 2) {
    const offsets = [];
    if (edge.ow) {
      for (let k = 1; k < edge.ln; k++) offsets.push(-edge.w / 2 + (edge.w * k) / edge.ln);
    } else {
      for (let k = 1; k < edge.ln; k++) {
        const offset = (edge.w / 2) * (k / edge.ln);
        offsets.push(offset, -offset);
      }
    }
    for (const offset of offsets) {
      addDashes(white, offsetPolyline(edge.points, offset), { dash: 3, gap: 5, width: 0.18 });
    }
  }
}

// 골목길: 양옆 흰 실선(길가장자리구역선, 이 바깥이 사람이 걷는 곳). 넓은 양방향 골목은 노란 중앙선 한 줄
function addAlleyMarkings(edge, obstacles, yellow, white) {
  const isClear = (x, z, dirX, dirZ) => !isOnOtherRoad(obstacles, edge, x, z, dirX, dirZ, -0.1);
  for (const sign of [1, -1]) {
    const line = offsetPolyline(edge.points, sign * (edge.w / 2 - EDGE_LINE_WIDTH));
    for (const run of collectClearRuns(line, 1, isClear)) white.push(createRibbon(run, EDGE_LINE_WIDTH, LAYER.laneMark));
  }
  if (!edge.ow && edge.w >= 9) {
    for (const run of collectClearRuns(edge.points, 1, isClear)) yellow.push(createRibbon(run, 0.15, LAYER.laneMark));
  }
}

// 선을 따라 점선을 만든다
function addDashes(target, points, { dash, gap, width }) {
  const path = createPath(points);
  const sample = {};
  for (let s = gap / 2; s + dash < path.length; s += dash + gap) {
    samplePath(path, s + dash / 2, sample);
    target.push(createFlatRect(sample.x, sample.z, sample.dirX, sample.dirZ, dash, width, LAYER.laneMark));
  }
}

/* ─────────────────────────────────────────────
 * 4. 과속방지턱
 * ───────────────────────────────────────────── */

// 골목길·단지 안 길·상가 뒷길에 일정한 간격으로 (주차장 통로는 빼고, 교차로 가까이도 피한다)
function buildSpeedBumps(edges, obstacles) {
  const yellow = [];
  const white = [];
  const sample = {};
  for (const edge of edges) {
    let spacing;
    if (edge.category === 'alley') spacing = SPEED_BUMP.alleySpacing;
    else if (edge.category === 'service' && edge.sv !== 'parking_aisle') spacing = SPEED_BUMP.serviceSpacing;
    else continue;

    const path = createPath(edge.points);
    const usable = path.length - SPEED_BUMP.endMargin * 2;
    if (usable < 10) continue;
    const count = Math.floor(usable / spacing) + 1;
    const y = (edge.category === 'alley' ? LAYER.road : LAYER.serviceRoad) + 0.03;
    for (let i = 0; i < count; i++) {
      const s = count > 1 ? SPEED_BUMP.endMargin + (usable * i) / (count - 1) : path.length / 2;
      samplePath(path, s, sample);
      if (isOnOtherRoad(obstacles, edge, sample.x, sample.z, sample.dirX, sample.dirZ, 0.5)) continue;
      addSpeedBump(yellow, white, sample, edge.w, y);
    }
  }
  return { yellow, white };
}

// 과속방지턱 하나: 노란 바탕 + 흰 사선 줄무늬
function addSpeedBump(yellow, white, sample, roadWidth, y) {
  const { x, z, dirX, dirZ } = sample;
  const sideX = -dirZ;
  const sideZ = dirX;
  const width = roadWidth - 0.3;
  yellow.push(createFlatRect(x, z, dirX, dirZ, SPEED_BUMP.length, width, y));

  // 길 좌표(u: 길 방향, v: 옆 방향) → 월드 좌표
  const toWorld = (u, v) => [x + dirX * u + sideX * v, z + dirZ * u + sideZ * v];
  const halfLength = SPEED_BUMP.length / 2;
  const halfWidth = width / 2;
  const stripe = 0.4; // 흰 줄 폭
  const shear = 0.6; // 비스듬히 밀리는 정도
  const period = 1.1; // 줄 간격
  for (let v = -halfWidth + 0.1; v + stripe + shear <= halfWidth; v += period) {
    white.push(
      createFlatQuad(
        [toWorld(-halfLength, v), toWorld(-halfLength, v + stripe), toWorld(halfLength, v + stripe + shear), toWorld(halfLength, v + shear)],
        y + 0.004
      )
    );
  }
}

/* ─────────────────────────────────────────────
 * 5. 횡단보도
 * ───────────────────────────────────────────── */

// 얼룩말 줄무늬 + 양끝 인도 위 노란 점자블록
function buildCrosswalks(crossings) {
  const stripes = [];
  const tactile = [];
  for (const crossing of crossings) {
    const dirX = Math.cos(crossing.a);
    const dirZ = Math.sin(crossing.a);
    const sideX = -dirZ;
    const sideZ = dirX;
    const stripeCount = Math.max(3, Math.floor(crossing.w / 1.1));
    const span = stripeCount * 1.1;
    for (let i = 0; i < stripeCount; i++) {
      const offset = -span / 2 + 0.55 + i * 1.1;
      stripes.push(createFlatRect(crossing.x + sideX * offset, crossing.z + sideZ * offset, dirX, dirZ, 3.4, 0.6, LAYER.crosswalk));
    }
    for (const sign of [1, -1]) {
      const offset = sign * (span / 2 + 0.6);
      tactile.push(createFlatRect(crossing.x + sideX * offset, crossing.z + sideZ * offset, dirX, dirZ, 3, 0.6, LAYER.crosswalk));
    }
  }
  return { stripes, tactile };
}

/* ─────────────────────────────────────────────
 * 6. 보행로 · 생울타리
 * ───────────────────────────────────────────── */

// 보행로 바닥 종류: 광장 / 계단 / 공원(마사토) / 아파트 단지 안(붉은 보도블록) / 그 밖·상가 앞(회색 보도블록)
function classifyFootway(edge, obstacles) {
  if (edge.k === 'pedestrian') return 'plaza';
  if (edge.k === 'steps') return 'steps';
  const middle = getMiddlePoint(edge.points);
  if (obstacles.parks.contains(middle.x, middle.z)) return 'gravel';
  if (obstacles.isInApartmentComplex(middle.x, middle.z)) return 'complex';
  return 'sidewalk';
}

/**
 * 아파트 단지 안 길 옆 보도 (붉은 보도블록) + 연석, 그리고 그 바깥에 심을 생울타리 선
 *  - 주차장 통로는 양옆이 주차 칸이라 빼고, 노변 주차가 있는 길은 주차 칸 반대쪽에만 깐다
 *  - 건물·다른 길·큰길 인도·보행로·주차 칸과 겹치는 곳은 비운다
 * @returns {{ paving, curbs, hedgeLines, index }} index: 새로 깐 보도 (생울타리가 보도 위에 올라가지 않게)
 */
function buildComplexSidewalks(edges, obstacles, parkingPlan) {
  const { width, curbWidth } = COMPLEX_SIDEWALK;
  const paving = [];
  const curbs = [];
  const hedgeLines = [];
  const index = createSegmentIndex(25);

  for (const edge of edges) {
    if (edge.category !== 'service' || edge.sv === 'parking_aisle' || edge.t) continue;
    const middle = getMiddlePoint(edge.points);
    if (!obstacles.isInApartmentComplex(middle.x, middle.z)) continue;

    // 보도 가운데 점이 비어 있는지
    const isClear = (x, z) =>
      !obstacles.buildings.contains(x, z) &&
      !obstacles.blockedAreas.contains(x, z) &&
      !obstacles.roads.findCovering(x, z, width / 2 - 0.3, edge.owner) && // 다른 길
      !obstacles.roads.findCovering(x, z, SIDEWALK_WIDTH + width / 2, null, segment => segment.traffic) && // 차가 다니는 길과 그 인도
      !obstacles.footways.findCovering(x, z, 0) && // 보행로 (보행로가 이미 그 자리를 덮는다)
      !parkingPlan.isOnStall(x, z, 0.3);

    const parkingSide = parkingPlan.roadsideSide.get(edge.index); // 노변 주차를 한 쪽 (없으면 undefined)
    const sides = parkingSide ? [-parkingSide] : [1, -1];
    for (const side of sides) {
      const centerLine = offsetPolyline(edge.points, side * (edge.w / 2 + width / 2));
      for (const run of collectClearRuns(centerLine, 1, isClear)) {
        if (run.length < 3) continue; // 2m 도 안 되는 조각은 버린다
        paving.push(createRibbon(run, width, LAYER.footway));
        // 연석은 보도의 길 쪽 가장자리, 생울타리는 바깥쪽 가장자리
        curbs.push(createRibbon(offsetPolyline(run, -side * (width / 2 - curbWidth / 2)), curbWidth, LAYER.footway + 0.012));
        hedgeLines.push({ line: offsetPolyline(run, side * (width / 2 + HEDGE.offset)), walkEdge: null });
        for (let i = 1; i < run.length; i++) index.add(run[i - 1], run[i], width / 2, edge.owner);
      }
    }
  }
  return { paving, curbs, hedgeLines, index };
}

// 아파트 단지 안 보행로 양옆에 심을 생울타리 선
function getFootwayHedgeLines(walkEdges) {
  const lines = [];
  for (const edge of walkEdges) {
    if (edge.style !== 'complex') continue;
    for (const sign of [1, -1]) {
      lines.push({ line: offsetPolyline(edge.points, sign * (edge.w / 2 + HEDGE.offset)), walkEdge: edge });
    }
  }
  return lines;
}

/**
 * 생울타리를 심어도 되는 자리인지 확인하는 함수를 만든다.
 * 건물·막힌 땅·길(1.2m 여유)·주차 칸·단지 보도·다른 보행로와 겹치면 안 된다.
 */
function createHedgeClearTest(obstacles, parkingPlan, sidewalkIndex) {
  /** @param walkEdge 이 보행로를 따라 심는 중이면 그 보행로 (자기 자신과 이어지는 보행로는 겹침으로 치지 않는다) */
  return function isHedgeClear(x, z, dirX, dirZ, walkEdge) {
    if (obstacles.buildings.contains(x, z) || obstacles.blockedAreas.contains(x, z)) return false;
    if (obstacles.roads.findCovering(x, z, 1.2)) return false; // 차도·단지 안 길에서 1.2m 이상 떨어진다
    if (parkingPlan.isOnStall(x, z, 0.6)) return false;
    if (sidewalkIndex.findCovering(x, z, HEDGE.width / 2)) return false;
    const otherFootway = walkEdge
      ? obstacles.footways.findCovering(x, z, 0.4, walkEdge.owner, segment => !isContinuation(segment, dirX, dirZ, walkEdge.w / 2))
      : obstacles.footways.findCovering(x, z, 0.4);
    return !otherFootway;
  };
}

// 생울타리 선마다 비어 있는 구간을 찾아 덩어리를 줄지어 심는다
// → { geometries: 생울타리 덩어리들, gaps: 틈 위치 [{ x, z, dirX, dirZ }] }
function plantHedges(hedgeLines, isHedgeClear) {
  const random = createRandom(31);
  const geometries = [];
  const gaps = [];
  for (const { line, walkEdge } of hedgeLines) {
    const isClear = (x, z, dirX, dirZ) => isHedgeClear(x, z, dirX, dirZ, walkEdge);
    for (const run of collectClearRuns(line, 0.6, isClear)) addHedgeRun(geometries, gaps, run, random);
  }
  return { geometries, gaps };
}

// 한 구간을 따라 생울타리 덩어리(상자)를 줄지어 놓는다. 높이를 조금씩 다르게, 몇 덩어리마다 드나드는 틈을 둔다
function addHedgeRun(geometries, gaps, run, random) {
  const path = createPath(run);
  const sample = {};
  const unit = HEDGE.pieceLength + HEDGE.gap;
  const nextGap = () => 4 + Math.floor(random() * 6); // 4 ~ 9 덩어리마다 한 칸 비운다
  let piecesUntilGap = nextGap();
  for (let s = HEDGE.pieceLength / 2; s + HEDGE.pieceLength / 2 <= path.length; s += unit) {
    if (piecesUntilGap-- <= 0) {
      piecesUntilGap = nextGap();
      samplePath(path, s, sample);
      gaps.push({ x: sample.x, z: sample.z, dirX: sample.dirX, dirZ: sample.dirZ });
      continue;
    }
    samplePath(path, s, sample);
    // 윗면은 보행로 바닥에서 height 만큼 위, 아랫면은 땅(가장 낮은 바닥층)까지 내려서 떠 보이지 않게
    const top = LAYER.footway + HEDGE.height * (0.85 + random() * 0.3);
    const bottom = HEDGE_GROUND_Y;
    const piece = new THREE.BoxGeometry(HEDGE.pieceLength, top - bottom, HEDGE.width);
    piece.rotateY(Math.atan2(-sample.dirZ, sample.dirX)); // 상자의 긴 쪽(+x)을 길 방향으로
    piece.translate(sample.x, (top + bottom) / 2, sample.z);
    geometries.push(piece);
  }
}

/* ─────────────────────────────────────────────
 * 7. 가로등
 * ───────────────────────────────────────────── */

// 큰길을 따라 가로등을 세운다. 밤이 되면 전구가 켜지고 바닥에 불빛이 번진다
function createStreetLamps(edges) {
  const group = new THREE.Group();
  const placements = [];
  const sample = {};

  for (const edge of edges) {
    if (edge.category !== 'main') continue;
    const path = createPath(edge.points);
    if (path.length < 24) continue;
    const offset = edge.w / 2 + 1.1;
    // 일방통행(상·하행이 따로 그려진 도로)은 바깥쪽(오른쪽)에만 세운다
    const sides = edge.ow ? [1] : [1, -1];
    for (let s = 12; s < path.length - 8; s += 34) {
      samplePath(path, s, sample);
      const rightX = -sample.dirZ;
      const rightZ = sample.dirX;
      for (const sign of sides) {
        const toRoadX = -rightX * sign;
        const toRoadZ = -rightZ * sign;
        placements.push({
          x: sample.x + rightX * offset * sign,
          z: sample.z + rightZ * offset * sign,
          // 가로등 팔(+x 방향)이 도로 쪽을 보도록 회전
          yaw: Math.atan2(-toRoadZ, toRoadX),
        });
      }
    }
  }

  const count = placements.length;
  if (count === 0) return { group, setNight: () => {} };

  // 기둥 + 팔 + 등 머리를 하나의 도형으로
  const pole = new THREE.CylinderGeometry(0.12, 0.17, 6.4, 6);
  pole.translate(0, 3.2, 0);
  const arm = new THREE.BoxGeometry(1.5, 0.16, 0.16);
  arm.translate(0.65, 6.3, 0);
  const head = new THREE.BoxGeometry(0.8, 0.26, 0.45);
  head.translate(1.25, 6.25, 0);
  const lampGeometry = mergeAll([pole, arm, head]);

  const bulbGeometry = new THREE.SphereGeometry(0.3, 10, 8);
  bulbGeometry.translate(1.25, 6.05, 0);

  const glowGeometry = new THREE.CircleGeometry(7.5, 20);
  glowGeometry.rotateX(-Math.PI / 2);
  glowGeometry.translate(1.25, LAYER.crosswalk + 0.06, 0);

  const lampMesh = new THREE.InstancedMesh(lampGeometry, new THREE.MeshStandardMaterial({ color: '#7c8086', roughness: 0.6 }), count);
  const bulbMaterial = new THREE.MeshBasicMaterial({ color: '#e9e4d8' });
  const bulbMesh = new THREE.InstancedMesh(bulbGeometry, bulbMaterial, count);
  const glowMaterial = new THREE.MeshBasicMaterial({
    map: createRadialTexture('rgba(255, 214, 140, 1)', 'rgba(255, 214, 140, 0)'),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const glowMesh = new THREE.InstancedMesh(glowGeometry, glowMaterial, count);
  lampMesh.castShadow = true;

  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3(1, 1, 1);
  placements.forEach((placement, index) => {
    quaternion.setFromAxisAngle(UP, placement.yaw);
    position.set(placement.x, LAYER.sidewalk, placement.z);
    matrix.compose(position, quaternion, scale);
    lampMesh.setMatrixAt(index, matrix);
    bulbMesh.setMatrixAt(index, matrix);
    glowMesh.setMatrixAt(index, matrix);
  });
  group.add(lampMesh, bulbMesh, glowMesh);

  const dayBulb = new THREE.Color('#e9e4d8');
  const nightBulb = new THREE.Color('#ffe08a');
  function setNight(nightFactor) {
    bulbMaterial.color.copy(dayBulb).lerp(nightBulb, nightFactor);
    glowMaterial.opacity = nightFactor * 0.55;
    glowMesh.visible = nightFactor > 0.02;
  }

  return { group, setNight };
}
