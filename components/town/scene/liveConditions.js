/**
 * "지금 그대로" 모드에 필요한 것들: 한국 시간, 계절, 날씨 코드 해석
 *
 * 방문자 컴퓨터의 시간대와 상관없이 항상 한국 시간(KST = UTC+9)으로 계산한다.
 */

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

/** 지금(또는 주어진 시각)의 한국 날짜·시각 */
export function getKstParts(date = new Date()) {
  const kst = new Date(date.getTime() + KST_OFFSET_MS);
  return {
    year: kst.getUTCFullYear(),
    month: kst.getUTCMonth() + 1,
    day: kst.getUTCDate(),
    weekday: kst.getUTCDay(), // 0 = 일요일
    weekdayLabel: WEEKDAYS[kst.getUTCDay()],
    hours: kst.getUTCHours(),
    minutes: kst.getUTCMinutes(),
    seconds: kst.getUTCSeconds(),
  };
}

/** 한국 시각을 0 ~ 24 사이 소수로 (예: 오후 3시 30분 → 15.5) */
export function getKstHour(date = new Date()) {
  const parts = getKstParts(date);
  return parts.hours + parts.minutes / 60 + parts.seconds / 3600;
}

/** 한국 날짜 + 시각(0~24) → 실제 Date (해 위치 계산용) */
export function createKstDate(year, month, day, hour) {
  const midnightUtc = Date.UTC(year, month - 1, day) - KST_OFFSET_MS;
  return new Date(midnightUtc + hour * 60 * 60 * 1000);
}

