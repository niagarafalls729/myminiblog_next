/**
 * 건물 외관 고르기: 어떤 벽 무늬(스타일)에 어떤 색을 쓸지
 *
 * 쓰는 정보 (build-town-data + 국토교통부 GIS건물통합정보)
 *  - k : 건물 종류 (home / shop / school / public / hospital / cityhall / church / etc)
 *  - h : 실제 높이(m)
 *  - yr: 사용승인 연도  → 90년대 평촌 신도시 아파트 / 2000년대 이후 아파트 구별
 *  - st: 구조 (s 철골 계열 / c 철근콘크리트 / m 벽돌 등) → 유리 외벽 빌딩 구별
 *  - cx: 같은 단지 번호 → 같은 단지는 같은 색, 다른 단지는 다른 색
 *
 * 항공사진에서 본 평촌 모습을 참고했다
 *  - 90년대 아파트: 흰색·미색 벽, 옥상은 초록색 방수칠이 가장 많고 주황·적갈색·파란색도 있다
 *  - 학교: 미색 벽에 초록 옥상
 *  - 업무 빌딩: 짙은 초록·파란 유리, 은색 유리
 *  - 대형 매장: 창이 거의 없는 큰 벽
 */
import * as THREE from 'three';
import { PALETTE } from './config';
import { createRandom, pick } from './geometryHelpers';

/**
 * 벽 무늬 종류와 재질 성질
 *  - lit: 밤에 창문 불빛을 켤지 (창이 없는 대형 매장은 끈다)
 */
export const FACADE_STYLES = {
  apartment: { roughness: 0.86, metalness: 0, lit: true }, // 90년대 판상형 아파트: 창 + 베란다 난간
  apartmentNew: { roughness: 0.7, metalness: 0.05, lit: true }, // 2000년대 이후 아파트: 유리 난간
  villa: { roughness: 0.9, metalness: 0, lit: true }, // 빌라·단독주택: 작은 창
  office: { roughness: 0.82, metalness: 0, lit: true }, // 석재·타일 외벽 + 네모 창 (상가·관공서)
  glass: { roughness: 0.35, metalness: 0.2, lit: true }, // 유리 커튼월 빌딩
  mall: { roughness: 0.88, metalness: 0, lit: false }, // 대형 매장: 창 없는 벽 + 가로 줄눈
  school: { roughness: 0.88, metalness: 0, lit: true }, // 학교: 긴 띠창 (복도·교실)
};

// 이 높이(실제 m) 이상인 주거 건물은 아파트로 본다
const APARTMENT_MIN_REAL_HEIGHT = 25;
// 이 연도부터는 "2000년대 이후 아파트" 스타일
const NEW_APARTMENT_YEAR = 2000;

// 아파트 단지 색 (단지마다 하나씩 고른다)
const APARTMENT_WALLS = ['#f1eee7', '#ece6da', '#efe9dd', '#e8e4dc', '#f3efe6', '#e7dfd0', '#ebe7e1'];
// 아파트 옥상색: [색, 뽑힐 비율] — 항공사진에서 초록이 가장 많다
const APARTMENT_ROOFS = [
  ['#5f9e5c', 0.24],
  ['#4e8c55', 0.18],
  ['#6aa866', 0.13],
  ['#c06a3e', 0.13], // 주황
  ['#a5503f', 0.1], // 적갈색
  ['#4f78a8', 0.08], // 파랑
  ['#8c8f91', 0.14], // 회색
];
// 아파트 옆벽(박공면) 꼭대기 색띠
const APARTMENT_ACCENTS = ['#3f7d5a', '#2f5f8f', '#8a4f3a', '#c27b2e', '#55606e', '#6f9440', '#9b3d3d', '#3b6f7a'];

const VILLA_WALLS = ['#b7745a', '#a8644e', '#d9c8ad', '#cfc2b0', '#e3dccf', '#bfb6aa', '#c98f6b'];
const VILLA_ROOFS = ['#7d8a6c', '#8a8580', '#9a5a46', '#5e8a5a', '#a19c93'];
const SCHOOL_WALLS = ['#efe5cf', '#f0dfc6', '#e9dccb', '#f3ead8', '#e8c9a8'];
const SCHOOL_ROOFS = ['#5f9e5c', '#4e8c55', '#7d8a6c', '#8c8f91'];
const OFFICE_WALLS = ['#d6d0c4', '#c9c3b8', '#b8b4ad', '#ddd6c9', '#a9a49c', '#c7b9a6', '#e1ddd5'];
const CIVIC_WALLS = ['#e4e0d6', '#d9d4c9', '#eae6dd'];
const GLASS_TINTS = ['#8fb0a8', '#9fb5c9', '#b9c0c6', '#7f9c9c', '#a7b4ad', '#93a8bb'];
const MALL_WALLS = ['#d8d4cc', '#cfcac0', '#e2ddd3', '#c4c0b8'];
const FLAT_ROOFS = ['#9a9893', '#8c8a86', '#a5a29b', '#7f8a86'];

