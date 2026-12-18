'use client';

/**
 * 화면에 흩날리는 장식 (눈, 꽃잎, 비, 반딧불이 ...)
 *
 *  - 화면 전체를 덮는 투명한 층에 장식을 띄운다. 클릭은 그대로 아래 화면으로 통과한다.
 *  - 장식 종류·개수는 particlePresets.js 에서 정한다.
 *  - 움직임은 CSS 애니메이션(SeasonParticles.module.css)이 담당한다.
 *  - "움직임 줄이기" 를 켜 둔 방문자에게는 보여 주지 않는다. (CSS 에서 처리)
 */
import { useMemo } from 'react';
import { usePathname } from 'next/navigation';
import { PARTICLE_PRESETS, PARTICLE_HIDDEN_PATHS, createParticles } from './particlePresets';
import styles from './SeasonParticles.module.css';

// 장식 모양(shape) → 그릴 때 쓸 CSS 클래스
const SHAPE_CLASS = {
  text: styles.text,
  drop: styles.drop,
  glow: styles.glow,
  bubble: styles.bubble,
};

// 글자 색(tint) → CSS 클래스
const TINT_CLASS = {
  snow: styles.tintSnow,
  brand: styles.tintBrand,
};

export default function SeasonParticles({ theme }) {
  const pathname = usePathname();
  const preset = PARTICLE_PRESETS[theme.particle];

  // 테마가 바뀔 때만 장식 위치·크기를 새로 정한다
  const particles = useMemo(() => createParticles(theme), [theme]);

  const isHiddenPage = PARTICLE_HIDDEN_PATHS.some(path => pathname.startsWith(path));
  if (!preset || isHiddenPage) return null;

  const shapeClass = `${styles.shape} ${SHAPE_CLASS[preset.shape]} ${TINT_CLASS[preset.tint] || ''}`;

  return (
    // key 를 테마 이름으로 줘서, 테마가 바뀌면 애니메이션이 처음부터 다시 시작되게 한다
    <div key={theme.key} className={styles.layer} aria-hidden="true">
      {particles.map(particle => (
        <span
          key={particle.id}
          className={`${styles.particle} ${styles[preset.motion]}`}
          // 장식마다 다른 값은 CSS 변수로 넘긴다 (CSS 쪽에서 var(--left) 처럼 쓴다)
          style={{
            '--left': `${particle.left}%`,
            '--top': `${particle.top}%`,
            '--size': `${particle.size}px`,
            '--seconds': `${particle.seconds}s`,
            '--delay': `${particle.delay}s`,
            '--drift': `${particle.drift}vw`,
            '--spin': `${particle.spin}deg`,
            '--sway-seconds': `${particle.swaySeconds}s`,
            '--opacity': particle.opacity,
          }}
        >
          <span className={shapeClass}>{preset.shape === 'text' ? particle.char : null}</span>
        </span>
      ))}
    </div>
  );
}
