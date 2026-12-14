/**
 * 디오라마 받침대(흙 단면 케이크) + 바닥(공원, 물, 운동장, 주차장 …)
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { BASE_LAYERS, LAYER, PALETTE } from './config';
import {
  clampToSquare,
  createFlatPolygon,
  createRadialTexture,
  createRibbon,
  mergeAll,
  toPoints,
} from './geometryHelpers';
import { createSnowyMaterial } from './materials';

// 계절마다 색이 바뀌는 바닥 종류 → 쓸 팔레트 (잔디밭은 공원 색과 같게)
const SEASONAL_PALETTES = {
  park: PALETTE.park,
  grass: PALETTE.park,
  wood: PALETTE.wood,
  residential: PALETTE.residential,
};

// 눈이 덮이는 정도 (주차장·광장은 사람이 다녀서 덜 하얗게)
const SNOW_AMOUNT_BY_KIND = { parking: 0.55, plaza: 0.6, track: 0.7, pitch: 0.85 };

export function buildGround(data) {
  const group = new THREE.Group();
  group.name = 'ground';
  const size = data.meta.size;

  // 계절이 바뀔 때 색을 바꿔야 하는 재질 목록 { material, palette }
  const seasonalMaterials = [];

  /* ── 1. 받침대: 위에서부터 흙 층을 쌓는다 ── */
  let layerTop = 0;
  for (const layer of BASE_LAYERS) {
    const isGrassTop = layer.color === 'season';
    const radius = Math.min(0.6, layer.thickness / 2 - 0.05); // 모서리는 살짝만 둥글게
    const geometry = new RoundedBoxGeometry(size, layer.thickness, size, 3, radius);
    const material = isGrassTop
      ? createSnowyMaterial({ color: PALETTE.ground.spring, roughness: 0.95 }, 0.95)
      : new THREE.MeshStandardMaterial({ color: layer.color, roughness: 1 });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = layerTop - layer.thickness / 2;
    mesh.receiveShadow = isGrassTop;
    group.add(mesh);

    if (isGrassTop) seasonalMaterials.push({ material, palette: PALETTE.ground });
    layerTop -= layer.thickness;
  }

  // 받침대 아래 은은한 그림자 → 탁자 위에 놓인 모형 느낌
  const shadowTexture = createRadialTexture('rgba(35, 38, 44, 0.32)', 'rgba(35, 38, 44, 0)');
  const floatingShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(size * 1.5, size * 1.5),
    new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false })
  );
  floatingShadow.rotation.x = -Math.PI / 2;
  floatingShadow.position.y = layerTop - 40;
  group.add(floatingShadow);

  /* ── 2. 물 (호수·분수·개천) ── */
  const waterMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.water,
    roughness: 0.15,
    metalness: 0.05,
  });

  /* ── 3. 바닥 면: 같은 종류끼리 하나로 합쳐서 그린다 ── */
  const geometriesByKind = new Map();
  for (const area of data.areas) {
    const geometry = createFlatPolygon(toPoints(area.p), LAYER[area.k] ?? 0.2);
    if (!geometriesByKind.has(area.k)) geometriesByKind.set(area.k, []);
    geometriesByKind.get(area.k).push(geometry);
  }

  for (const [kind, geometries] of geometriesByKind) {
    const merged = mergeAll(geometries);
    if (!merged) continue;

    let material;
    if (kind === 'water') {
      material = waterMaterial;
    } else if (SEASONAL_PALETTES[kind]) {
      material = createSnowyMaterial({ color: SEASONAL_PALETTES[kind].spring, roughness: 0.95 }, 0.95);
      seasonalMaterials.push({ material, palette: SEASONAL_PALETTES[kind] });
    } else {
      material = createSnowyMaterial(
        { color: PALETTE.area[kind] || '#e8e2d6', roughness: 0.9 },
        SNOW_AMOUNT_BY_KIND[kind] ?? 0.9
      );
    }

    const mesh = new THREE.Mesh(merged, material);
    mesh.receiveShadow = true;
    mesh.name = `area-${kind}`;
    group.add(mesh);
  }

  /* ── 4. 개천 (선으로 그려진 물길) ── */
  const streamGeometry = clampToSquare(
    mergeAll(data.streams.map(stream => createRibbon(toPoints(stream.p), stream.w, LAYER.stream))),
    size / 2
  );
  if (streamGeometry) {
    const streamMesh = new THREE.Mesh(streamGeometry, waterMaterial);
    streamMesh.receiveShadow = true;
    group.add(streamMesh);
  }

  // 계절 바꾸기: 잔디·공원 색, 겨울엔 물이 살짝 얼음빛
  function setSeason(season) {
    for (const { material, palette } of seasonalMaterials) material.color.set(palette[season]);
    waterMaterial.color.set(season === 'winter' ? '#c4e9f8' : PALETTE.water);
  }

  return { group, setSeason };
}
