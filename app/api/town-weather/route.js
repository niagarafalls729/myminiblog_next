// =====================================================================
// 우리 동네(안양시청) 현재 날씨 API  (GET /api/town-weather)  ※ 서버에서만 실행된다.
//
// 왜 서버에서 가져오나?
//  - 방문자마다 Open-Meteo 를 직접 부르면 같은 요청이 계속 나간다.
//  - 서버가 10분에 한 번만 가져와서 모두에게 같은 값을 나눠 준다.
//  - Open-Meteo 는 API 키가 필요 없다 (출처 표기: Open-Meteo, CC BY 4.0 → 화면 아래에 표시).
//
// 요청에는 안양시청 좌표만 들어간다 (방문자 정보는 보내지 않는다).
//
// 응답 형식:
//  { time, temperature, apparentTemperature, humidity, weatherCode, cloudCover,
//    precipitation, rain, showers, snowfall, snowDepth, windSpeed, isDay,
//    sunrise, sunset, temperatureMax, temperatureMin, stale? }
// =====================================================================

// 안양시청 좌표 (components/town/scene/config.js 의 LOCATION 과 같다)
const LATITUDE = 37.3943;
const LONGITUDE = 126.9569;

const CURRENT_FIELDS = [
  'temperature_2m',
  'apparent_temperature',
  'relative_humidity_2m',
  'weather_code',
  'cloud_cover',
  'precipitation',
  'rain',
  'showers',
  'snowfall',
  'snow_depth',
  'wind_speed_10m',
  'is_day',
].join(',');

const DAILY_FIELDS = ['sunrise', 'sunset', 'temperature_2m_max', 'temperature_2m_min'].join(',');

const OPEN_METEO_URL =
  `https://api.open-meteo.com/v1/forecast?latitude=${LATITUDE}&longitude=${LONGITUDE}` +
  `&current=${CURRENT_FIELDS}&daily=${DAILY_FIELDS}&timezone=Asia%2FSeoul&forecast_days=1`;

// Open-Meteo 를 너무 자주 부르지 않도록 결과를 잠시 저장해 둔다.
const CACHE_TIME_MS = 10 * 60 * 1000; // 10분
const REQUEST_TIMEOUT_MS = 8000;
let cachedWeather = null;
let cachedAt = 0;

// Open-Meteo 응답 → 화면에서 쓰기 쉬운 모양
function toTownWeather(json) {
  const current = json.current || {};
  const daily = json.daily || {};
  return {
    time: current.time,
    temperature: current.temperature_2m,
    apparentTemperature: current.apparent_temperature,
    humidity: current.relative_humidity_2m,
    weatherCode: current.weather_code,
    cloudCover: current.cloud_cover,
    precipitation: current.precipitation,
    rain: current.rain,
    showers: current.showers,
    snowfall: current.snowfall, // cm
    snowDepth: current.snow_depth, // m
    windSpeed: current.wind_speed_10m, // km/h
    isDay: current.is_day === 1,
    sunrise: daily.sunrise?.[0] ?? null,
    sunset: daily.sunset?.[0] ?? null,
    temperatureMax: daily.temperature_2m_max?.[0] ?? null,
    temperatureMin: daily.temperature_2m_min?.[0] ?? null,
  };
}

export async function GET() {
  const now = Date.now();
  if (cachedWeather && now - cachedAt < CACHE_TIME_MS) {
    return Response.json(cachedWeather);
  }

  try {
    const response = await fetch(OPEN_METEO_URL, {
      cache: 'no-store',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`Open-Meteo 응답 오류: ${response.status}`);
    }

    const weather = toTownWeather(await response.json());
    if (typeof weather.weatherCode !== 'number') {
      throw new Error('Open-Meteo 응답에 날씨 코드가 없습니다');
    }

    cachedWeather = weather;
    cachedAt = now;
    return Response.json(weather);
  } catch (error) {
    console.error('[town-weather] 날씨를 가져오지 못했습니다:', error.message);

    // 예전에 받아 둔 값이 있으면 그거라도 돌려준다 (stale 표시)
    if (cachedWeather) {
      return Response.json({ ...cachedWeather, stale: true });
    }
    return Response.json({ error: '날씨를 가져오지 못했습니다' }, { status: 502 });
  }
}
