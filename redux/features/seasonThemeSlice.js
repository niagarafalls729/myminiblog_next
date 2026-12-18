/**
 * 시즌 테마 설정 (방문자 브라우저에 저장된다)
 *
 *  - selectedKey : 'auto' 면 오늘 날짜에 맞는 테마를 자동으로 쓴다.
 *                  테마 이름표(예: 'christmas')면 그 테마로 고정한다.
 *  - effectsOn   : 눈·꽃잎처럼 화면에 흩날리는 장식을 보여 줄지
 *
 * 테마 목록은 components/seasonTheme/themeList.js 에 있다.
 */
import { createSlice } from '@reduxjs/toolkit';

// "오늘 날짜에 맞춰 자동으로" 를 뜻하는 값
export const AUTO_THEME_KEY = 'auto';

const initialState = {
  selectedKey: AUTO_THEME_KEY,
  effectsOn: true,
};

export const seasonTheme = createSlice({
  name: 'seasonTheme',
  initialState,
  reducers: {
    // 테마를 직접 고른다 (payload = 테마 이름표)
    selectSeasonTheme: (state, action) => {
      state.selectedKey = action.payload;
    },
    // 다시 오늘 날짜에 맞춰 자동으로
    // (이름을 use 로 시작하면 React 훅으로 오해받으므로 reset 으로 시작한다)
    resetToAutoSeasonTheme: state => {
      state.selectedKey = AUTO_THEME_KEY;
    },
    // 흩날리는 장식 켜기 / 끄기
    toggleSeasonEffects: state => {
      state.effectsOn = !state.effectsOn;
    },
  },
});

export const { selectSeasonTheme, resetToAutoSeasonTheme, toggleSeasonEffects } = seasonTheme.actions;
export default seasonTheme.reducer;
