/**
 * 안양 미니어처 동네 장면 만들기
 *
 * TownDiorama.jsx 가 import() 로 불러서 쓴다 (three.js 는 이 페이지에서만 내려받는다).
 *
 * 하는 일
 *  1. 지도 데이터를 받아서 받침대·도로·건물·나무를 세운다
 *  2. 차·사람·날씨·하늘을 매 프레임 움직인다
 *  3. 화면(React)에는 onStatus 로 지금 상태(시각, 날씨, 교통…)를 알려 주고,
 *     버튼을 누르면 아래 반환값의 함수(setHour, setWeather, flyTo …)가 불린다
 */
import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { buildBuildings } from './buildBuildings';
import { buildGround } from './buildGround';
import { buildParking, planParking } from './buildParking';
import { buildRoads } from './buildRoads';
import { buildTrees } from './buildTrees';
import { CAMERA_LIMITS, CAMERA_PRESETS, CROWD_LIMITS, DAY_PLAY_SPEED, LOCATION, TOWN_DATA_URL } from './config';
import { clamp, lerp, smoothstep } from './geometryHelpers';
import { createLabels } from './labels';
import {
  createKstDate,
  formatKoreanTime,
  getKstHour,
  getKstParts,
  getLiveWeatherEffects,
  getManualWeatherEffects,
  getPeopleDensity,
  getSeasonByMonth,
  getSnowCover,
  getTrafficDensity,
  MANUAL_WEATHERS,
  SEASON_SAMPLE_DATE,
} from './liveConditions';
import { sharedUniforms } from './materials';
import { createPedestrians } from './pedestrians';
import { createSkyAndLight } from './skyAndLight';
import { createTownObstacles } from './spatialIndex';
import { buildStreetFurniture } from './streetFurniture';
import { createDistantMountains } from './distantMountains';
import { createTraffic } from './traffic';
import { createWeatherEffects } from './weatherEffects';

