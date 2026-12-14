/**
 * 나무: 활엽수(느티나무 모양) / 침엽수 / 벚나무 / 은행나무
 *  - 실제 가로수 크기(높이 9~13m)에 가깝게, 잎은 울퉁불퉁한 덩어리 여러 개로 만든다
 *
 * 3,500그루를 종류별 InstancedMesh 로 한 번에 그린다.
 * 계절이 바뀌면 나무마다 색만 다시 칠하고, 겨울에는 활엽수 잎을 숨기고 맨가지를 보여 준다.
 */
import * as THREE from 'three';
import { PALETTE } from './config';
import { createRandom, mergeAll } from './geometryHelpers';
import { createTownMaterial } from './materials';

// scripts/town/build-town-data.mjs 의 TREE_TYPE 과 같은 번호
const TREE_TYPE = { ROUND: 0, CONE: 1, CHERRY: 2, GINKGO: 3 };

// 나무 종류별 설정 (palette: config.js 의 PALETTE.trees 이름, deciduous: 겨울에 잎이 지는지)
const TREE_KINDS = [
  { id: TREE_TYPE.ROUND, palette: 'round', deciduous: true, createGeometry: createRoundFoliage },
  { id: TREE_TYPE.CONE, palette: 'cone', deciduous: false, createGeometry: createConeFoliage },
  { id: TREE_TYPE.CHERRY, palette: 'cherry', deciduous: true, createGeometry: createCherryFoliage },
  { id: TREE_TYPE.GINKGO, palette: 'ginkgo', deciduous: true, createGeometry: createGinkgoFoliage },
];