/** 15.5 → "오후 3:30" */
export function formatKoreanTime(hour) {
  const totalMinutes = Math.floor(hour * 60) % (24 * 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const period = hours < 12 ? '오전' : '오후';
  const displayHour = hours % 12 === 0 ? 12 : hours % 12;
  return `${period} ${displayHour}:${String(minutes).padStart(2, '0')}`;
}

/* ─────────────────────────────────────────────
 * 계절
 * ───────────────────────────────────────────── */

export const SEASONS = [
  { key: 'spring', label: '봄', emoji: '🌸' },
  { key: 'summer', label: '여름', emoji: '🌿' },
  { key: 'autumn', label: '가을', emoji: '🍁' },
  { key: 'winter', label: '겨울', emoji: '⛄' },
];

export function getSeasonByMonth(month) {
  if (month >= 3 && month <= 5) return 'spring';
  if (month >= 6 && month <= 8) return 'summer';
  if (month >= 9 && month <= 11) return 'autumn';
  return 'winter';
}

// 계절을 직접 고르면 해 높이도 그 계절답게 (대표 날짜)
export const SEASON_SAMPLE_DATE = {
  spring: { month: 4, day: 15 },
  summer: { month: 7, day: 15 },
  autumn: { month: 10, day: 15 },
  winter: { month: 1, day: 15 },
};

/* ─────────────────────────────────────────────
 * 날씨
 * ───────────────────────────────────────────── */

// 직접 고르는 날씨 버튼 → 효과 값
export const MANUAL_WEATHERS = [
  { key: 'clear', label: '맑음', emoji: '☀️' },
  { key: 'cloudy', label: '흐림', emoji: '☁️' },
  { key: 'rain', label: '비', emoji: '🌧️' },
  { key: 'snow', label: '눈', emoji: '❄️' },
];

const WEATHER_EFFECTS = {
  clear: { cloudCover: 0.22, darkness: 0, rain: 0, snow: 0, fog: 0, wind: 0.25, thunder: false },
  partly: { cloudCover: 0.5, darkness: 0.12, rain: 0, snow: 0, fog: 0, wind: 0.3, thunder: false },
  cloudy: { cloudCover: 0.95, darkness: 0.55, rain: 0, snow: 0, fog: 0.15, wind: 0.35, thunder: false },
  fog: { cloudCover: 0.6, darkness: 0.45, rain: 0, snow: 0, fog: 0.85, wind: 0.1, thunder: false },
  drizzle: { cloudCover: 1, darkness: 0.65, rain: 0.35, snow: 0, fog: 0.3, wind: 0.3, thunder: false },
  rain: { cloudCover: 1, darkness: 0.75, rain: 0.8, snow: 0, fog: 0.4, wind: 0.45, thunder: false },
  snow: { cloudCover: 1, darkness: 0.5, rain: 0, snow: 0.8, fog: 0.35, wind: 0.25, thunder: false },
  thunder: { cloudCover: 1, darkness: 0.9, rain: 1, snow: 0, fog: 0.45, wind: 0.8, thunder: true },
};

// WMO 날씨 코드(Open-Meteo 가 주는 값) → 이름표
const WMO_CODES = [
  { codes: [0], key: 'clear', label: '맑음', emoji: '☀️' },
  { codes: [1], key: 'clear', label: '대체로 맑음', emoji: '🌤️' },
  { codes: [2], key: 'partly', label: '구름 조금', emoji: '⛅' },
  { codes: [3], key: 'cloudy', label: '흐림', emoji: '☁️' },
  { codes: [45, 48], key: 'fog', label: '안개', emoji: '🌫️' },
  { codes: [51, 53, 55, 56, 57], key: 'drizzle', label: '이슬비', emoji: '🌦️' },
  { codes: [61, 63, 66], key: 'rain', label: '비', emoji: '🌧️' },
  { codes: [65, 67], key: 'rain', label: '강한 비', emoji: '🌧️' },
  { codes: [80, 81, 82], key: 'rain', label: '소나기', emoji: '🌦️' },
  { codes: [71, 73, 75, 77, 85, 86], key: 'snow', label: '눈', emoji: '🌨️' },
  { codes: [95], key: 'thunder', label: '뇌우', emoji: '⛈️' },
  { codes: [96, 99], key: 'thunder', label: '우박 뇌우', emoji: '⛈️' },
];

export function describeWeatherCode(code) {
  return WMO_CODES.find(item => item.codes.includes(code)) || { key: 'cloudy', label: '흐림', emoji: '☁️' };
}

/** 직접 고른 날씨 → 효과 값 */
export function getManualWeatherEffects(key) {
  return { ...WEATHER_EFFECTS[key] };
}

/**
 * /api/town-weather 응답 → 화면 효과 값 + 표시용 정보
 * 실제 구름 양·강수량·바람으로 기본값을 조금씩 조정한다.
 */
export function getLiveWeatherEffects(weather) {
  const description = describeWeatherCode(weather.weatherCode);
  const effects = { ...WEATHER_EFFECTS[description.key] };

  if (typeof weather.cloudCover === 'number') {
    effects.cloudCover = Math.max(effects.cloudCover * 0.5, weather.cloudCover / 100);
  }
  const rainAmount = (weather.rain || 0) + (weather.showers || 0);
  if (rainAmount > 0) effects.rain = Math.min(1, Math.max(effects.rain, 0.25 + rainAmount / 5));
  if (weather.snowfall > 0) effects.snow = Math.min(1, Math.max(effects.snow, 0.35 + weather.snowfall * 1.5));
  if (typeof weather.windSpeed === 'number') effects.wind = Math.min(1, Math.max(0.1, weather.windSpeed / 35));

  return { effects, description };
}

// 실제로 쌓인 눈 깊이(m) → 하얗게 보이는 정도
function getSnowDepthCover(liveWeather) {
  return liveWeather?.snowDepth > 0 ? Math.min(1, 0.35 + liveWeather.snowDepth * 12) : 0;
}

/**
 * 땅에 눈이 얼마나 쌓여 보일지 (0 ~ 1)
 *  - 눈이 오면 하얗게 (실시간이면 실제 적설도 반영)
 *  - 비가 오면 녹는다
 *  - 계절을 직접 "겨울"로 고르면 귀엽게 눈 덮인 모습
 *  - 나머지는 실제로 쌓인 눈 기준
 */
export function getSnowCover({ season, seasonLive, weatherKey, weatherLive, liveWeather }) {
  if (weatherKey === 'snow') return weatherLive ? Math.max(0.65, getSnowDepthCover(liveWeather)) : 1;
  if (weatherKey === 'rain' || weatherKey === 'drizzle' || weatherKey === 'thunder') {
    return weatherLive ? getSnowDepthCover(liveWeather) * 0.7 : 0;
  }
  if (!seasonLive) return season === 'winter' ? 0.85 : 0;
  return getSnowDepthCover(liveWeather);
}

/* ─────────────────────────────────────────────
 * 시간대별 교통량 · 유동인구 (0 ~ 1)
 * ───────────────────────────────────────────── */

// 평일: 출근(8시), 퇴근(18시)에 가장 많다
const WEEKDAY_TRAFFIC = [
  0.16, 0.1, 0.07, 0.06, 0.08, 0.16, 0.4, 0.85, 1, 0.72, 0.55, 0.55,
  0.62, 0.6, 0.56, 0.6, 0.7, 0.9, 1, 0.82, 0.6, 0.45, 0.34, 0.24,
];
// 주말: 늦게 시작해서 오후에 많다
const WEEKEND_TRAFFIC = [
  0.2, 0.14, 0.09, 0.07, 0.07, 0.1, 0.18, 0.3, 0.42, 0.55, 0.66, 0.74,
  0.78, 0.8, 0.8, 0.78, 0.76, 0.74, 0.7, 0.6, 0.5, 0.42, 0.34, 0.26,
];
const PEOPLE_BY_HOUR = [
  0.06, 0.04, 0.03, 0.03, 0.04, 0.08, 0.22, 0.55, 0.8, 0.6, 0.55, 0.68,
  0.92, 0.82, 0.66, 0.66, 0.72, 0.88, 1, 0.92, 0.72, 0.5, 0.3, 0.14,
];

function sampleHourly(table, hour) {
  const index = Math.floor(hour) % 24;
  const next = (index + 1) % 24;
  const t = hour - Math.floor(hour);
  return table[index] + (table[next] - table[index]) * t;
}

export function getTrafficDensity(hour, weekday) {
  const isWeekend = weekday === 0 || weekday === 6;
  return sampleHourly(isWeekend ? WEEKEND_TRAFFIC : WEEKDAY_TRAFFIC, hour);
}

export function getPeopleDensity(hour, weatherKey) {
  const weatherFactor = { rain: 0.55, thunder: 0.35, snow: 0.7, drizzle: 0.75, fog: 0.85 }[weatherKey] ?? 1;
  return sampleHourly(PEOPLE_BY_HOUR, hour) * weatherFactor;
}
