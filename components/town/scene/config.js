/**
 * 동네 디오라마 설정값 모음
 *
 * 색, 크기, 속도, 카메라 위치처럼 "모양과 느낌"을 바꾸고 싶을 때는 이 파일만 고치면 된다.
 * (좌표 규칙: 단위 m, 안양시청 = (0, 0), x 는 동쪽 +, z 는 남쪽 +, y 는 위쪽 +)
 */

// 지도 데이터 (scripts/town/build-town-data.mjs 로 만든 파일)
export const TOWN_DATA_URL = '/town/anyang-cityhall.json';

// 오늘 날씨를 가져오는 서버 API (app/api/town-weather/route.js)
export const WEATHER_API_URL = '/api/town-weather';

// 날씨를 다시 가져오는 간격 (서버도 10분 동안 같은 값을 돌려준다)
export const WEATHER_REFRESH_MS = 10 * 60 * 1000;

// 디오라마 위치
export const LOCATION = {
  title: '안양',
  subtitle: 'ANYANG · CITY HALL',
  lat: 37.3942868,
  lon: 126.9568682,
};

// 실제 크기 대비 배율 (1 = 실제 크기)
export const SCALE = {
  buildingHeight: 1, // 건물 높이는 실제 그대로
  minBuildingHeight: 3,
  maxBuildingHeight: 200,
  floorHeight: 3.2, // 실제 층 높이(m). 창문 줄 간격 계산에 쓴다
  vehicle: 1, // 차는 실제 크기
  person: 1.2, // 사람은 멀리서도 보이도록 실제보다 조금만(1.2배) 크게
};

// 바닥에 깔리는 것들의 높이 (같은 높이에 겹치면 깜빡거려서 조금씩 띄운다)
export const LAYER = {
  residential: 0.1,
  commercial: 0.1,
  school: 0.16,
  park: 0.22,
  grass: 0.22,
  wood: 0.22,
  water: 0.3,
  stream: 0.34,
  playground: 0.38,
  pitch: 0.38,
  track: 0.38,
  parking: 0.38,
  plaza: 0.38,
  footway: 0.5,
  alleyEdge: 0.53, // 골목길 가장자리 (인도 턱 없이 아스팔트가 건물 앞까지)
  sidewalk: 0.56,
  parkingStall: 0.6, // 주차 칸 (단지 안 길보다 살짝 아래)
  serviceRoad: 0.64,
  road: 0.7,
  laneMark: 0.78,
  crosswalk: 0.8,
};

// 디오라마 받침대 (흙 단면이 보이는 케이크 모양). 위에서부터 순서대로 쌓는다.
export const BASE_LAYERS = [
  { thickness: 3, color: 'season' }, // 맨 위 잔디 (계절에 따라 색이 바뀐다)
  { thickness: 7, color: '#6b5847' }, // 흙
  { thickness: 5, color: '#57493c' }, // 자갈 섞인 흙
  { thickness: 22, color: '#2e3034' }, // 모형 받침대 (짙은 회색 판)
];

