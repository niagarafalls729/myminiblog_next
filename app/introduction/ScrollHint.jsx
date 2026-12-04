'use client';

/**
 * 첫 화면 아래쪽 "SCROLL" 안내
 *
 *  - 아래로 스크롤하면 서서히 사라지고, 다시 맨 위(첫 화면)로 올라오면 다시 나타난다.
 *  - 스크롤 위치는 useSyncExternalStore 로 읽는다.
 *    (useEffect 안에서 setState 하는 방식은 React 19 린트 규칙에 걸려서 이 방식을 쓴다)
 */
import { useSyncExternalStore } from 'react';
import styles from './introduction.module.css';

// 이만큼(px) 내려가면 숨긴다
const HIDE_AFTER_PX = 80;

// 스크롤할 때마다 React 에 "값이 바뀌었을 수 있다" 고 알려 준다
function subscribeScroll(onChange) {
  window.addEventListener('scroll', onChange, { passive: true });
  return () => window.removeEventListener('scroll', onChange);
}

// 지금 스크롤을 내린 상태인지
const getIsScrolled = () => window.scrollY > HIDE_AFTER_PX;

// 서버에서 그릴 때는 항상 맨 위로 본다
const getServerIsScrolled = () => false;

export default function ScrollHint() {
  const isScrolled = useSyncExternalStore(subscribeScroll, getIsScrolled, getServerIsScrolled);

  return (
    <a
      href="#about"
      className={`${styles.scrollHint} ${isScrolled ? styles.scrollHintHidden : ''}`}
      aria-hidden={isScrolled}
      tabIndex={isScrolled ? -1 : undefined}
    >
      <span>SCROLL</span>
      <span className={styles.scrollLine}></span>
    </a>
  );
}
