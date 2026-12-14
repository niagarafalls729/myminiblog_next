/**
 * 걸어 다니는 사람들
 *  - 실제 사람 비율 (키 약 1.7m, 멀리서도 보이도록 SCALE.person 배만큼 키운다)
 *  - 인도·공원 길을 따라 걷다가 교차로에서 길을 고른다 (가끔은 길을 건넌다)
 *  - 걸을 때 다리를 앞뒤로 흔들고 몸이 살짝 오르내린다
 *  - 비 오면 우산, 겨울엔 어두운 패딩과 털모자
 *  - "나" 한 명은 시청 근처를 산책한다 (머리 위 표시, 카메라로 따라갈 수 있다)
 */
import * as THREE from 'three';
import { LAYER, PALETTE, SCALE } from './config';
import { clamp, createPath, createRandom, lerpAngle, mergeAll, offsetPolyline, pick, samplePath, toPoints } from './geometryHelpers';

const HAIR_COLORS = ['#1f1b1a', '#2a221e', '#1b1b20', '#3b2d25', '#4a3a30', '#24222b'];
const PANTS_COLORS = ['#25282e', '#2f3a52', '#1d1f23', '#4b4f57', '#b8a78c', '#3a3d44', '#5a6170'];
// "나": 눈에 띄는 주황 아웃도어 재킷 + 남색 털모자
const ME_STYLE = { clothes: '#d9592b', pants: '#25282e', hat: '#1f2a44', skin: '#f1d3b8', hair: '#2a2420' };
const ME_WANDER_RADIUS = 230; // "나"는 시청에서 이 거리 안을 주로 걷는다
const UP = new THREE.Vector3(0, 1, 0);
const FORWARD = new THREE.Vector3(1, 0, 0);
const SIDEWAYS = new THREE.Vector3(0, 0, 1);

// 걷는 모습 (배율 적용 후 m)
const HIP_HEIGHT = 0.86 * SCALE.person; // 다리가 붙은 높이 (여기를 중심으로 다리를 흔든다)
const LEG_SPACING = 0.09 * SCALE.person; // 몸 가운데에서 다리까지 거리
const STRIDE_LENGTH = 1.45 * SCALE.person; // 왼발·오른발 한 번씩 내딛는 거리
const LEG_SWING = 0.42; // 다리를 앞뒤로 흔드는 최대 각도(rad)
const WALK_BOB = 0.035 * SCALE.person; // 한 걸음마다 몸이 오르내리는 높이
const WALK_SWAY = 0.025; // 걸을 때 몸이 좌우로 기우는 각도(rad)

// 나타날 때 0 → 1 로 부드럽게 커진다 (튕기지 않게)
function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

/* ─────────────────────────────────────────────
 * 걷는 길 그래프
 * ───────────────────────────────────────────── */

function buildWalkNetwork(data) {
  const nodes = data.walk.nodes.map(([x, z, cut]) => ({ x, z, cut: Boolean(cut), edges: [] }));
  const edges = [];
  data.walk.edges.forEach(edge => {
    const points = toPoints(edge.p);
    if (points.length < 2 || edge.a === edge.b) return;
    const item = {
      a: edge.a,
      b: edge.b,
      kind: edge.k,
      offset: edge.off, // 0 보다 크면 "차도 양옆 인도" (선은 차도 한가운데)
      width: edge.w,
      points,
      length: createPath(points).length,
      paths: new Map(),
    };
    edges.push(item);
    nodes[edge.a].edges.push(item);
    nodes[edge.b].edges.push(item);
  });
  return { nodes, edges };
}

/**
 * 실제로 걷는 선. direction: 1 이면 a → b, -1 이면 b → a
 * side: 진행 방향 기준 오른쪽(+1) / 왼쪽(-1). 인도라면 차도 오른쪽 인도 / 왼쪽 인도
 */
function getWalkPath(edge, direction, side) {
  const key = direction * 10 + side;
  if (!edge.paths.has(key)) {
    const line = direction === 1 ? edge.points : [...edge.points].reverse();
    const lateral = edge.offset > 0 ? edge.offset : Math.min(0.8, edge.width / 4);
    edge.paths.set(key, createPath(offsetPolyline(line, lateral * side)));
  }
  return edge.paths.get(key);
}

