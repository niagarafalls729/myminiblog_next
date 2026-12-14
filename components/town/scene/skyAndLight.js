/**
 * 하늘과 빛
 *  - 안양의 실제 해 위치(날짜·시각) → 그림자 방향과 길이가 진짜처럼 바뀐다
 *  - 해 높이에 따라 낮 → 노을 → 밤 하늘색, 날씨가 흐리면 회색빛으로
 *  - 밤에는 달빛(푸른빛)으로 바뀐다
 */
import * as THREE from 'three';
import { clamp, lerp, smoothstep } from './geometryHelpers';

const RAD = Math.PI / 180;

/* ─────────────────────────────────────────────
 * 해 위치 계산
 * SunCalc(https://github.com/mourner/suncalc, BSD-2-Clause)의 천문 공식을 필요한 부분만 옮겼다.
 * ───────────────────────────────────────────── */

const DAY_MS = 86400000;
const J1970 = 2440588;
const J2000 = 2451545;
const OBLIQUITY = RAD * 23.4397; // 지구 자전축 기울기

const toDays = date => date.valueOf() / DAY_MS - 0.5 + J1970 - J2000;

function getSunCoordinates(days) {
  const meanAnomaly = RAD * (357.5291 + 0.98560028 * days);
  const center = RAD * (1.9148 * Math.sin(meanAnomaly) + 0.02 * Math.sin(2 * meanAnomaly) + 0.0003 * Math.sin(3 * meanAnomaly));
  const eclipticLongitude = meanAnomaly + center + RAD * 102.9372 + Math.PI;
  return {
    declination: Math.asin(Math.sin(OBLIQUITY) * Math.sin(eclipticLongitude)),
    rightAscension: Math.atan2(Math.sin(eclipticLongitude) * Math.cos(OBLIQUITY), Math.cos(eclipticLongitude)),
  };
}

/**
 * @returns {{ altitude: number, azimuth: number }} 라디안.
 *   altitude: 지평선 위 높이, azimuth: 남쪽 0 에서 서쪽으로 + (SunCalc 규칙)
 */
export function getSunPosition(date, lat, lon) {
  const days = toDays(date);
  const latitude = RAD * lat;
  const sun = getSunCoordinates(days);
  const hourAngle = RAD * (280.16 + 360.9856235 * days) + RAD * lon - sun.rightAscension;
  return {
    altitude: Math.asin(
      Math.sin(latitude) * Math.sin(sun.declination) + Math.cos(latitude) * Math.cos(sun.declination) * Math.cos(hourAngle)
    ),
    azimuth: Math.atan2(
      Math.sin(hourAngle),
      Math.cos(hourAngle) * Math.sin(latitude) - Math.tan(sun.declination) * Math.cos(latitude)
    ),
  };
}

// 해 위치 → 디오라마 좌표의 방향 벡터 (x 동쪽 +, z 남쪽 +)
function directionFromSky(altitude, azimuth, out) {
  return out.set(-Math.sin(azimuth) * Math.cos(altitude), Math.sin(altitude), Math.cos(azimuth) * Math.cos(altitude)).normalize();
}

/* ─────────────────────────────────────────────
 * 하늘색 (해 높이별 기준 색, 사이는 섞는다)
 * ───────────────────────────────────────────── */

const SKY_KEYS = [
  { altitude: -18, top: '#090f1d', bottom: '#18202f' },
  { altitude: -9, top: '#121a33', bottom: '#363b55' },
  { altitude: -3, top: '#283761', bottom: '#a8786f' },
  { altitude: 1, top: '#4c6b9e', bottom: '#e3a07c' },
  { altitude: 8, top: '#6593c8', bottom: '#e8d2b6' },
  { altitude: 22, top: '#5b8fc8', bottom: '#cddbe6' }, // 한낮: 지평선 쪽이 뿌옇다
].map(key => ({ ...key, top: new THREE.Color(key.top), bottom: new THREE.Color(key.bottom) }));

// 흐린 날 하늘 (낮 / 밤)
const OVERCAST = {
  dayTop: new THREE.Color('#a3b2c5'),
  dayBottom: new THREE.Color('#dfe5ec'),
  nightTop: new THREE.Color('#1b2131'),
  nightBottom: new THREE.Color('#363e54'),
};

function sampleSky(altitudeDeg, outTop, outBottom) {
  const keys = SKY_KEYS;
  if (altitudeDeg <= keys[0].altitude) {
    outTop.copy(keys[0].top);
    outBottom.copy(keys[0].bottom);
    return;
  }
  for (let i = 1; i < keys.length; i++) {
    if (altitudeDeg <= keys[i].altitude) {
      const t = (altitudeDeg - keys[i - 1].altitude) / (keys[i].altitude - keys[i - 1].altitude);
      outTop.copy(keys[i - 1].top).lerp(keys[i].top, t);
      outBottom.copy(keys[i - 1].bottom).lerp(keys[i].bottom, t);
      return;
    }
  }
  outTop.copy(keys[keys.length - 1].top);
  outBottom.copy(keys[keys.length - 1].bottom);
}

/* ─────────────────────────────────────────────
 * 조명
 * ───────────────────────────────────────────── */