// 색 팔레트 (실제 평촌 거리에 가깝게: 흰·베이지 아파트, 회색 아스팔트, 계절 잔디)
export const PALETTE = {
  // 계절에 따라 바뀌는 바닥색
  // 겨울: 눈이 없으면 누렇게 마른 잔디색 (눈이 오면 셰이더가 위쪽 면을 하얗게 덮는다)
  ground: { spring: '#9dbb6e', summer: '#7aa356', autumn: '#b3a36c', winter: '#aea27c' },
  park: { spring: '#8bb35e', summer: '#6b9846', autumn: '#a6985a', winter: '#ab9e73' },
  wood: { spring: '#6c974a', summer: '#547d3a', autumn: '#8c7943', winter: '#8b8365' },
  // 아파트 단지 안 조경 땅 (주차장·보행로·건물은 그 위에 따로 그린다)
  residential: { spring: '#a3ad83', summer: '#909f71', autumn: '#aca17b', winter: '#aba48d' },

  // 계절과 상관없는 바닥색
  area: {
    commercial: '#cbc6bd',
    school: '#c9b08c', // 마사토 운동장
    playground: '#c7aa82',
    pitch: '#5f9650', // 인조잔디
    track: '#b25a4a', // 우레탄 트랙
    parking: '#7f8388',
    plaza: '#cdc4b6',
  },
  water: '#5e8ea6',
  // 바닥 포장 (블록마다 아래 색 중 하나를 골라 조금씩 다르게 칠한다)
  paving: {
    sidewalk: ['#b4aea5', '#a9a39a', '#bfb9b0', '#9f988f', '#b6aa9b'], // 큰길 인도 보도블록 (회색·베이지)
    sidewalkJoint: '#8b867e',
    complex: ['#a57c66', '#98705c', '#b08871', '#8d6a58', '#a99a8c'], // 아파트 단지 안 보도 (붉은 갈색)
    complexJoint: '#7a6152',
    plaza: ['#c9c6c0', '#bebbb5', '#d1cec8', '#b8b5ae'], // 광장·보행자 거리 화강석 판석
    plazaJoint: '#a19e98',
    gravel: { base: '#c4b394', light: '#d6c8ac', dark: '#a8977a' }, // 공원 산책로 마사토
  },
  steps: '#b5b1aa', // 계단 (콘크리트)
  curb: '#c8c6c0', // 연석
  tactile: '#d4ab3a', // 점자블록 (노란색)
  parkingStall: '#6c6f73', // 주차 칸 아스팔트
  speedBumpYellow: '#d9ad2e', // 과속방지턱 노란 바탕
  speedBumpWhite: '#ecebe6', // 과속방지턱 흰 사선
  schoolZone: '#a9473e', // 어린이보호구역 붉은 포장
  hedge: { spring: '#5d8743', summer: '#4b7535', autumn: '#5b7a3c', winter: '#4a6640' }, // 생울타리 (늘푸른 회양목)
  road: '#64676c', // 아스팔트 (오래되어 약간 밝은 회색)
  serviceRoad: '#76797d',
  laneWhite: '#ecebe6',
  laneYellow: '#e2b13c',
  crosswalk: '#efefea',

  // 건물 벽 (종류별로 몇 가지 중 하나를 고른다. 흰색·베이지·연회색 위주)
  buildingWalls: {
    home: ['#efece4', '#e9e5db', '#f2efe8', '#e4dfd3', '#dedad0', '#ebe7de', '#d9d4c8', '#f0ede6'],
    shop: ['#d2d6d9', '#c5cace', '#dbd7ce', '#bcc1c5', '#cdc6ba', '#dedcd6'],
    public: ['#ddd6c9', '#d4cec3'],
    school: ['#e2d3bc', '#d8c3a3'],
    hospital: ['#eeeeeb', '#e6e8e8'],
    church: ['#d9cfc2'],
    cityhall: ['#ddd5c6'],
    etc: ['#d6d2c9', '#cbc7be', '#dfdbd2'],
  },
  // 옥상 바닥: 콘크리트 회색 + 초록 방수 페인트 (우리나라 옥상에 흔하다)
  buildingRoofs: {
    home: ['#a2a5a4', '#8e9a91', '#abaeab', '#7f9585', '#b3b4b0'],
    shop: ['#9b9ea0', '#8d9194', '#a6a8a7'],
    public: ['#959b97', '#a1a4a2'],
    school: ['#8d998e', '#9c9f9c'],
    hospital: ['#a4a7a7'],
    church: ['#908b87'],
    cityhall: ['#9b9d99'],
    etc: ['#9d9f9d', '#8f9390'],
  },
  // 옥상 소품: 실외기(회색), 물탱크(파랑·초록 FRP)
  rooftopProps: ['#d5d8da', '#c6cacd', '#7d9fb5', '#87a493'],

  // 나무 (계절별 잎 색. 배열이면 그중 하나를 고른다)
  trees: {
    trunk: '#6b5546',
    round: { spring: '#8cb35f', summer: '#5a8a3d', autumn: ['#c8742e', '#b4582c', '#cf9a3c'], winter: '#8d7b62' },
    cone: { spring: '#3f6b46', summer: '#365f3e', autumn: '#3d6443', winter: '#3e6146' },
    cherry: { spring: ['#f3cad5', '#efbfcd', '#f6d7de'], summer: '#5e8e44', autumn: '#b7623b', winter: '#8d7b62' },
    ginkgo: { spring: '#9cc25a', summer: '#6a9842', autumn: ['#e5c12a', '#eecd3e', '#d8b120'], winter: '#8d7b62' },
  },
  snow: '#f4f7fa',

  // 차: 우리나라 도로처럼 흰색·회색·검은색이 대부분 (같은 색을 여러 번 넣어 비율을 맞춘다)
  cars: ['#f3f3f1', '#f3f3f1', '#eeeeec', '#e9ebec', '#c5c8cb', '#aaaeb2', '#8e9297', '#1c1e21', '#25282b', '#2f3e5a', '#7a2027', '#5b6771', '#d9d2c3'],
  taxi: '#f09b3a', // 주황 택시
  buses: ['#3a9a5c', '#2f6cb4', '#c7383b'], // 지선(초록) · 간선(파랑) · 광역(빨강)

  // 사람: 평소 옷 / 겨울 옷 (겨울엔 어두운 롱패딩이 많다)
  clothes: ['#f2f1ed', '#26292e', '#3a4a66', '#8a9bb0', '#c9b79c', '#6d7378', '#a8443f', '#55704f', '#d9d4c7', '#2f3542'],
  clothesWinter: ['#1d1f23', '#1d1f23', '#262b36', '#3b4049', '#5c6168', '#2a3346', '#cfc3ae', '#7d6853', '#ecebe5', '#5a2a30'],
  skin: ['#f1d3b8', '#e8c4a0', '#dcb592', '#f3dcc6'],
  umbrellas: ['#eef1f3', '#1f2328', '#2b3a55', '#6d7b8a', '#8a2c3b', '#eef1f3'],
  hats: ['#2b2b2d', '#5a5f66', '#7d2230', '#d9d4c7', '#2d3a52'],
};

