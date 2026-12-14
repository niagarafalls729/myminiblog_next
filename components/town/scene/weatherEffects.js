/**
 * 날씨 효과: 구름 그림자(땅 위로 흘러간다), 비, 눈, 번개
 *
 * setWeather() 로 목표값을 주면 실제 효과는 몇 초에 걸쳐 부드럽게 바뀐다.
 * 비·눈 입자는 GPU(셰이더)에서 움직여서 수천 개여도 가볍다.
 */
import * as THREE from 'three';
import { clamp, createRandom, mergeAll } from './geometryHelpers';

const CLOUD_COUNT = 40;
const CLOUD_AREA = 1700; // 구름이 떠다니는 범위 (중심에서 ±)
const CLOUD_HEIGHT = 260; // 구름 높이(m). 가장 높은 아파트(약 180m)보다 위
const RAIN_COUNT = 7000;
const SNOW_COUNT = 9000; // 눈송이가 작아서 개수를 늘린다
const PRECIPITATION_HEIGHT = 260; // 비·눈이 내리는 높이

export function createWeatherEffects(scene) {
  const clouds = createClouds();
  const rain = createRain();
  const snow = createSnow();
  scene.add(clouds.group, rain.mesh, snow.mesh);

  // target: 바꾸고 싶은 값, current: 지금 화면에 보이는 값
  const target = { cloudCover: 0.2, darkness: 0, rain: 0, snow: 0, fog: 0, wind: 0.3, thunder: false };
  const current = { ...target };
  let flash = 0;
  let nextLightning = 2;

  function setWeather(next) {
    Object.assign(target, next);
  }

  function update(dt, elapsed, { center, viewDistance, viewportHeight, pixelRatio }) {
    // 날씨는 2~3초에 걸쳐 바뀐다
    const ease = 1 - Math.exp(-dt * 0.9);
    for (const key of ['cloudCover', 'darkness', 'rain', 'snow', 'fog', 'wind']) {
      current[key] += (target[key] - current[key]) * ease;
    }

    clouds.update(dt, current);
    rain.update(elapsed, current, center, viewDistance);
    snow.update(elapsed, current, center, viewDistance, viewportHeight, pixelRatio);

    // 번개: 몇 초마다 번쩍
    if (target.thunder) {
      nextLightning -= dt;
      if (nextLightning <= 0) {
        flash = 1;
        nextLightning = 4 + Math.random() * 9;
      }
    }
    flash = Math.max(0, flash - dt * 3.2);
    const flicker = flash > 0 ? flash * (0.55 + 0.45 * Math.abs(Math.sin(elapsed * 47))) : 0;

    return { flash: flicker, darkness: current.darkness, fog: current.fog, wind: current.wind };
  }

  return { setWeather, update };
}

/* ─────────────────────────────────────────────
 * 구름 그림자
 *  - 구름 자체는 화면에 그리지 않고(색·깊이를 쓰지 않음) 그림자만 땅에 드리운다
 *  - 실제 항공 사진처럼 구름 그림자가 동네 위를 천천히 지나간다
 * ───────────────────────────────────────────── */

function createCloudGeometry(random) {
  const puffs = [];
  const count = 6 + Math.floor(random() * 4);
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1) - 0.5; // -0.5 ~ 0.5 (구름 길이 방향 위치)
    const radius = 13 + random() * 9 - Math.abs(t) * 10;
    const geometry = new THREE.IcosahedronGeometry(radius, 2);
    geometry.translate(t * 70 + (random() - 0.5) * 8, (random() - 0.3) * 7, (random() - 0.5) * 22);
    puffs.push(geometry);
  }
  const merged = mergeAll(puffs);
  merged.scale(1, 0.72, 1); // 아래가 조금 납작한 구름
  return merged;
}