export function createSkyAndLight(scene, { lat, lon, shadowMapSize = 4096 }) {
  const hemisphere = new THREE.HemisphereLight('#e2e7eb', '#a59d8c', 1);
  const ambient = new THREE.AmbientLight('#ffffff', 0.1);

  const sun = new THREE.DirectionalLight('#fff3e0', 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(shadowMapSize, shadowMapSize);
  sun.shadow.camera.near = 100;
  sun.shadow.camera.far = 6400;
  sun.shadow.bias = -0.0003;
  scene.add(hemisphere, ambient, sun, sun.target);

  // 밤에는 같은 조명을 달빛으로 쓴다 (남동쪽 높은 곳)
  const moonDirection = directionFromSky(55 * RAD, -40 * RAD, new THREE.Vector3());

  const sunDirection = new THREE.Vector3();
  const lightDirection = new THREE.Vector3();
  const skyTop = new THREE.Color();
  const skyBottom = new THREE.Color();
  const grayTop = new THREE.Color();
  const grayBottom = new THREE.Color();
  const sunColorLow = new THREE.Color('#ffb070');
  const sunColorHigh = new THREE.Color('#fff3e0');
  const moonColor = new THREE.Color('#a9b8ff');
  const hemiSkyDay = new THREE.Color('#e2e7eb');
  const hemiSkyNight = new THREE.Color('#4a5784');
  const hemiGroundDay = new THREE.Color('#a59d8c');
  const hemiGroundNight = new THREE.Color('#23283a');
  const flashColor = new THREE.Color('#eef2ff');

  /**
   * @param {object} params
   * @param {Date} params.date 해 위치를 계산할 시각
   * @param {number} params.cloudiness 0(맑음) ~ 1(아주 흐림)
   * @param {number} params.flash 번개 번쩍임 0 ~ 1
   * @param {THREE.Vector3} params.target 카메라가 보는 곳 (그림자 범위 중심)
   * @param {number} params.viewDistance 카메라 거리 (멀수록 그림자 범위를 넓힌다)
   */
  function update({ date, cloudiness, flash, target, viewDistance }) {
    const position = getSunPosition(date, lat, lon);
    const altitudeDeg = position.altitude / RAD;
    directionFromSky(position.altitude, position.azimuth, sunDirection);

    // ── 해 / 달 ──
    const sunStrength = smoothstep(-1.5, 9, altitudeDeg);
    const moonStrength = smoothstep(-2, -10, altitudeDeg);
    if (altitudeDeg > -2) {
      lightDirection.copy(sunDirection);
      if (lightDirection.y < 0.05) lightDirection.y = 0.05; // 해가 지평선에 걸려도 그림자가 너무 길어지지 않게
      lightDirection.normalize();
      sun.color.copy(sunColorLow).lerp(sunColorHigh, smoothstep(0, 25, altitudeDeg));
      sun.intensity = 3.1 * sunStrength * (1 - 0.72 * cloudiness);
    } else {
      lightDirection.copy(moonDirection);
      sun.color.copy(moonColor);
      sun.intensity = 0.55 * moonStrength * (1 - 0.6 * cloudiness);
    }

    sun.target.position.copy(target);
    sun.position.copy(target).addScaledVector(lightDirection, 2800);

    // 그림자 범위: 가까이 볼수록 좁고 선명하게
    const half = clamp(viewDistance * 0.75, 140, 1500);
    const shadowCamera = sun.shadow.camera;
    if (Math.abs(shadowCamera.right - half) > 1) {
      shadowCamera.left = -half;
      shadowCamera.right = half;
      shadowCamera.top = half;
      shadowCamera.bottom = -half;
      shadowCamera.updateProjectionMatrix();
    }
    sun.shadow.normalBias = ((half * 2) / sun.shadow.mapSize.x) * 1.3;

    // ── 은은한 하늘빛 ──
    const daylight = smoothstep(-8, 6, altitudeDeg);
    hemisphere.color.copy(hemiSkyNight).lerp(hemiSkyDay, daylight);
    hemisphere.groundColor.copy(hemiGroundNight).lerp(hemiGroundDay, daylight);
    hemisphere.intensity = lerp(0.55, 0.95 + 0.4 * cloudiness, daylight) + flash * 2.2;
    if (flash > 0) hemisphere.color.lerp(flashColor, flash);

    // ── 하늘색 (CSS 배경으로 쓴다) ──
    sampleSky(altitudeDeg, skyTop, skyBottom);
    grayTop.copy(OVERCAST.nightTop).lerp(OVERCAST.dayTop, daylight);
    grayBottom.copy(OVERCAST.nightBottom).lerp(OVERCAST.dayBottom, daylight);
    skyTop.lerp(grayTop, cloudiness * 0.85);
    skyBottom.lerp(grayBottom, cloudiness * 0.85);
    if (flash > 0) {
      skyTop.lerp(flashColor, flash * 0.6);
      skyBottom.lerp(flashColor, flash * 0.6);
    }

    return {
      altitudeDeg,
      daylight,
      // 창문·가로등·차 불빛이 켜지는 정도 (해가 3도 아래로 내려가면 켜지기 시작)
      nightFactor: Math.max(smoothstep(3, -5, altitudeDeg), cloudiness > 0.85 ? 0.3 * daylight : 0),
      skyTop,
      skyBottom,
      starOpacity: smoothstep(-5, -12, altitudeDeg) * (1 - cloudiness),
    };
  }

  return { update, sun, hemisphere };
}