// 카메라 바로가기 (target: 바라볼 곳, offset: 카메라를 target 에서 얼마나 떨어뜨릴지)
//  - target 이 'cityHall' 이면 시청 위치, 'label:이름' 이면 그 이름표 위치를 쓴다.
export const CAMERA_PRESETS = [
  { key: 'overview', label: '전경', target: [0, 0, 40], offset: [-1500, 2050, 2160] }, // 2.6km 전체가 들어오게
  { key: 'cityhall', label: '안양시청', target: 'cityHall', offset: [-120, 110, 150] },
  { key: 'park', label: '중앙공원', target: 'label:평촌중앙공원', offset: [-170, 150, 200] },
  { key: 'road', label: '시민대로', target: [-60, 0, 160], offset: [-95, 70, 115] },
  { key: 'station', label: '범계역', target: 'label:범계역', offset: [-130, 120, 160] },
  { key: 'top', label: '위에서', target: [0, 0, 0], offset: [0, 3600, 1] },
];

// 카메라 조작 범위
export const CAMERA_LIMITS = {
  fov: 30, // 화각이 좁을수록 미니어처처럼 보인다
  minDistance: 25,
  maxDistance: 5200, // 2.6km × 2.6km 전체를 한눈에 볼 수 있을 만큼
  maxPolarAngle: 1.4, // 약 80도. 낮게 눕혀 보면 지평선의 먼 산이 보인다 (더 눕히면 받침대 밑이 보인다)
};

// 시간 재생 속도: 하루(24시간)를 2분에 → 86400초 / 120초 = 720배
export const DAY_PLAY_SPEED = 720;

// 차량·보행자 최대 수 (기기가 느리면 줄인다)
// 출퇴근 시간(교통량 1.0)에 길 위에 있을 최대 수
// 범위를 2.6km 로 넓혀 길이 몇 배로 늘었으니, 그만큼 차·사람도 늘린다 (너무 늘리면 느려져서 2배 안쪽)
export const CROWD_LIMITS = {
  desktop: { cars: 1300, buses: 28, people: 760, parkedCars: 5500 },
  mobile: { cars: 520, buses: 12, people: 320, parkedCars: 2400 }, // parkedCars: 주차장에 세워 둔 차 최대 대수
};
