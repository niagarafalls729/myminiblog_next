'use client';

/**
 * 우리 동네 (안양시청 일대) 미니어처 디오라마
 *
 *  - 3D 장면은 ./scene/createTownScene.js 가 그린다 (three.js 는 이 화면에서만 내려받는다)
 *  - 이 컴포넌트는 버튼·슬라이더 같은 화면 조작과 실시간 날씨 불러오기를 맡는다
 *  - "지금 그대로" 모드: 한국 시각, 오늘 계절, 지금 날씨(Open-Meteo)를 그대로 보여 준다
 */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import styles from './TownDiorama.module.css';
import { CAMERA_PRESETS, LOCATION, WEATHER_API_URL, WEATHER_REFRESH_MS } from './scene/config';
import { MANUAL_WEATHERS, SEASONS } from './scene/liveConditions';

// 3D 이름표에 붙일 CSS 클래스 (모양은 TownDiorama.module.css)
const LABEL_CLASS_NAMES = {
  layer: styles.labelLayer,
  label: styles.mapLabel,
  cityhall: styles.labelCityhall,
  building: styles.labelBuilding,
  park: styles.labelPark,
  station: styles.labelStation,
  me: styles.meLabel,
};

// 막힘 정도 표시
const TRAFFIC_LEVELS = {
  smooth: { label: '원활', className: styles.trafficSmooth },
  slow: { label: '서행', className: styles.trafficSlow },
  jam: { label: '정체', className: styles.trafficJam },
};

const HOUR_TICKS = [0, 6, 12, 18, 24];

// 좁은 화면(모바일) 여부: 설정 카드를 처음에 접어 둘지 정할 때 쓴다
// (서버에서는 화면 크기를 모르므로 넓은 화면으로 보고, 브라우저에서 다시 맞춘다)
const SMALL_SCREEN_QUERY = '(max-width: 768px)';

function subscribeSmallScreen(onChange) {
  const media = window.matchMedia(SMALL_SCREEN_QUERY);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}

function getSmallScreen() {
  return window.matchMedia(SMALL_SCREEN_QUERY).matches;
}

function getSmallScreenOnServer() {
  return false;
}