export function buildTrees(data) {
  const group = new THREE.Group();
  group.name = 'trees';
  const random = createRandom(11);

  // [x, z, 종류, 크기, x, z, 종류, 크기, ...] → 나무 목록
  const trees = [];
  for (let i = 0; i < data.trees.length; i += 4) {
    trees.push({
      x: data.trees[i],
      z: data.trees[i + 1],
      type: data.trees[i + 2],
      scale: data.trees[i + 3] * (0.9 + random() * 0.2),
      rotation: random() * Math.PI * 2,
      colorSeed: random(),
      shadeSeed: random(),
    });
  }

  // 나무마다 위치·회전·크기를 담은 행렬
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const matrices = trees.map(tree => {
    quaternion.setFromAxisAngle(up, tree.rotation);
    return matrix
      .compose(new THREE.Vector3(tree.x, 0, tree.z), quaternion, new THREE.Vector3(tree.scale, tree.scale, tree.scale))
      .clone();
  });

  /* ── 줄기 (모든 나무 공통) ── */
  const trunkGeometry = new THREE.CylinderGeometry(0.16, 0.26, TRUNK_HEIGHT, 6);
  trunkGeometry.translate(0, TRUNK_HEIGHT / 2, 0);
  const trunkMesh = new THREE.InstancedMesh(
    trunkGeometry,
    new THREE.MeshStandardMaterial({ color: PALETTE.trees.trunk, roughness: 0.9 }),
    trees.length
  );
  matrices.forEach((item, index) => trunkMesh.setMatrixAt(index, item));
  trunkMesh.castShadow = true;
  trunkMesh.receiveShadow = true;
  group.add(trunkMesh);

  /* ── 잎 (종류별) ── */
  // 면마다 밝기가 달라지게(flatShading) 해서 잎이 뭉친 느낌을 낸다
  const roundMaterial = createTownMaterial({ color: '#ffffff', roughness: 0.92, flatShading: true }, { snow: 0.9, sway: true });
  const coneMaterial = createTownMaterial({ color: '#ffffff', roughness: 0.9, flatShading: true }, { snow: 0.95, sway: true });

  const foliage = TREE_KINDS.map(kind => {
    const members = trees.filter(tree => tree.type === kind.id);
    const indices = trees.map((tree, index) => (tree.type === kind.id ? index : -1)).filter(index => index >= 0);
    const mesh = new THREE.InstancedMesh(
      kind.createGeometry(),
      kind.id === TREE_TYPE.CONE ? coneMaterial : roundMaterial,
      Math.max(1, members.length)
    );
    mesh.count = members.length;
    indices.forEach((treeIndex, i) => mesh.setMatrixAt(i, matrices[treeIndex]));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return { kind, members, mesh };
  });

  /* ── 겨울 맨가지 (활엽수만) ── */
  const deciduousIndices = trees
    .map((tree, index) => (TREE_KINDS.find(kind => kind.id === tree.type)?.deciduous ? index : -1))
    .filter(index => index >= 0);
  const branchMesh = new THREE.InstancedMesh(
    createBareBranches(),
    createTownMaterial({ color: '#6e5d50', roughness: 0.95 }, { snow: 0.9 }),
    Math.max(1, deciduousIndices.length)
  );
  branchMesh.count = deciduousIndices.length;
  deciduousIndices.forEach((treeIndex, i) => branchMesh.setMatrixAt(i, matrices[treeIndex]));
  branchMesh.castShadow = true;
  branchMesh.visible = false;
  group.add(branchMesh);

  // 계절 바꾸기
  const color = new THREE.Color();
  function setSeason(season) {
    for (const { kind, members, mesh } of foliage) {
      const isBare = season === 'winter' && kind.deciduous;
      mesh.visible = !isBare && members.length > 0;
      if (isBare) continue;

      const seasonColor = PALETTE.trees[kind.palette][season];
      members.forEach((tree, i) => {
        // 배열이면 나무마다 하나씩 골라서 알록달록하게
        const base = Array.isArray(seasonColor)
          ? seasonColor[Math.floor(tree.colorSeed * seasonColor.length) % seasonColor.length]
          : seasonColor;
        color.set(base).offsetHSL(0, 0, (tree.shadeSeed - 0.5) * 0.07);
        mesh.setColorAt(i, color);
      });
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    branchMesh.visible = season === 'winter' && deciduousIndices.length > 0;
  }

  return { group, setSeason, count: trees.length };
}

/* ─────────────────────────────────────────────
 * 나무 모양 (바닥이 y = 0, 단위 m)
 *  - 데이터의 나무마다 0.8~1.25배 크기가 곱해진다
 * ───────────────────────────────────────────── */

const TRUNK_HEIGHT = 4.2; // 줄기 높이 (이 위로 잎이나 가지가 붙는다)

// 위치로 정해지는 0~1 난수 (같은 위치의 꼭짓점은 같은 값 → 덩어리에 틈이 생기지 않는다)
function hashPosition(x, y, z, seed) {
  const n = Math.sin(Math.round(x * 1000) * 12.9898 + Math.round(y * 1000) * 78.233 + Math.round(z * 1000) * 37.719 + seed * 4.581) * 43758.5453;
  return n - Math.floor(n);
}

/**
 * 잎 덩어리 하나: 정이십면체의 꼭짓점을 조금씩 들쭉날쭉하게 밀어서 울퉁불퉁하게 만든다
 * @param detail 0 = 면 20개(작은 덩어리), 1 = 면 80개(큰 덩어리)
 */
function clump(radius, x, y, z, { detail = 1, stretchY = 1, stretchXZ = 1, seed = 1 } = {}) {
  const geometry = new THREE.IcosahedronGeometry(radius, detail);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const px = position.getX(i);
    const py = position.getY(i);
    const pz = position.getZ(i);
    const bump = 1 + (hashPosition(px, py, pz, seed) - 0.5) * 0.38; // 반지름의 ±19%
    position.setXYZ(i, px * bump * stretchXZ, py * bump * stretchY, pz * bump * stretchXZ);
  }
  geometry.translate(x, y, z);
  geometry.computeVertexNormals();
  return geometry;
}

// 활엽수 (느티나무처럼 위가 넓은 꽃병 모양, 높이 약 10.5m)
function createRoundFoliage() {
  return mergeAll([
    clump(2.6, 0, 7.2, 0, { seed: 1 }),
    clump(2.0, 2.2, 6.6, 0.8, { detail: 0, seed: 2 }),
    clump(2.0, -2.0, 6.8, -0.9, { detail: 0, seed: 3 }),
    clump(1.7, 0.6, 6.3, -2.2, { detail: 0, seed: 4 }),
    clump(1.7, -0.8, 6.2, 2.1, { detail: 0, seed: 5 }),
    clump(1.6, -1.3, 8.6, 1.0, { detail: 0, seed: 6 }),
    clump(1.6, 1.4, 8.5, -1.0, { detail: 0, seed: 7 }),
    clump(1.5, 0.3, 9.2, 0.2, { detail: 0, seed: 8 }),
  ]);
}