/* ─────────────────────────────────────────────
 * 꼬마 사람 모양 (모델 좌표: +x 가 얼굴 쪽, 발바닥이 y = 0)
 * ───────────────────────────────────────────── */

function at(geometry, x, y, z) {
  geometry.translate(x, y, z);
  return geometry;
}

// 사람은 화면에서 아주 작게 보이므로 둥근 부분의 조각 수를 적게 한다 (범위가 넓어져 사람이 많아졌다)
function createPersonGeometries() {
  // 다리 하나: 엉덩이(y = 0)에서 아래로 늘어진 모양. 매 프레임 엉덩이를 중심으로 흔든다
  const leg = new THREE.CapsuleGeometry(0.065, 0.72, 2, 5);
  leg.translate(0, -0.425, 0);

  // 몸통(앞뒤로 얇고 옆으로 넓게) + 양팔
  const torso = new THREE.CapsuleGeometry(0.165, 0.42, 2, 8);
  torso.scale(0.72, 1, 1.12);

  const parts = {
    leg,
    body: mergeAll([
      at(torso, 0, 1.13, 0),
      at(new THREE.CapsuleGeometry(0.048, 0.52, 2, 5), 0, 1.13, 0.215),
      at(new THREE.CapsuleGeometry(0.048, 0.52, 2, 5), 0, 1.13, -0.215),
    ]),
    head: at(new THREE.SphereGeometry(0.105, 8, 6), 0.01, 1.615, 0),
    hair: at(new THREE.SphereGeometry(0.112, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.55), -0.012, 1.63, 0),
    hat: at(new THREE.SphereGeometry(0.118, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.5), -0.005, 1.645, 0), // 털모자
    umbrella: mergeAll([
      at(new THREE.SphereGeometry(0.55, 10, 4, 0, Math.PI * 2, 0, Math.PI * 0.42).scale(1, 0.55, 1), 0.08, 1.8, 0),
      at(new THREE.CylinderGeometry(0.012, 0.012, 1.08, 6), 0.08, 1.54, 0),
    ]),
  };
  for (const geometry of Object.values(parts)) geometry.scale(SCALE.person, SCALE.person, SCALE.person);
  return parts;
}

// "나" 머리 위에 떠 있는 표시 (아래를 가리키는 역삼각뿔, 지도 앱의 위치 표시처럼)
function createMarkerGeometry() {
  const geometry = new THREE.ConeGeometry(0.32, 0.8, 4);
  geometry.rotateX(Math.PI); // 뾰족한 쪽이 아래로
  return geometry;
}

/* ─────────────────────────────────────────────
 * 보행자 시뮬레이션
 * ───────────────────────────────────────────── */

