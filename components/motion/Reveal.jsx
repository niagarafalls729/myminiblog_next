'use client';

import { useEffect, useRef, useState } from 'react';
import styles from './Reveal.module.css';

/**
 * 스크롤해서 화면에 들어오면 아래에서 위로 부드럽게 나타나는 효과
 *
 * 사용 예)
 *   <Reveal>보여줄 내용</Reveal>
 *   <Reveal delay={150}>조금 늦게 나타날 내용</Reveal>   // delay: 밀리초
 *
 * - 한 번 나타나면 다시 숨기지 않는다.
 * - 운영체제에서 "애니메이션 줄이기"를 켠 사용자에게는 효과 없이 바로 보여준다. (Reveal.module.css)
 */
export default function Reveal({ children, delay = 0, className = '' }) {
  const ref = useRef(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) {
      return;
    }

    // 요소가 화면 아래쪽 10% 안으로 들어오면 보여준다.
    const observer = new IntersectionObserver(
      entries => {
        if (entries[0].isIntersecting) {
          setIsVisible(true);
          observer.disconnect(); // 한 번 보였으면 더 볼 필요 없음
        }
      },
      { rootMargin: '0px 0px -10% 0px' }
    );
    observer.observe(element);

    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={`${styles.reveal} ${isVisible ? styles.visible : ''} ${className}`}
      style={{ transitionDelay: `${delay}ms` }}
    >
      {children}
    </div>
  );
}