/** [색, 비율] 목록에서 비율대로 하나 고르기 */
function pickWeighted(list, random) {
  let roll = random() * list.reduce((sum, [, weight]) => sum + weight, 0);
  for (const [value, weight] of list) {
    roll -= weight;
    if (roll <= 0) return value;
  }
  return list[list.length - 1][0];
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

/**
 * 외관 고르는 함수를 만든다 (단지 색을 기억해 두었다가 같은 단지에 다시 쓴다)
 * @returns getLook(building, points, random) → { style, wallColor, roofColor, parapetColor, accentColor }
 */
export function createLookPicker() {
  const complexLooks = new Map();

  // 단지 번호(cx)가 없으면 120m 격자 칸을 단지처럼 쓴다 (가까운 동끼리 같은 색)
  function getComplexKey(building, points) {
    if (building.cx !== undefined) return `cx:${building.cx}`;
    let x = 0;
    let z = 0;
    for (const point of points) {
      x += point.x;
      z += point.z;
    }
    return `grid:${Math.floor(x / points.length / 120)},${Math.floor(z / points.length / 120)}`;
  }

  function getComplexLook(key) {
    if (!complexLooks.has(key)) {
      // 단지 번호로 난수를 시작해서, 데이터를 다시 만들어도 같은 단지는 같은 색이 나오게
      let seed = 17;
      for (let i = 0; i < key.length; i++) seed = (seed * 31 + key.charCodeAt(i)) % 1000003;
      const random = createRandom(seed);
      complexLooks.set(key, {
        wall: pick(APARTMENT_WALLS, random),
        roof: pickWeighted(APARTMENT_ROOFS, random),
        accent: pick(APARTMENT_ACCENTS, random),
      });
    }
    return complexLooks.get(key);
  }

  return function getLook(building, points, random) {
    const kind = building.k;
    const realHeight = building.h || 0;
    const area = polygonArea(points);
    let style;
    let wall;
    let roof;
    let accent = null;
    let parapetFromRoof = false; // 옥상 난간 옆면을 옥상색으로 (초록 옥상 테두리가 보이게)

    if (kind === 'home' && realHeight >= APARTMENT_MIN_REAL_HEIGHT) {
      const look = getComplexLook(getComplexKey(building, points));
      style = (building.yr || 0) >= NEW_APARTMENT_YEAR ? 'apartmentNew' : 'apartment';
      wall = look.wall;
      roof = look.roof;
      accent = look.accent;
      parapetFromRoof = true;
    } else if (kind === 'home') {
      style = 'villa';
      wall = pick(VILLA_WALLS, random);
      roof = pick(VILLA_ROOFS, random);
    } else if (kind === 'school') {
      style = 'school';
      wall = pick(SCHOOL_WALLS, random);
      roof = pick(SCHOOL_ROOFS, random);
      parapetFromRoof = true;
    } else if (kind === 'shop' && area >= 2500 && realHeight <= 45) {
      style = 'mall';
      wall = pick(MALL_WALLS, random);
      roof = pick(FLAT_ROOFS, random);
    } else if (kind !== 'church' && ((building.st === 's' && realHeight >= 25) || realHeight >= 55)) {
      style = 'glass';
      wall = pick(GLASS_TINTS, random);
      roof = pick(FLAT_ROOFS, random);
    } else if (kind === 'public' || kind === 'cityhall' || kind === 'hospital') {
      style = 'office';
      wall = pick(CIVIC_WALLS, random);
      roof = pick(FLAT_ROOFS, random);
    } else if (kind === 'shop') {
      style = 'office';
      wall = pick(OFFICE_WALLS, random);
      roof = pick(FLAT_ROOFS, random);
    } else {
      // 기타·종교 건물: 예전처럼 종류별 기본 색
      style = realHeight >= 9 ? 'office' : 'villa';
      wall = pick(PALETTE.buildingWalls[kind] || PALETTE.buildingWalls.etc, random);
      roof = pick(PALETTE.buildingRoofs[kind] || PALETTE.buildingRoofs.etc, random);
    }

    const wallColor = new THREE.Color(wall);
    // 같은 색이라도 밝기를 아주 조금씩 다르게 해서 단조롭지 않게
    wallColor.offsetHSL(0, 0, (random() - 0.5) * 0.04);
    const roofColor = new THREE.Color(roof);
    const parapetColor = parapetFromRoof ? roofColor.clone().offsetHSL(0, 0, -0.05) : wallColor.clone().offsetHSL(0, 0, -0.06);
    return { style, wallColor, roofColor, parapetColor, accentColor: accent ? new THREE.Color(accent) : null };
  };
}
