'use client';

/**
 * 테마 선택 버튼 (상단 메뉴의 다크모드 버튼 옆)
 *
 *  - 버튼에는 지금 적용된 테마의 그림(이모지)이 보인다.
 *  - 누르면 작은 창이 열리고, 모든 테마를 눌러서 바로 적용해 볼 수 있다.
 *  - "자동" 을 누르면 다시 오늘 날짜에 맞는 테마로 돌아간다.
 *  - "장식" 으로 눈·꽃잎처럼 흩날리는 효과를 켜고 끌 수 있다.
 *  - 창 바깥을 누르거나 Esc 를 누르면 닫힌다.
 *
 * props
 *  - align : 창을 버튼의 어느 쪽에 맞춰 펼칠지 ('right' = PC 메뉴, 'left' = 모바일 메뉴)
 */
import { useEffect, useRef, useState } from 'react';
import { useSeasonTheme } from './SeasonThemeProvider';
import { THEME_GROUPS } from './themeList';
import { describeRule } from './themeDates';
import { getThemePreviewGradient } from './themeColors';
import styles from './SeasonThemeButton.module.css';

export default function SeasonThemeButton({ align = 'right' }) {
  const { theme, autoTheme, isAuto, effectsOn, selectTheme, resetToAuto, toggleEffects } = useSeasonTheme();
  const [isOpen, setIsOpen] = useState(false);
  const wrapperRef = useRef(null);

  // 열려 있는 동안: 바깥을 누르거나 Esc 를 누르면 닫는다
  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = event => {
      const isOutside = wrapperRef.current && !wrapperRef.current.contains(event.target);
      if (isOutside) setIsOpen(false);
    };
    const handleKeyDown = event => {
      if (event.key === 'Escape') setIsOpen(false);
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const panelAlignClass = align === 'left' ? styles.panelLeft : styles.panelRight;

  return (
    <div className={styles.wrapper} ref={wrapperRef}>
      {/* 여닫는 버튼 */}
      <button
        type="button"
        className={styles.toggle}
        onClick={() => setIsOpen(open => !open)}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-label={`테마 고르기 (지금: ${theme.label})`}
        title={`테마: ${theme.label}`}
      >
        <span aria-hidden="true">{theme.emoji}</span>
      </button>

      {isOpen && (
        <div className={`${styles.panel} ${panelAlignClass}`} role="dialog" aria-label="테마 고르기">
          {/* 지금 테마 안내 */}
          <div className={styles.current}>
            <span className={styles.currentEmoji} aria-hidden="true">
              {theme.emoji}
            </span>
            <div>
              <p className={styles.currentLabel}>{theme.label}</p>
              <p className={styles.currentHint}>
                {isAuto ? '오늘 날짜에 맞춰 자동으로 적용 중' : '직접 고른 테마로 고정 중'}
              </p>
            </div>
          </div>

          {/* 자동 / 장식 켜기·끄기 */}
          <div className={styles.actions}>
            <button
              type="button"
              className={`${styles.action} ${isAuto ? styles.actionOn : ''}`}
              aria-pressed={isAuto}
              onClick={resetToAuto}
              title={`오늘은 ${autoTheme.label} 테마예요`}
            >
              🗓️ 자동 <span className={styles.actionSub}>오늘: {autoTheme.label}</span>
            </button>
            <button
              type="button"
              className={`${styles.action} ${effectsOn ? styles.actionOn : ''}`}
              aria-pressed={effectsOn}
              onClick={toggleEffects}
              title="눈·꽃잎처럼 화면에 흩날리는 장식"
            >
              ✨ 장식 <span className={styles.actionSub}>{effectsOn ? '켜짐' : '꺼짐'}</span>
            </button>
          </div>

          {/* 테마 목록 (묶음별) */}
          <div className={styles.groups}>
            {THEME_GROUPS.map(group => (
              <section key={group.title}>
                <h3 className={styles.groupTitle}>
                  {group.title} <span className={styles.groupCount}>{group.themes.length}</span>
                </h3>
                <div className={styles.grid}>
                  {group.themes.map(item => {
                    const isCurrent = item.key === theme.key;
                    const isToday = item.key === autoTheme.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        className={`${styles.chip} ${isCurrent ? styles.chipOn : ''}`}
                        aria-pressed={isCurrent}
                        onClick={() => selectTheme(item.key)}
                        title={describeRule(item.when)}
                      >
                        {/* 테마 색 미리보기 점 */}
                        <span className={styles.swatch} style={{ background: getThemePreviewGradient(item) }} />
                        <span aria-hidden="true">{item.emoji}</span>
                        <span className={styles.chipLabel}>{item.label}</span>
                        {isToday && <span className={styles.todayBadge}>오늘</span>}
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