// 침엽수 (소나무·메타세쿼이아처럼 길쭉한 원뿔, 높이 약 11.5m)
function createConeFoliage() {
  const tiers = [
    [2.3, 4.2, 4.3],
    [1.8, 3.6, 6.5],
    [1.3, 3.0, 8.5],
    [0.8, 2.4, 10.2],
  ].map(([radius, height, y], index) => {
    const cone = new THREE.ConeGeometry(radius, height, 7);
    const position = cone.attributes.position;
    for (let i = 0; i < position.count; i++) {
      const bump = 1 + (hashPosition(position.getX(i), position.getY(i), position.getZ(i), 20 + index) - 0.5) * 0.3;
      position.setX(i, position.getX(i) * bump);
      position.setZ(i, position.getZ(i) * bump);
    }
    cone.translate(0, y, 0);
    cone.computeVertexNormals();
    return cone;
  });
  return mergeAll(tiers);
}

// 벚나무 (옆으로 넓게 퍼지고 키가 낮다, 높이 약 8.5m)
function createCherryFoliage() {
  return mergeAll([
    clump(2.5, 0, 5.8, 0, { stretchXZ: 1.2, stretchY: 0.8, seed: 11 }),
    clump(1.8, 2.4, 5.3, 0.7, { detail: 0, seed: 12 }),
    clump(1.7, -2.3, 5.4, -0.6, { detail: 0, seed: 13 }),
    clump(1.6, 0.5, 5.2, -2.4, { detail: 0, seed: 14 }),
    clump(1.6, -0.5, 5.3, 2.3, { detail: 0, seed: 15 }),
    clump(1.6, 0.2, 6.9, 0.2, { detail: 0, seed: 16 }),
  ]);
}

// 은행나무 (위로 길쭉한 원뿔꼴, 높이 약 13m)
function createGinkgoFoliage() {
  return mergeAll([
    clump(2.0, 0, 6.2, 0, { stretchY: 1.3, seed: 31 }),
    clump(1.7, 0, 8.8, 0, { stretchY: 1.3, detail: 0, seed: 32 }),
    clump(1.2, 0, 11.2, 0, { stretchY: 1.3, detail: 0, seed: 33 }),
    clump(1.2, 0.9, 7.2, 0.5, { detail: 0, seed: 34 }),
    clump(1.2, -0.8, 7.6, -0.6, { detail: 0, seed: 35 }),
  ]);
}

/**
 * 가지 하나 (원기둥)를 base 에서 direction 쪽으로 length 만큼 뻗게 놓는다
 * @returns 가지 끝에서 60% 지점 (잔가지를 붙일 곳)
 */
function addBranch(list, base, direction, length, radiusTop, radiusBottom) {
  const branch = new THREE.CylinderGeometry(radiusTop, radiusBottom, length, 5);
  branch.translate(0, length / 2, 0);
  branch.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction));
  branch.translate(base.x, base.y, base.z);
  list.push(branch);
  return base.clone().addScaledVector(direction, length * 0.6);
}

// 기울기(tilt, 수직에서 벌어진 각도)와 방향(heading)으로 단위 벡터 만들기
function branchDirection(tilt, heading) {
  return new THREE.Vector3(Math.sin(tilt) * Math.cos(heading), Math.cos(tilt), Math.sin(tilt) * Math.sin(heading));
}

// 겨울 맨가지: 줄기 끝에서 굵은 가지 6개 + 가운데 가지 + 잔가지
function createBareBranches() {
  const branches = [];
  const top = new THREE.Vector3(0, TRUNK_HEIGHT - 0.4, 0);
  addBranch(branches, top, branchDirection(0.05, 0), 5.4, 0.035, 0.12);

  for (let i = 0; i < 6; i++) {
    const heading = (i / 6) * Math.PI * 2 + 0.3;
    const tilt = 0.42 + (i % 2) * 0.2;
    const length = 4.2 + (i % 3) * 0.5;
    const middle = addBranch(branches, top, branchDirection(tilt, heading), length, 0.04, 0.11);
    // 굵은 가지 중간에서 바깥쪽으로 갈라지는 잔가지
    addBranch(branches, middle, branchDirection(tilt + 0.35, heading + 0.5), 2.2, 0.02, 0.05);
  }
  return mergeAll(branches);
}