export default function TownDiorama() {
  const rootRef = useRef(null); // 하늘색(CSS 변수)을 다는 곳
  const hostRef = useRef(null); // 3D 캔버스가 들어가는 곳
  const sceneRef = useRef(null);
  const liveWeatherRef = useRef(null);

  const [progress, setProgress] = useState({ text: '동네를 준비하는 중', ratio: 0 });
  const [ready, setReady] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [status, setStatus] = useState(null);
  const [weatherFailed, setWeatherFailed] = useState(false);

  // 설정 카드: 직접 열고 닫기 전에는 넓은 화면에서 펼치고, 모바일에서는 접어 둔다
  const isSmallScreen = useSyncExternalStore(subscribeSmallScreen, getSmallScreen, getSmallScreenOnServer);
  const [panelChoice, setPanelChoice] = useState(null); // null = 아직 안 누름
  const panelOpen = panelChoice ?? !isSmallScreen;

  /* ── 3D 장면 만들기 ── */
  useEffect(() => {
    let cancelled = false;
    let createdScene = null;

    async function start() {
      try {
        const { createTownScene } = await import('./scene/createTownScene');
        if (cancelled) return;
        createdScene = await createTownScene(hostRef.current, {
          classNames: LABEL_CLASS_NAMES,
          skyElement: rootRef.current,
          onProgress: (text, ratio) => {
            if (!cancelled) setProgress({ text, ratio });
          },
          onStatus: next => {
            if (!cancelled) setStatus(next);
          },
          isCancelled: () => cancelled,
        });
        if (!createdScene) return;
        if (cancelled) {
          createdScene.dispose();
          return;
        }
        sceneRef.current = createdScene;
        if (liveWeatherRef.current) createdScene.setLiveWeather(liveWeatherRef.current);
        setReady(true);
      } catch (error) {
        console.error('[town] 장면을 만들지 못했어요', error);
        if (!cancelled) setErrorMessage(error.message || '동네를 불러오지 못했어요');
      }
    }

    start();
    return () => {
      cancelled = true;
      sceneRef.current = null;
      createdScene?.dispose();
    };
  }, []);

  /* ── 실시간 날씨 (10분마다) ── */
  useEffect(() => {
    let stopped = false;

    async function loadWeather() {
      try {
        const response = await fetch(WEATHER_API_URL);
        if (!response.ok) throw new Error(`날씨 응답 오류 ${response.status}`);
        const weather = await response.json();
        if (stopped) return;
        liveWeatherRef.current = weather;
        sceneRef.current?.setLiveWeather(weather);
        setWeatherFailed(false);
      } catch (error) {
        console.warn('[town] 날씨를 못 불러왔어요', error);
        if (!stopped) setWeatherFailed(true);
      }
    }

    loadWeather();
    const timer = setInterval(loadWeather, WEATHER_REFRESH_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, []);

  /* ── 화면 조작 ── */
  const scene = () => sceneRef.current;

  function handleHourChange(event) {
    scene()?.setHour(Number(event.target.value));
  }

  function handleScreenshot() {
    const dataUrl = scene()?.takeScreenshot();
    if (!dataUrl) return;
    const now = new Date();
    const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `anyang-town-${stamp}.png`;
    link.click();
  }

  const traffic = status ? TRAFFIC_LEVELS[status.traffic.level] : null;
  const isLiveTime = status && status.timeMode === 'live' && !status.playing;

  return (
    <section ref={rootRef} className={styles.town} data-night={status?.isNight ? 'true' : 'false'} aria-label="안양시청 일대 미니어처 동네">
      {/* 하늘 (해 높이·날씨에 따라 색이 바뀐다) */}
      <div className={styles.stars} aria-hidden="true" />
      <div className={styles.moon} aria-hidden="true" />

      {/* 3D 캔버스 */}
      <div ref={hostRef} className={styles.canvasHost} />

      {/* ── 왼쪽 위: 날짜 · 시각 · 날씨 · 교통 ── */}
      <div className={`${styles.card} ${styles.infoCard}`}>
        <p className={styles.place}>
          <span className={styles.placeIcon}>🏡</span> 우리 동네 · {LOCATION.title}
          <small>{LOCATION.subtitle}</small>
        </p>
        {status ? (
          <>
            <p className={styles.date}>{status.dateLabel}</p>
            <p className={styles.clock}>
              {status.timeLabel}
              {isLiveTime && <span className={styles.liveBadge}>LIVE</span>}
            </p>
            <div className={styles.chips}>
              <span className={styles.chip}>
                {status.weatherPending ? (
                  // 실시간 날씨가 오기 전: 기본값(맑음)을 진짜 날씨처럼 보이지 않게 한다
                  weatherFailed ? '☀️ 맑음 (기본값)' : '🌤️ 날씨 불러오는 중…'
                ) : (
                  <>
                    {status.weatherEmoji} {status.weatherLabel}
                    {typeof status.temperature === 'number' && ` · ${status.temperature.toFixed(1)}°C`}
                  </>
                )}
                <em>{status.weatherMode === 'live' ? (weatherFailed ? '날씨 연결 안 됨' : '실시간') : '직접 설정'}</em>
              </span>
              <span className={`${styles.chip} ${traffic.className}`}>
                🚗 {traffic.label} · 차 {status.traffic.cars}대 · 🚌 {status.traffic.buses}
              </span>
              <span className={styles.chip}>🚶 지나가는 사람 {status.people}명</span>
            </div>
          </>
        ) : (
          <p className={styles.date}>동네 시계를 맞추는 중…</p>
        )}
      </div>

      {/* ── 오른쪽 위: 지금 그대로 / 계절 / 날씨 ── */}
      <div className={`${styles.card} ${styles.controlCard} ${panelOpen ? '' : styles.controlCardClosed}`}>
        <button type="button" className={styles.panelToggle} onClick={() => setPanelChoice(!panelOpen)} aria-expanded={panelOpen}>
          {panelOpen ? '접기 ▲' : '⚙️ 설정'}
        </button>
        {panelOpen && (
          <>
            <button
              type="button"
              className={`${styles.liveButton} ${status?.allLive ? styles.liveButtonOn : ''}`}
              onClick={() => scene()?.goLive()}
              disabled={!ready}
            >
              📡 지금 그대로
              <small>{status?.allLive ? '오늘 날짜·시각·날씨 반영 중' : '눌러서 실시간으로 돌아가기'}</small>
            </button>

            <p className={styles.groupTitle}>계절 {status?.seasonMode === 'live' && <em>오늘 기준</em>}</p>
            <div className={styles.segment}>
              {SEASONS.map(season => (
                <button
                  key={season.key}
                  type="button"
                  className={status?.season === season.key ? styles.segmentOn : ''}
                  aria-pressed={status?.season === season.key}
                  onClick={() => scene()?.setSeason(season.key)}
                  disabled={!ready}
                >
                  <span>{season.emoji}</span>
                  {season.label}
                </button>
              ))}
            </div>

            <p className={styles.groupTitle}>날씨 {status?.weatherMode === 'live' && <em>실시간</em>}</p>
            <div className={styles.segment}>
              {MANUAL_WEATHERS.map(item => {
                const active = status?.weatherMode === 'manual' && status.manualWeather === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    className={active ? styles.segmentOn : ''}
                    aria-pressed={active}
                    onClick={() => scene()?.setWeather(item.key)}
                    disabled={!ready}
                  >
                    <span>{item.emoji}</span>
                    {item.label}
                  </button>
                );
              })}
            </div>

            <div className={styles.toolRow}>
              <button
                type="button"
                className={status?.labelsVisible ? styles.toolOn : ''}
                onClick={() => scene()?.setLabelsVisible(!status?.labelsVisible)}
                disabled={!ready}
              >
                🏷️ 이름표
              </button>
              <button type="button" onClick={handleScreenshot} disabled={!ready}>
                📸 사진 저장
              </button>
            </div>
          </>
        )}
      </div>

      {/* ── 오른쪽 아래: 카메라 바로가기 ── */}
      <div className={styles.cameraDock}>
        <div className={styles.presets}>
          {CAMERA_PRESETS.map(preset => (
            <button key={preset.key} type="button" onClick={() => scene()?.flyTo(preset.key)} disabled={!ready}>
              {preset.label}
            </button>
          ))}
          <button
            type="button"
            className={`${styles.followButton} ${status?.following ? styles.followOn : ''}`}
            onClick={() => scene()?.setFollowing(!status?.following)}
            disabled={!ready}
          >
            🙋 나 따라가기
          </button>
        </div>
        <div className={styles.zoom}>
          <button type="button" onClick={() => scene()?.zoomBy(0.65)} disabled={!ready} aria-label="확대">
            ＋
          </button>
          <button type="button" onClick={() => scene()?.zoomBy(1.5)} disabled={!ready} aria-label="축소">
            －
          </button>
        </div>
      </div>

      {/* ── 아래: 시간 막대 ── */}
      <div className={`${styles.card} ${styles.timeBar}`}>
        <button
          type="button"
          className={styles.playButton}
          onClick={() => scene()?.setPlaying(!status?.playing)}
          disabled={!ready}
          aria-label={status?.playing ? '멈춤' : '하루 2분 재생'}
        >
          {status?.playing ? '⏸' : '▶'}
          <small>하루 2분</small>
        </button>
        <div className={styles.sliderBox}>
          <input
            type="range"
            min="0"
            max="23.99"
            step="0.01"
            value={status ? status.hour : 12}
            onChange={handleHourChange}
            className={styles.slider}
            aria-label="시각"
            disabled={!ready}
          />
          <div className={styles.ticks} aria-hidden="true">
            {HOUR_TICKS.map(tick => (
              <span key={tick}>{tick}</span>
            ))}
          </div>
        </div>
        <span className={styles.timeLabel}>{status ? status.timeLabel : '--:--'}</span>
      </div>

      {/* ── 왼쪽 아래: 축척 + 출처 ── */}
      {status && (
        <div className={styles.scaleBar} aria-hidden="true">
          <span style={{ width: `${status.scaleBar.pixels}px` }} />
          {status.scaleBar.meters >= 1000 ? `${status.scaleBar.meters / 1000} km` : `${status.scaleBar.meters} m`}
        </div>
      )}
      <p className={styles.credits}>
        지도 ©{' '}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
          OpenStreetMap
        </a>{' '}
        기여자 · 날씨{' '}
        <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
          Open-Meteo
        </a>
        {status?.heightCredit && (
          <>
            {' '}
            · 건물 높이{' '}
            <a href={status.heightCredit.url} target="_blank" rel="noreferrer">
              {status.heightCredit.source}
            </a>
          </>
        )}
      </p>

      {/* ── 로딩 / 오류 ── */}
      {!ready && (
        <div className={styles.loading}>
          {errorMessage ? (
            <>
              <p className={styles.loadingIcon}>🥲</p>
              <p className={styles.loadingText}>{errorMessage}</p>
              <button type="button" className={styles.retryButton} onClick={() => window.location.reload()}>
                다시 불러오기
              </button>
            </>
          ) : (
            <>
              <p className={styles.loadingIcon} aria-hidden="true">
                <span>🏠</span>
                <span>🌳</span>
                <span>🏢</span>
                <span>🚗</span>
              </p>
              <p className={styles.loadingText}>{progress.text}…</p>
              <div className={styles.progress}>
                <span style={{ width: `${Math.round(progress.ratio * 100)}%` }} />
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