const STATUS_INTERVAL = 0.25; // 화면에 상태를 알리는 간격(초)
const nextFrame = () => new Promise(resolve => requestAnimationFrame(() => resolve()));
const easeInOutCubic = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export async function createTownScene(container, options = {}) {
  const { classNames = {}, skyElement = container, onProgress = () => {}, onStatus = () => {}, isCancelled = () => false } = options;

  /* ── 1. 지도 데이터 ── */
  onProgress('지도를 펼치는 중', 0.08);
  const response = await fetch(TOWN_DATA_URL);
  if (!response.ok) throw new Error(`지도 데이터를 못 불러왔어요 (${response.status})`);
  const data = await response.json();
  if (isCancelled()) return null;

  /* ── 2. 그리는 도구 ── */
  const isSmallScreen = window.matchMedia('(max-width: 768px)').matches;
  const crowd = isSmallScreen ? CROWD_LIMITS.mobile : CROWD_LIMITS.desktop;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch {
    throw new Error('이 브라우저에서는 3D(WebGL)를 쓸 수 없어요');
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSmallScreen ? 1.5 : 2));
  renderer.setClearColor(0x000000, 0); // 배경은 투명하게 → 뒤의 CSS 하늘이 보인다
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.touchAction = 'none';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#d8f1ff', 2000, 6000);

  const camera = new THREE.PerspectiveCamera(CAMERA_LIMITS.fov, 1, 5, 16000);

  /* ── 3. 동네 세우기 (단계마다 한 프레임 쉬어서 로딩 화면이 멈추지 않게) ── */
  onProgress('땅을 다지는 중', 0.2);
  await nextFrame();
  const ground = buildGround(data);
  scene.add(ground.group);

  onProgress('도로를 까는 중', 0.35);
  await nextFrame();
  const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
  // 건물·길 위치 색인: 주차 칸, 생울타리, 연석, 과속방지턱이 서로 겹치지 않게 할 때 쓴다
  const obstacles = createTownObstacles(data);
  const parkingPlan = planParking(data, { obstacles }); // 주차 칸 자리 (도로 쪽에서 그 반대편에 인도를 깐다)
  const roads = buildRoads(data, { maxAnisotropy, obstacles, parkingPlan });
  scene.add(roads.group);
  const parking = buildParking(data, { plan: parkingPlan, maxCars: crowd.parkedCars });
  scene.add(parking.group);
  // 볼라드·소화전·벤치·보행등·보안등·놀이터·정자·운동장 (도로·주차 칸을 피해서 놓는다)
  const furniture = buildStreetFurniture(data, { obstacles, parkingPlan, roads });
  scene.add(furniture.group);

  onProgress('건물을 쌓는 중', 0.5);
  await nextFrame();
  const buildings = buildBuildings(data, { maxAnisotropy, obstacles });
  scene.add(buildings.group);

  onProgress('나무를 심는 중', 0.65);
  await nextFrame();
  const trees = buildTrees(data);
  scene.add(trees.group);

  onProgress('차와 사람을 부르는 중', 0.8);
  await nextFrame();
  const traffic = createTraffic(data, { maxCars: crowd.cars, maxBuses: crowd.buses });
  scene.add(traffic.group);
  const pedestrians = createPedestrians(data, { maxPeople: crowd.people });
  scene.add(pedestrians.group);

  const sky = createSkyAndLight(scene, { lat: LOCATION.lat, lon: LOCATION.lon, shadowMapSize: isSmallScreen ? 2048 : 4096 });
  const weather = createWeatherEffects(scene);
  const mountains = createDistantMountains(); // 멀리 둘러싼 산 (낮은 각도로 볼 때 지평선에 보인다)
  scene.add(mountains.group);
  const labels = createLabels(container, data, classNames);
  scene.add(labels.group);

  if (isCancelled()) {
    renderer.dispose();
    renderer.domElement.remove();
    labels.dispose();
    return null;
  }

  /* ── 4. 카메라 조작 ── */
  const controls = new MapControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.screenSpacePanning = false; // 끌면 땅을 따라 미끄러지듯
  controls.minDistance = CAMERA_LIMITS.minDistance;
  controls.maxDistance = CAMERA_LIMITS.maxDistance;
  controls.maxPolarAngle = CAMERA_LIMITS.maxPolarAngle;
  controls.zoomToCursor = true;
  controls.zoomSpeed = 1.2;

  const half = data.meta.size / 2;
  const cityHall = data.cityHall || { x: 0, z: 0 };

  function resolvePresetTarget(preset) {
    if (preset.target === 'cityHall') return new THREE.Vector3(cityHall.x, 8, cityHall.z);
    if (typeof preset.target === 'string' && preset.target.startsWith('label:')) {
      const label = data.labels.find(item => item.n === preset.target.slice(6));
      if (label) return new THREE.Vector3(label.x, 0, label.z);
      return new THREE.Vector3(0, 0, 0);
    }
    return new THREE.Vector3(...preset.target);
  }

  const overview = CAMERA_PRESETS[0];
  controls.target.copy(resolvePresetTarget(overview));
  camera.position.copy(controls.target).add(new THREE.Vector3(...overview.offset));
  controls.update();

  /* ── 5. 상태 ── */
  const state = {
    timeMode: 'live', // live: 지금 시각 / manual: 슬라이더로 고른 시각
    manualHour: getKstHour(),
    playing: false, // 하루 2분 재생
    seasonMode: 'live',
    manualSeason: getSeasonByMonth(getKstParts().month),
    weatherMode: 'live',
    manualWeather: 'clear',
    liveWeather: null,
    labelsVisible: true,
    following: false,
  };

  let currentSeason = null;
  let snowCover = 0;
  let elapsed = 0;
  let lastTime = performance.now();
  let statusTimer = 0;
  let skyTimer = 0;
  let flight = null; // 카메라 이동 애니메이션
  const mePosition = new THREE.Vector3();
  const followDelta = new THREE.Vector3();
  const viewOffset = new THREE.Vector3();

  function getEffectiveHour() {
    return state.timeMode === 'live' && !state.playing ? getKstHour() : state.manualHour;
  }

  function getSeason(kst) {
    return state.seasonMode === 'live' ? getSeasonByMonth(kst.month) : state.manualSeason;
  }

  // 날씨: 실시간(데이터가 아직 없으면 맑음) / 직접 고른 날씨
  function getWeather() {
    if (state.weatherMode === 'live' && state.liveWeather) {
      const { effects, description } = getLiveWeatherEffects(state.liveWeather);
      return { effects, key: description.key, label: description.label, emoji: description.emoji, temperature: state.liveWeather.temperature };
    }
    const key = state.weatherMode === 'live' ? 'clear' : state.manualWeather;
    const manual = MANUAL_WEATHERS.find(item => item.key === key) || MANUAL_WEATHERS[0];
    return { effects: getManualWeatherEffects(key), key, label: manual.label, emoji: manual.emoji, temperature: null };
  }

  function applyConditions() {
    const kst = getKstParts();
    const season = getSeason(kst);
    if (season !== currentSeason) {
      currentSeason = season;
      ground.setSeason(season);
      trees.setSeason(season);
      roads.setSeason(season);
    }
    const currentWeather = getWeather();
    weather.setWeather(currentWeather.effects);
    snowCover = getSnowCover({
      season,
      seasonLive: state.seasonMode === 'live',
      weatherKey: currentWeather.key,
      weatherLive: state.weatherMode === 'live',
      liveWeather: state.liveWeather,
    });
    return { kst, season, currentWeather };
  }

  /* ── 6. 화면 크기 ── */
  function resize() {
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    renderer.setSize(width, height);
    labels.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(container);
  resize();

  /* ── 7. 카메라 이동 ── */
  function startFlight(toTarget, toPosition, duration = 1.6) {
    flight = {
      fromTarget: controls.target.clone(),
      fromPosition: camera.position.clone(),
      toTarget,
      toPosition,
      time: 0,
      duration,
    };
  }

  function flyTo(key) {
    const preset = CAMERA_PRESETS.find(item => item.key === key);
    if (!preset) return;
    state.following = false;
    const target = resolvePresetTarget(preset);
    startFlight(target, target.clone().add(new THREE.Vector3(...preset.offset)));
  }

  function zoomBy(factor) {
    state.following = state.following && factor !== 1;
    const target = controls.target.clone();
    viewOffset.copy(camera.position).sub(target);
    const distance = clamp(viewOffset.length() * factor, CAMERA_LIMITS.minDistance, CAMERA_LIMITS.maxDistance);
    startFlight(target, target.clone().add(viewOffset.setLength(distance)), 0.45);
  }

  function setFollowing(following) {
    if (!following) {
      state.following = false;
      return;
    }
    if (!pedestrians.getMePosition(mePosition)) return;
    state.following = true;
    const target = mePosition.clone().setY(mePosition.y + 1.2);
    startFlight(target, target.clone().add(new THREE.Vector3(-30, 22, 36)), 1.4);
  }

  // 사용자가 직접 끌기 시작하면 자동 이동을 멈춘다 (오른쪽 버튼 회전·휠 확대는 따라가기 유지)
  controls.addEventListener('start', () => {
    flight = null;
  });
  const handlePointerDown = event => {
    const isPan = (event.pointerType === 'mouse' && event.button === 0) || event.pointerType === 'touch';
    if (isPan) state.following = false;
  };
  renderer.domElement.addEventListener('pointerdown', handlePointerDown);

  /* ── 8. 매 프레임 ── */
  traffic.populate(getTrafficDensity(getEffectiveHour(), getKstParts().weekday));
  pedestrians.populate(getPeopleDensity(getEffectiveHour(), 'clear'));
  applyConditions();

  function updateFog(fogAmount, skyBottom, viewDistance) {
    scene.fog.color.copy(skyBottom);
    scene.fog.near = viewDistance * lerp(1.5, 0.45, fogAmount);
    scene.fog.far = viewDistance * lerp(4.2, 1.5, fogAmount);
  }

  function updateCamera(dt) {
    if (flight) {
      flight.time += dt;
      const t = easeInOutCubic(Math.min(1, flight.time / flight.duration));
      controls.target.lerpVectors(flight.fromTarget, flight.toTarget, t);
      camera.position.lerpVectors(flight.fromPosition, flight.toPosition, t);
      if (flight.time >= flight.duration) flight = null;
    } else if (state.following && pedestrians.getMePosition(mePosition)) {
      // "나"를 따라가기: 보는 곳과 카메라를 같이 옮긴다
      followDelta.set(mePosition.x, mePosition.y + 1.2, mePosition.z).sub(controls.target);
      followDelta.multiplyScalar(1 - Math.exp(-dt * 4));
      controls.target.add(followDelta);
      camera.position.add(followDelta);
    }
    controls.update();

    // 디오라마 밖으로 너무 멀리 끌려가지 않게
    const limit = half + 60;
    const clampedX = clamp(controls.target.x, -limit, limit);
    const clampedZ = clamp(controls.target.z, -limit, limit);
    const clampedY = clamp(controls.target.y, 0, 40);
    if (clampedX !== controls.target.x || clampedZ !== controls.target.z || clampedY !== controls.target.y) {
      camera.position.x += clampedX - controls.target.x;
      camera.position.y += clampedY - controls.target.y;
      camera.position.z += clampedZ - controls.target.z;
      controls.target.set(clampedX, clampedY, clampedZ);
    }
  }

  // 화면 아래 축척 막대: 보는 곳 기준 1px 이 몇 m 인지
  function getScaleBar(viewDistance) {
    const visibleHeight = 2 * viewDistance * Math.tan((camera.fov * Math.PI) / 360);
    const pixelsPerMeter = container.clientHeight / visibleHeight;
    const candidates = [5, 10, 20, 50, 100, 200, 500, 1000];
    const meters = candidates.find(value => value * pixelsPerMeter >= 64) || 1000;
    return { meters, pixels: Math.round(meters * pixelsPerMeter) };
  }

  let lastSky = null;

  function tick() {
    const now = performance.now();
    const dt = Math.min(0.1, (now - lastTime) / 1000);
    lastTime = now;
    elapsed += dt;

    // 하루 2분 재생
    if (state.playing) state.manualHour = (state.manualHour + (dt * DAY_PLAY_SPEED) / 3600) % 24;
    const hour = getEffectiveHour();
    const { kst, season, currentWeather } = applyConditions();

    // 해 위치는 "그 날짜의 그 시각". 계절을 직접 고르면 그 계절의 대표 날짜로
    const sample = state.seasonMode === 'live' ? { month: kst.month, day: kst.day } : SEASON_SAMPLE_DATE[season];
    const sunDate = createKstDate(kst.year, sample.month, sample.day, hour);

    updateCamera(dt);
    const viewDistance = camera.position.distanceTo(controls.target);

    const weatherState = weather.update(dt, elapsed, {
      center: controls.target,
      viewDistance,
      viewportHeight: container.clientHeight,
      pixelRatio: renderer.getPixelRatio(),
    });
    const skyState = sky.update({
      date: sunDate,
      cloudiness: weatherState.darkness,
      flash: weatherState.flash,
      target: controls.target,
      viewDistance,
    });

    // 셰이더 공통 값 (눈 쌓임은 천천히)
    sharedUniforms.uTime.value = elapsed;
    sharedUniforms.uWind.value = weatherState.wind;
    sharedUniforms.uSnow.value += (snowCover - sharedUniforms.uSnow.value) * (1 - Math.exp(-dt * 0.7));

    // 밤 불빛
    const lateNight = smoothstep(0.5, 1.5, hour) * (1 - smoothstep(4.5, 6, hour));
    buildings.setNight(skyState.nightFactor, lateNight);
    roads.setNight(skyState.nightFactor);
    furniture.setNight(skyState.nightFactor);
    roads.setWetness(clamp(weatherState.darkness > 0.6 ? currentWeather.effects.rain * 1.2 : 0, 0, 1));
    buildings.update(elapsed, weatherState.wind);

    // 차와 사람 (시간대·날씨에 따라 수가 바뀐다)
    traffic.setDensity(getTrafficDensity(hour, kst.weekday));
    parking.setTime(hour, kst.weekday); // 주차된 차: 밤엔 꽉, 평일 낮엔 절반쯤
    traffic.update(dt, { nightFactor: skyState.nightFactor });
    pedestrians.setDensity(getPeopleDensity(hour, currentWeather.key));
    pedestrians.setConditions({ rain: currentWeather.effects.rain, snow: currentWeather.effects.snow, winter: season === 'winter' });
    pedestrians.update(dt, elapsed);

    updateFog(weatherState.fog, skyState.skyBottom, viewDistance);
    mountains.update(skyState.skyBottom, skyState.nightFactor);

    // 하늘(CSS 배경)은 0.1초마다
    skyTimer += dt;
    if (skyTimer > 0.1) {
      skyTimer = 0;
      const top = `#${skyState.skyTop.getHexString()}`;
      const bottom = `#${skyState.skyBottom.getHexString()}`;
      const stars = skyState.starOpacity.toFixed(2);
      const key = `${top}${bottom}${stars}`;
      if (key !== lastSky) {
        lastSky = key;
        skyElement.style.setProperty('--sky-top', top);
        skyElement.style.setProperty('--sky-bottom', bottom);
        skyElement.style.setProperty('--star-opacity', stars);
      }
    }

    labels.setMePosition(pedestrians.getMePosition(mePosition));
    renderer.render(scene, camera);
    labels.render(scene, camera);

    // 화면(React)에 상태 알리기
    statusTimer += dt;
    if (statusTimer > STATUS_INTERVAL) {
      statusTimer = 0;
      const trafficStats = traffic.getStats();
      onStatus({
        dateLabel: `${kst.year}년 ${kst.month}월 ${kst.day}일 (${kst.weekdayLabel})`,
        hour,
        timeLabel: formatKoreanTime(hour),
        timeMode: state.timeMode,
        playing: state.playing,
        season,
        seasonMode: state.seasonMode,
        weatherMode: state.weatherMode,
        weatherKey: currentWeather.key,
        weatherLabel: currentWeather.label,
        weatherEmoji: currentWeather.emoji,
        temperature: currentWeather.temperature,
        // 실시간 모드인데 아직 날씨를 못 받았으면 true (그동안은 맑음으로 그린다)
        weatherPending: state.weatherMode === 'live' && !state.liveWeather,
        manualWeather: state.manualWeather,
        traffic: trafficStats,
        people: pedestrians.getCount(),
        isNight: skyState.nightFactor > 0.5,
        following: state.following,
        labelsVisible: state.labelsVisible,
        scaleBar: getScaleBar(viewDistance),
        allLive: state.timeMode === 'live' && !state.playing && state.seasonMode === 'live' && state.weatherMode === 'live',
        // 건물 높이를 GIS건물통합정보로 채운 데이터면 출처를 함께 보여 준다
        heightCredit: data.meta.buildingHeights || null,
      });
    }
  }

  renderer.setAnimationLoop(tick);
  onProgress('완성!', 1);

  /* ── 9. 화면에서 부르는 함수들 ── */
  return {
    // 시간
    setHour(hour) {
      state.timeMode = 'manual';
      state.manualHour = clamp(hour, 0, 23.99);
    },
    setPlaying(playing) {
      if (playing && state.timeMode === 'live') state.manualHour = getKstHour();
      state.playing = playing;
      if (playing) state.timeMode = 'manual';
    },
    // 계절 / 날씨
    setSeason(season) {
      state.seasonMode = 'manual';
      state.manualSeason = season;
    },
    setWeather(key) {
      state.weatherMode = 'manual';
      state.manualWeather = key;
    },
    setLiveWeather(liveWeather) {
      state.liveWeather = liveWeather;
    },
    // 전부 "지금 그대로"로
    goLive() {
      state.timeMode = 'live';
      state.playing = false;
      state.seasonMode = 'live';
      state.weatherMode = 'live';
    },
    // 카메라
    flyTo,
    zoomBy,
    setFollowing,
    setLabelsVisible(visible) {
      state.labelsVisible = visible;
      labels.setVisible(visible);
    },
    takeScreenshot() {
      renderer.render(scene, camera);
      return renderer.domElement.toDataURL('image/png');
    },
    dispose() {
      renderer.setAnimationLoop(null);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      controls.dispose();
      scene.traverse(object => {
        if (object.geometry) object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : object.material ? [object.material] : [];
        for (const material of materials) {
          for (const value of Object.values(material)) {
            if (value && value.isTexture) value.dispose();
          }
          material.dispose();
        }
      });
      renderer.dispose();
      renderer.domElement.remove();
      labels.dispose();
    },
  };
}