export function createPedestrians(data, { maxPeople }) {
  const random = createRandom(77);
  const network = buildWalkNetwork(data);
  const group = new THREE.Group();
  group.name = 'pedestrians';

  const spawnEdges = network.edges.filter(edge => edge.length > 6);
  const spawnWeights = spawnEdges.map(edge => edge.length * (edge.offset > 0 ? 1 : 1.3));
  const meSpawnEdges = spawnEdges.filter(edge => {
    const middle = edge.points[Math.floor(edge.points.length / 2)];
    return Math.hypot(middle.x, middle.z) < 120;
  });

  /* ── 모양 ── */
  const geometries = createPersonGeometries();
  const capacity = maxPeople + 1;
  const personMaterial = parameters => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8, ...parameters });
  const meshes = {
    legLeft: new THREE.InstancedMesh(geometries.leg, personMaterial(), capacity),
    legRight: new THREE.InstancedMesh(geometries.leg, personMaterial(), capacity),
    body: new THREE.InstancedMesh(geometries.body, personMaterial(), capacity),
    head: new THREE.InstancedMesh(geometries.head, personMaterial({ roughness: 0.65 }), capacity),
    hair: new THREE.InstancedMesh(geometries.hair, personMaterial(), capacity),
    hat: new THREE.InstancedMesh(geometries.hat, personMaterial({ roughness: 0.95 }), capacity),
    umbrella: new THREE.InstancedMesh(geometries.umbrella, personMaterial({ roughness: 0.5, side: THREE.DoubleSide }), capacity),
  };
  for (const mesh of Object.values(meshes)) {
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    group.add(mesh);
  }

  const marker = new THREE.Mesh(createMarkerGeometry(), new THREE.MeshBasicMaterial({ color: '#ff6a3d', toneMapped: false }));
  marker.visible = false;
  group.add(marker);

  /* ── 상태 ── */
  let people = [];
  let target = 0;
  let spawnBudget = 0;
  let conditions = { rain: 0, snow: 0, winter: false };

  function createPerson({ edge, direction, side, s, isMe = false }) {
    const path = getWalkPath(edge, direction, side);
    const sample = samplePath(path, s, {});
    return {
      edge,
      direction,
      side,
      path,
      s,
      connector: null,
      connectorS: 0,
      crossing: false,
      x: sample.x,
      z: sample.z,
      y: edge.offset > 0 ? LAYER.sidewalk : LAYER.footway,
      yaw: Math.atan2(-sample.dirZ, sample.dirX),
      speed: isMe ? 1.25 : 0.95 + random() * 0.55,
      phase: random() * Math.PI * 2,
      age: 0,
      isMe,
      removed: false,
      clothes: new THREE.Color(isMe ? ME_STYLE.clothes : pick(PALETTE.clothes, random)),
      clothesWinter: new THREE.Color(isMe ? ME_STYLE.clothes : pick(PALETTE.clothesWinter, random)),
      pants: new THREE.Color(isMe ? ME_STYLE.pants : pick(PANTS_COLORS, random)),
      skin: new THREE.Color(isMe ? ME_STYLE.skin : pick(PALETTE.skin, random)),
      hair: new THREE.Color(isMe ? ME_STYLE.hair : pick(HAIR_COLORS, random)),
      hatColor: new THREE.Color(isMe ? ME_STYLE.hat : pick(PALETTE.hats, random)),
      umbrellaColor: new THREE.Color(pick(PALETTE.umbrellas, random)),
      hatSeed: isMe ? 0 : random(),
      umbrellaSeed: random(),
    };
  }

  function spawnRandom() {
    if (spawnEdges.length === 0 || people.length >= maxPeople) return;
    const edge = pickWeighted(spawnEdges, spawnWeights, random);
    const direction = random() < 0.5 ? 1 : -1;
    const side = random() < 0.5 ? 1 : -1;
    people.push(createPerson({ edge, direction, side, s: random() * edge.length }));
  }

  // "나"는 시청 근처에서 시작
  const meEdge = meSpawnEdges.length > 0 ? pick(meSpawnEdges, random) : spawnEdges[0];
  const me = meEdge ? createPerson({ edge: meEdge, direction: 1, side: 1, s: meEdge.length * 0.3, isMe: true }) : null;
  if (me) people.push(me);

  /* ── 교차로에서 다음 길 고르기 ── */
  function chooseNextEdge(person, node, nodeIndex) {
    const options = node.edges.filter(edge => edge !== person.edge);
    if (options.length === 0) return person.edge; // 막다른 길: 되돌아간다

    const end = person.path.points[person.path.points.length - 1];
    const before = person.path.points[Math.max(0, person.path.points.length - 2)];
    const heading = { x: end.x - before.x, z: end.z - before.z };
    const headingLength = Math.hypot(heading.x, heading.z) || 1;

    const weights = options.map(edge => {
      const farNode = network.nodes[edge.a === nodeIndex ? edge.b : edge.a];
      const direction = { x: farNode.x - node.x, z: farNode.z - node.z };
      const length = Math.hypot(direction.x, direction.z) || 1;
      const straightness = (heading.x * direction.x + heading.z * direction.z) / (headingLength * length);
      let weight = 0.5 + Math.max(0, straightness);
      if (farNode.cut) weight *= person.isMe ? 0 : 0.6;
      // "나"는 시청에서 너무 멀어지면 시청 쪽 길을 고른다
      if (person.isMe && Math.hypot(node.x, node.z) > ME_WANDER_RADIUS) {
        weight *= Math.hypot(farNode.x, farNode.z) < Math.hypot(node.x, node.z) ? 4 : 0.3;
      }
      return weight + 0.01;
    });
    return pickWeighted(options, weights, random);
  }

  function arriveAtNode(person, overflow) {
    const nodeIndex = person.direction === 1 ? person.edge.b : person.edge.a;
    const node = network.nodes[nodeIndex];

    // 디오라마 가장자리에 닿았거나 사람이 너무 많으면 사라진다 ("나"는 빼고)
    if (!person.isMe && (node.cut || (people.length > target * 1.1 && random() < 0.4))) {
      person.removed = true;
      return;
    }

    const next = chooseNextEdge(person, node, nodeIndex);
    const direction = next.a === nodeIndex ? 1 : -1;
    const end = person.path.points[person.path.points.length - 1];

    // 양쪽 인도 중 가까운 쪽으로 (가끔은 길 건너편으로 건너간다)
    const rightPath = getWalkPath(next, direction, 1);
    const leftPath = getWalkPath(next, direction, -1);
    const rightGap = Math.hypot(rightPath.points[0].x - end.x, rightPath.points[0].z - end.z);
    const leftGap = Math.hypot(leftPath.points[0].x - end.x, leftPath.points[0].z - end.z);
    let side = rightGap <= leftGap ? 1 : -1;
    if (random() < 0.15) side = -side;
    const path = side === 1 ? rightPath : leftPath;
    const start = path.points[0];

    person.edge = next;
    person.direction = direction;
    person.side = side;
    person.path = path;
    person.s = 0;

    const gap = Math.hypot(start.x - end.x, start.z - end.z);
    if (gap > 0.3) {
      person.connector = createPath([end, start]);
      person.connectorS = overflow;
      person.crossing = gap > 3; // 차도를 건너는 중
    } else {
      person.s = overflow;
    }
  }

  function movePerson(person, dt) {
    const distance = person.speed * dt;
    person.phase += (distance / STRIDE_LENGTH) * Math.PI * 2; // 한 보폭 = 한 바퀴
    person.age += dt;

    if (person.connector) {
      person.connectorS += distance;
      if (person.connectorS >= person.connector.length) {
        person.s = person.connectorS - person.connector.length;
        person.connector = null;
        person.crossing = false;
      }
      return;
    }
    person.s += distance;
    if (person.s >= person.path.length) arriveAtNode(person, person.s - person.path.length);
  }

  /* ── 그리기 ── */
  const pose = { x: 0, z: 0, dirX: 1, dirZ: 0 };
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const yawQuaternion = new THREE.Quaternion();
  const rollQuaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const legMatrix = new THREE.Matrix4();
  const legOffset = new THREE.Matrix4();
  const legRotation = new THREE.Matrix4();

  // 다리 하나의 행렬 = 사람 행렬 × (엉덩이 위치로 옮기기) × (앞뒤로 흔들기)
  function composeLegMatrix(personMatrix, side, swingAngle) {
    legOffset.makeTranslation(0, HIP_HEIGHT, side * LEG_SPACING);
    legRotation.makeRotationAxis(SIDEWAYS, swingAngle);
    return legMatrix.copy(personMatrix).multiply(legOffset).multiply(legRotation);
  }

  function render(dt, elapsed) {
    let hatCount = 0;
    let umbrellaCount = 0;
    const raining = conditions.rain > 0.15;
    const snowing = conditions.snow > 0.15;

    people.forEach((person, index) => {
      if (person.connector) samplePath(person.connector, person.connectorS, pose);
      else samplePath(person.path, person.s, pose);
      person.x = pose.x;
      person.z = pose.z;

      // 서 있는 높이: 인도 / 산책로 / 길 건너는 중(차도)
      const groundY = person.crossing ? LAYER.road + 0.02 : person.edge.offset > 0 ? LAYER.sidewalk : LAYER.footway;
      person.y += (groundY - person.y) * (1 - Math.exp(-dt * 10));
      if (Math.abs(pose.dirX) + Math.abs(pose.dirZ) > 0.01) {
        person.yaw = lerpAngle(person.yaw, Math.atan2(-pose.dirZ, pose.dirX), 1 - Math.exp(-dt * 8));
      }

      const bob = Math.abs(Math.sin(person.phase)) * WALK_BOB;
      const roll = Math.sin(person.phase) * WALK_SWAY;
      const pop = easeOutCubic(Math.min(1, person.age / 0.35));
      yawQuaternion.setFromAxisAngle(UP, person.yaw);
      rollQuaternion.setFromAxisAngle(FORWARD, roll);
      quaternion.multiplyQuaternions(yawQuaternion, rollQuaternion);
      position.set(person.x, person.y + bob, person.z);
      scale.set(pop, pop, pop);
      matrix.compose(position, quaternion, scale);

      // 왼다리와 오른다리는 반대로 흔든다
      const swing = Math.sin(person.phase) * LEG_SWING;
      meshes.legLeft.setMatrixAt(index, composeLegMatrix(matrix, -1, swing));
      meshes.legRight.setMatrixAt(index, composeLegMatrix(matrix, 1, -swing));
      meshes.legLeft.setColorAt(index, person.pants);
      meshes.legRight.setColorAt(index, person.pants);

      meshes.body.setMatrixAt(index, matrix);
      meshes.head.setMatrixAt(index, matrix);
      meshes.hair.setMatrixAt(index, matrix);
      meshes.body.setColorAt(index, conditions.winter ? person.clothesWinter : person.clothes);
      meshes.head.setColorAt(index, person.skin);
      meshes.hair.setColorAt(index, person.hair);

      const wearsHat = person.isMe || (conditions.winter && person.hatSeed < 0.55);
      if (wearsHat) {
        meshes.hat.setMatrixAt(hatCount, matrix);
        meshes.hat.setColorAt(hatCount, person.hatColor);
        hatCount++;
      }
      const holdsUmbrella = (raining && person.umbrellaSeed < 0.88) || (snowing && person.umbrellaSeed < 0.3);
      if (holdsUmbrella) {
        meshes.umbrella.setMatrixAt(umbrellaCount, matrix);
        meshes.umbrella.setColorAt(umbrellaCount, person.umbrellaColor);
        umbrellaCount++;
      }
    });

    for (const [name, mesh] of Object.entries(meshes)) {
      mesh.count = name === 'hat' ? hatCount : name === 'umbrella' ? umbrellaCount : people.length;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }

    // "나" 머리 위 표시: 천천히 돌면서 살짝 오르내린다
    marker.visible = Boolean(me);
    if (me) {
      marker.position.set(me.x, me.y + 3.4 + Math.sin(elapsed * 2.4) * 0.15, me.z);
      marker.rotation.y = elapsed * 1.5;
    }
  }

  /* ── 밖에서 부르는 함수 ── */

  function setDensity(density) {
    target = Math.round(maxPeople * clamp(density, 0.02, 1));
  }

  function setConditions(next) {
    conditions = { ...conditions, ...next };
  }

  /**
   * @param {number} dt 지난 프레임부터 흐른 시간(초)
   * @param {number} elapsed 시작부터 흐른 시간(초)
   */
  function update(dt, elapsed) {
    for (const person of people) movePerson(person, dt);
    people = people.filter(person => !person.removed);

    // 모자라면 조금씩 나타난다 (많이 모자라면 빠르게)
    const missing = target - people.length;
    if (missing > 0) {
      spawnBudget = Math.min(spawnBudget + dt * (1 + missing * 0.08), 20);
      while (spawnBudget >= 1) {
        spawnBudget -= 1;
        spawnRandom();
      }
    } else {
      spawnBudget = 0;
    }

    render(dt, elapsed);
  }

  function populate(density) {
    setDensity(density);
    let guard = target * 2;
    while (people.length < target && guard-- > 0) spawnRandom();
  }

  // "나"의 위치 (이름표, 카메라 따라가기에 쓴다)
  function getMePosition(out) {
    if (!me) return null;
    return out.set(me.x, me.y, me.z);
  }

  return { group, update, setDensity, setConditions, populate, getMePosition, getCount: () => people.length };
}

function pickWeighted(items, weights, random) {
  let total = 0;
  for (const weight of weights) total += weight;
  let r = random() * total;
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}