function createClouds() {
  const group = new THREE.Group();
  group.name = 'clouds';
  const random = createRandom(5);
  // colorWrite·depthWrite 를 끄면 화면에는 안 보이지만, 그림자 맵에는 그려져서 그림자만 생긴다
  const material = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const templates = Array.from({ length: 5 }, () => createCloudGeometry(random));
  const items = [];

  for (let i = 0; i < CLOUD_COUNT; i++) {
    const mesh = new THREE.Mesh(templates[i % templates.length], material);
    mesh.position.set((random() * 2 - 1) * CLOUD_AREA, CLOUD_HEIGHT + random() * 50, (random() * 2 - 1) * CLOUD_AREA * 0.85);
    mesh.rotation.y = (random() - 0.5) * 0.8;
    mesh.castShadow = true;
    items.push({
      mesh,
      baseScale: 1.6 + random() * 1.2, // 실제 구름처럼 수백 m 크기
      order: i / CLOUD_COUNT, // 구름 양이 적으면 order 가 작은 구름만 보인다
      speed: 0.7 + random() * 0.6,
      presence: 0,
    });
    group.add(mesh);
  }

  function update(dt, weather) {
    const drift = (2 + weather.wind * 9) * dt;

    for (const item of items) {
      const wanted = item.order < weather.cloudCover ? 1 : 0;
      item.presence += (wanted - item.presence) * (1 - Math.exp(-dt * 0.8));
      const scale = item.baseScale * item.presence;
      item.mesh.visible = item.presence > 0.02;
      item.mesh.scale.set(scale, scale, scale);

      // 바람 따라 동쪽으로 흘러가고, 끝까지 가면 반대편에서 다시 나온다
      item.mesh.position.x += drift * item.speed;
      if (item.mesh.position.x > CLOUD_AREA) item.mesh.position.x -= CLOUD_AREA * 2;
    }
  }

  return { group, update };
}

/* ─────────────────────────────────────────────
 * 비: 짧은 선 수천 개. 카메라가 보는 곳 주변 상자 안에서만 내린다
 * ───────────────────────────────────────────── */

