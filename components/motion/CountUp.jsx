'use client';

import { useEffect, useRef, useState } from 'react';

// 숫자가 올라가는 시간 (밀리초)
const DURATION_MS = 1400;

/**
 * 화면에 보이면 0 부터 end 까지 숫자가 올라가는 효과
 *
 * 사용 예)
 *   <CountUp end={9} suffix="개" />   → 0개 … 9개
 *
 * - 운영체제에서 "애니메이션 줄이기"를 켠 사용자에게는 바로 최종 숫자를 보여준다.
 */
export default function CountUp({ end, suffix = '' }) {
  const ref = useRef(null);
  const [value, setValue] = useState(0);

  useEffect(() => {
    const element = ref.current;
    if (!element) {
      return;
    }

    let animationId = null;

    // 숫자를 한 프레임씩 올린다. (처음엔 빠르게, 끝에서 천천히)
    const startCounting = () => {
      const reduceMotion = window.matchMedia(
        '(prefers-reduced-motion: reduce)'
      ).matches;
      if (reduceMotion) {
        setValue(end);
        return;
      }

      const startTime = performance.now();
      const step = now => {
        const progress = Math.min((now - startTime) / DURATION_MS, 1);
        const eased = 1 - Math.pow(1 - progress, 3); // easeOutCubic
        setValue(Math.round(end * eased));
        if (progress < 1) {
          animationId = requestAnimationFrame(step);
        }
      };
      animationId = requestAnimationFrame(step);
    };

    // 화면에 들어왔을 때 한 번만 시작한다.
    const observer = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting) {
        startCounting();
        observer.disconnect();
      }
    });
    observer.observe(element);

    return () => {
      observer.disconnect();
      if (animationId) {
        cancelAnimationFrame(animationId);
      }
    };
  }, [end]);

  return (
    <span ref={ref}>
      {value}
      {suffix}
    </span>
  );
}
