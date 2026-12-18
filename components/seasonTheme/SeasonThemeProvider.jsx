'use client';

/**
 * 시즌 테마 적용기
 *
 * 하는 일
 *  1) 오늘 날짜(한국 기준)에 맞는 테마를 고른다. 방문자가 직접 고른 테마가 있으면 그것을 쓴다.
 *  2) 고른 테마의 색을 <body> 의 CSS 변수(--brand 등)에 넣는다.
 *     → 사이트 전체가 이 변수를 쓰고 있어서, 변수만 바꾸면 모든 화면의 강조색이 함께 바뀐다.
 *  3) 테마의 흩날리는 장식(눈, 꽃잎 ...)을 화면에 띄운다.
 *  4) 테마 선택 버튼(SeasonThemeButton)이 쓸 수 있게 지금 상태를 아래 화면들에 내려 준다.
 *
 * 관련 파일
 *  - themeList.js        : 테마 목록 (추가·수정은 여기서)
 *  - themeColors.js      : 색상표
 *  - themeDates.js       : 날짜 규칙 (양력·음력)
 *  - particlePresets.js  : 흩날리는 장식 종류
 *  - redux/features/seasonThemeSlice.js : 방문자가 고른 설정 저장
 */
import { createContext, useContext, useLayoutEffect, useMemo } from 'react';
import { useAppDispatch, useAppSelector } from '@/redux/hooks';
import {
  AUTO_THEME_KEY,
  selectSeasonTheme,
  resetToAutoSeasonTheme,
  toggleSeasonEffects,
} from '@/redux/features/seasonThemeSlice';
import { findThemeByDate, findThemeByKey } from './themeList';
import { buildThemeCssVariables } from './themeColors';
import useKoreanToday from './useKoreanToday';
import SeasonParticles from './SeasonParticles';

const SeasonThemeContext = createContext(null);

/**
 * 지금 테마 정보를 꺼내 쓰는 훅
 *  - theme         : 지금 적용된 테마
 *  - autoTheme     : 오늘 날짜에 해당하는 테마 (직접 고른 테마가 있어도 알려 준다)
 *  - isAuto        : 자동(오늘 날짜 기준)으로 적용 중인지
 *  - effectsOn     : 흩날리는 장식이 켜져 있는지
 *  - selectTheme(key) : 테마를 직접 골라 고정하기
 *  - resetToAuto()    : 다시 오늘 날짜에 맞춰 자동으로
 *  - toggleEffects()  : 흩날리는 장식 켜기 / 끄기
 */
export function useSeasonTheme() {
  const value = useContext(SeasonThemeContext);
  if (!value) {
    throw new Error('useSeasonTheme 은 SeasonThemeProvider 안에서만 쓸 수 있습니다.');
  }
  return value;
}

export function SeasonThemeProvider({ children }) {
  const dispatch = useAppDispatch();
  const isDark = useAppSelector(state => state.darkAndLight.value);
  const selectedKey = useAppSelector(state => state.seasonTheme.selectedKey);
  const effectsOn = useAppSelector(state => state.seasonTheme.effectsOn);
  const today = useKoreanToday();

  // 오늘 날짜에 해당하는 테마
  const autoTheme = useMemo(() => findThemeByDate(today), [today]);

  // 방문자가 직접 고른 테마. 'auto' 이거나, 저장해 둔 테마가 목록에서 지워졌으면 null → 자동으로 돌아간다
  const pickedTheme = selectedKey === AUTO_THEME_KEY ? null : findThemeByKey(selectedKey);
  const isAuto = !pickedTheme;
  const theme = pickedTheme || autoTheme;

  // 테마 색을 <body> 에 적용 (화면이 그려지기 직전에 넣어서 색이 깜빡이지 않게 한다)
  useLayoutEffect(() => {
    const variables = buildThemeCssVariables(theme, isDark);
    for (const [name, value] of Object.entries(variables)) {
      document.body.style.setProperty(name, value);
    }
    // CSS 에서 특정 테마일 때만 다르게 꾸미고 싶으면 body[data-season='christmas'] 처럼 쓸 수 있다
    document.body.setAttribute('data-season', theme.key);
  }, [theme, isDark]);

  const value = useMemo(
    () => ({
      theme,
      autoTheme,
      isAuto,
      effectsOn,
      selectTheme: key => dispatch(selectSeasonTheme(key)),
      resetToAuto: () => dispatch(resetToAutoSeasonTheme()),
      toggleEffects: () => dispatch(toggleSeasonEffects()),
    }),
    [theme, autoTheme, isAuto, effectsOn, dispatch]
  );

  return (
    <SeasonThemeContext.Provider value={value}>
      {children}
      {effectsOn && <SeasonParticles theme={theme} />}
    </SeasonThemeContext.Provider>
  );
}