function createRain() {
  const random = createRandom(21);
  const positions = new Float32Array(RAIN_COUNT * 2 * 3);
  const ends = new Float32Array(RAIN_COUNT * 2);
  for (let i = 0; i < RAIN_COUNT; i++) {
    const x = random();
    const y = random() * PRECIPITATION_HEIGHT;
    const z = random();
    positions.set([x, y, z, x, y, z], i * 6);
    ends[i * 2] = 0; // 빗줄기 아래 끝
    ends[i * 2 + 1] = 1; // 빗줄기 위 끝
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aEnd', new THREE.BufferAttribute(ends, 1));

  const uniforms = {
    uTime: { value: 0 },
    uCenter: { value: new THREE.Vector3() },
    uBox: { value: 700 },
    uHeight: { value: PRECIPITATION_HEIGHT },
    uSpeed: { value: 70 },
    uLength: { value: 7 },
    uWind: { value: new THREE.Vector2(6, 0) },
    uOpacity: { value: 0 },
    uColor: { value: new THREE.Color('#d6e6ff') },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uCenter;
      uniform float uBox;
      uniform float uHeight;
      uniform float uSpeed;
      uniform float uLength;
      uniform vec2 uWind;
      attribute float aEnd;
      varying float vEnd;

      void main() {
        vec3 p = position;
        // 아래로 떨어지다가 바닥에 닿으면 다시 위에서
        p.y = mod(p.y - uTime * uSpeed, uHeight);
        // 가로 위치(0~1)를 상자 크기로 늘리고, 바람에 밀리게. 상자를 벗어나면 반대편으로
        vec2 xz = p.xz * uBox + uWind * uTime;
        xz = mod(xz - uCenter.xz + uBox * 0.5, uBox) - uBox * 0.5 + uCenter.xz;
        vec3 world = vec3(xz.x, p.y, xz.y);
        // 빗줄기 꼬리: 떨어지는 반대 방향으로
        world += aEnd * normalize(vec3(-uWind.x / uSpeed, 1.0, -uWind.y / uSpeed)) * uLength;
        vEnd = aEnd;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vEnd;

      void main() {
        gl_FragColor = vec4(uColor, uOpacity * (0.25 + 0.75 * vEnd));
      }
    `,
  });

  const mesh = new THREE.LineSegments(geometry, material);
  mesh.frustumCulled = false;
  mesh.visible = false;

  function update(elapsed, weather, center, viewDistance) {
    uniforms.uOpacity.value = clamp(weather.rain, 0, 1) * 0.6;
    mesh.visible = uniforms.uOpacity.value > 0.01;
    if (!mesh.visible) return;
    uniforms.uTime.value = elapsed;
    uniforms.uCenter.value.copy(center);
    uniforms.uBox.value = clamp(viewDistance * 0.9, 260, 1300);
    uniforms.uWind.value.set(3 + weather.wind * 14, 1);
    // 비가 약하면 일부만 그린다
    geometry.setDrawRange(0, Math.floor(RAIN_COUNT * 2 * clamp(0.25 + weather.rain, 0, 1)));
  }

  return { mesh, update };
}

/* ─────────────────────────────────────────────
 * 눈: 동그란 점 수천 개가 살랑살랑 내려온다
 * ───────────────────────────────────────────── */

function createSnow() {
  const random = createRandom(33);
  const positions = new Float32Array(SNOW_COUNT * 3);
  const seeds = new Float32Array(SNOW_COUNT);
  for (let i = 0; i < SNOW_COUNT; i++) {
    positions.set([random(), random() * PRECIPITATION_HEIGHT, random()], i * 3);
    seeds[i] = random();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

  const uniforms = {
    uTime: { value: 0 },
    uCenter: { value: new THREE.Vector3() },
    uBox: { value: 700 },
    uHeight: { value: PRECIPITATION_HEIGHT },
    uSpeed: { value: 6 },
    uWind: { value: new THREE.Vector2(2, 0) },
    uSize: { value: 0.7 }, // 눈송이 크기(m). 실제보다는 크지만 멀리서도 보일 만큼만
    uScale: { value: 800 }, // 화면 높이에 따른 원근 배율
    uOpacity: { value: 0 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uCenter;
      uniform float uBox;
      uniform float uHeight;
      uniform float uSpeed;
      uniform vec2 uWind;
      uniform float uSize;
      uniform float uScale;
      attribute float aSeed;

      void main() {
        vec3 p = position;
        p.y = mod(p.y - uTime * uSpeed * (0.7 + aSeed * 0.6), uHeight);
        vec2 xz = p.xz * uBox + uWind * uTime;
        // 좌우로 살랑살랑
        xz += vec2(sin(uTime * 0.9 + aSeed * 40.0), cos(uTime * 0.7 + aSeed * 25.0)) * 3.0;
        xz = mod(xz - uCenter.xz + uBox * 0.5, uBox) - uBox * 0.5 + uCenter.xz;
        vec4 viewPosition = viewMatrix * vec4(xz.x, p.y, xz.y, 1.0);
        gl_PointSize = clamp(uSize * (0.6 + aSeed * 0.8) * uScale / -viewPosition.z, 1.2, 9.0);
        gl_Position = projectionMatrix * viewPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;

      void main() {
        float distanceFromCenter = length(gl_PointCoord - 0.5);
        float alpha = smoothstep(0.5, 0.15, distanceFromCenter);
        gl_FragColor = vec4(1.0, 1.0, 1.0, alpha * uOpacity);
      }
    `,
  });

  const mesh = new THREE.Points(geometry, material);
  mesh.frustumCulled = false;
  mesh.visible = false;

  function update(elapsed, weather, center, viewDistance, viewportHeight, pixelRatio) {
    uniforms.uOpacity.value = clamp(weather.snow, 0, 1) * 0.85;
    mesh.visible = uniforms.uOpacity.value > 0.01;
    if (!mesh.visible) return;
    uniforms.uTime.value = elapsed;
    uniforms.uCenter.value.copy(center);
    uniforms.uBox.value = clamp(viewDistance * 0.9, 260, 1300);
    uniforms.uWind.value.set(1 + weather.wind * 6, 0.5);
    // 화각 30도 기준: 화면 높이(px) / (2 · tan(15°))
    uniforms.uScale.value = (viewportHeight * pixelRatio) / (2 * Math.tan((15 * Math.PI) / 180));
    geometry.setDrawRange(0, Math.floor(SNOW_COUNT * clamp(0.3 + weather.snow, 0, 1)));
  }

  return { mesh, update };
}
