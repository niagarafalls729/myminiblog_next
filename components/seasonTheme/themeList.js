/**
 * 시즌 테마 목록
 *
 * 날짜에 따라 블로그의 강조색과 흩날리는 장식이 자동으로 바뀐다.
 * 테마를 추가·수정·삭제하려면 이 파일만 고치면 된다.
 *
 * 테마 하나 = 한 줄
 *  { key, label, emoji, when, colors, particle, particleChars }
 *   - key           : 테마 이름표 (영어, 겹치면 안 된다)
 *   - label         : 화면에 보여 줄 이름
 *   - emoji         : 테마 선택 버튼에 보여 줄 그림
 *   - when          : 언제 적용할지. solar(양력) / lunar(음력) → themeDates.js 참고
 *                     null 이면 날짜로는 걸리지 않고, 직접 골라야만 적용된다
 *   - colors        : [주 색, 보조 색]. 색 이름은 themeColors.js 의 COLOR_RAMPS 에서 고른다
 *   - particle      : 흩날리는 장식 이름. particlePresets.js 의 PARTICLE_PRESETS 에서 고른다
 *   - particleChars : (선택) 장식의 움직임은 그대로 두고 글자만 바꾸고 싶을 때
 *
 * 하루에 여러 테마가 겹칠 때는 "위에 적힌 테마"가 이긴다.
 *   ① 명절·기념일 (하루 ~ 며칠)   ← 가장 먼저
 *   ② 시즌 (한두 주)
 *   ③ 24절기 (1년 내내 빈 날이 없게 깔아 두는 바탕)
 *   예) 12월 24일 → 크리스마스(①) 와 동지(③) 가 겹치므로 크리스마스가 적용된다
 */
import { solar, lunar, isRuleMatched } from './themeDates';

/* ─────────────────────────────────────────────
 * ① 명절·기념일
 * ───────────────────────────────────────────── */
export const HOLIDAY_THEMES = [
  // ── 음력 명절 (양력 기념일과 겹치는 해에는 명절이 이기도록 맨 위에 둔다) ──
  { key: 'seollal', label: '설날', emoji: '🧧', when: lunar('01-01', { daysBefore: 1, daysAfter: 1 }), colors: ['red', 'gold'], particle: 'luck' },
  { key: 'chuseok', label: '추석', emoji: '🌕', when: lunar('08-15', { daysBefore: 1, daysAfter: 1 }), colors: ['amber', 'brown'], particle: 'harvest' },
  { key: 'daeboreum', label: '정월대보름', emoji: '🌝', when: lunar('01-15'), colors: ['gold', 'indigo'], particle: 'star' },
  { key: 'buddha', label: '부처님오신날', emoji: '🏮', when: lunar('04-08'), colors: ['pink', 'emerald'], particle: 'lantern' },
  { key: 'dano', label: '단오', emoji: '🎋', when: lunar('05-05'), colors: ['green', 'rose'], particle: 'sprout' },
  { key: 'chilseok', label: '칠석', emoji: '🌌', when: lunar('07-07'), colors: ['indigo', 'fuchsia'], particle: 'star' },

  // ── 1월 ──
  { key: 'newYear', label: '새해', emoji: '🌅', when: solar('01-01', '01-03'), colors: ['amber', 'rose'], particle: 'confetti' },
  { key: 'diaryDay', label: '다이어리데이', emoji: '📔', when: solar('01-14'), colors: ['brown', 'amber'], particle: 'none' },

  // ── 2월 ──
  { key: 'valentine', label: '밸런타인데이', emoji: '💝', when: solar('02-12', '02-14'), colors: ['rose', 'pink'], particle: 'heart' },

  // ── 3월 ──
  { key: 'samiljeol', label: '삼일절', emoji: '🙌', when: solar('03-01'), colors: ['blue', 'red'], particle: 'mugunghwa' },
  { key: 'samgyeopsalDay', label: '삼겹살데이', emoji: '🥓', when: solar('03-03'), colors: ['rose', 'amber'], particle: 'confetti', particleChars: ['🥓', '🥬', '🧄'] },
  { key: 'whiteDay', label: '화이트데이', emoji: '🍬', when: solar('03-12', '03-14'), colors: ['sky', 'pink'], particle: 'candy' },
  { key: 'puppyDay', label: '강아지의 날', emoji: '🐶', when: solar('03-23'), colors: ['amber', 'brown'], particle: 'paw' },

  // ── 4월 ──
  { key: 'aprilFools', label: '만우절', emoji: '🤡', when: solar('04-01'), colors: ['fuchsia', 'lime'], particle: 'confetti' },
  { key: 'arborDay', label: '식목일', emoji: '🌳', when: solar('04-05'), colors: ['green', 'brown'], particle: 'sprout' },
  { key: 'blackDay', label: '블랙데이', emoji: '🍜', when: solar('04-14'), colors: ['ink', 'slate'], particle: 'none' },
  { key: 'scienceDay', label: '과학의 날', emoji: '🔬', when: solar('04-21'), colors: ['cyan', 'violet'], particle: 'star' },
  { key: 'earthDay', label: '지구의 날', emoji: '🌍', when: solar('04-22'), colors: ['emerald', 'blue'], particle: 'sprout' },
  { key: 'bookDay', label: '책의 날', emoji: '📚', when: solar('04-23'), colors: ['brown', 'amber'], particle: 'none' },

  // ── 5월 ──
  { key: 'laborDay', label: '근로자의 날', emoji: '🛠️', when: solar('05-01'), colors: ['amber', 'slate'], particle: 'none' },
  { key: 'childrensDay', label: '어린이날', emoji: '🎈', when: solar('05-03', '05-05'), colors: ['sky', 'amber'], particle: 'balloon' },
  { key: 'parentsDay', label: '어버이날', emoji: '💐', when: solar('05-08'), colors: ['red', 'pink'], particle: 'flower', particleChars: ['🌹', '💐'] },
  { key: 'roseDay', label: '로즈데이', emoji: '🌹', when: solar('05-14'), colors: ['rose', 'green'], particle: 'flower', particleChars: ['🌹'] },
  { key: 'teachersDay', label: '스승의 날', emoji: '🍎', when: solar('05-15'), colors: ['red', 'green'], particle: 'flower', particleChars: ['🌹', '💐'] },
  { key: 'seaDay', label: '바다의 날', emoji: '🌊', when: solar('05-31'), colors: ['blue', 'cyan'], particle: 'bubble' },

  // ── 6월 ──
  { key: 'environmentDay', label: '환경의 날', emoji: '🌿', when: solar('06-05'), colors: ['green', 'teal'], particle: 'sprout' },
  { key: 'memorialDay', label: '현충일', emoji: '🕊️', when: solar('06-06'), colors: ['slate', 'navy'], particle: 'none' }, // 추모하는 날이라 장식 없이 차분하게

  // ── 7월 ──
  { key: 'constitutionDay', label: '제헌절', emoji: '📜', when: solar('07-17'), colors: ['navy', 'red'], particle: 'mugunghwa' },
  { key: 'moonLandingDay', label: '달 착륙 기념일', emoji: '🚀', when: solar('07-20'), colors: ['indigo', 'violet'], particle: 'star' },

  // ── 8월 ──
  { key: 'catDay', label: '고양이의 날', emoji: '🐱', when: solar('08-08'), colors: ['amber', 'pink'], particle: 'paw' },
  { key: 'liberationDay', label: '광복절', emoji: '🌺', when: solar('08-15'), colors: ['red', 'blue'], particle: 'mugunghwa' },

  // ── 9월 ──
  { key: 'guguDay', label: '구구데이', emoji: '🍗', when: solar('09-09'), colors: ['orange', 'gold'], particle: 'confetti', particleChars: ['🍗', '🐔'] },
  { key: 'programmersDay', label: '프로그래머의 날', emoji: '💻', when: solar('09-12', '09-13'), colors: ['green', 'ink'], particle: 'code' }, // 1년의 256번째 날

  // ── 10월 ──
  { key: 'coffeeDay', label: '커피의 날', emoji: '☕', when: solar('10-01'), colors: ['brown', 'amber'], particle: 'none' },
  { key: 'foundationDay', label: '개천절', emoji: '⛰️', when: solar('10-03'), colors: ['blue', 'red'], particle: 'mugunghwa' },
  { key: 'hangulDay', label: '한글날', emoji: '✍️', when: solar('10-09'), colors: ['indigo', 'amber'], particle: 'hangul' },
  { key: 'appleDay', label: '사과데이', emoji: '🍏', when: solar('10-24'), colors: ['red', 'lime'], particle: 'confetti', particleChars: ['🍎', '🍏'] },
  { key: 'halloween', label: '할로윈', emoji: '🎃', when: solar('10-25', '10-31'), colors: ['orange', 'purple'], particle: 'halloween' },

  // ── 11월 ──
  { key: 'peperoDay', label: '빼빼로데이', emoji: '🥢', when: solar('11-11'), colors: ['brown', 'rose'], particle: 'heart', particleChars: ['🍫', '💕'] },

  // ── 12월 ──
  { key: 'hugDay', label: '허그데이', emoji: '🤗', when: solar('12-14'), colors: ['orange', 'rose'], particle: 'heart' },
  { key: 'christmas', label: '크리스마스', emoji: '🎄', when: solar('12-18', '12-25'), colors: ['red', 'green'], particle: 'snow' },
  { key: 'yearEnd', label: '연말', emoji: '🎆', when: solar('12-26', '12-31'), colors: ['indigo', 'gold'], particle: 'firework' },

  // 예) 내 생일처럼 나만의 날을 넣고 싶으면 아래처럼 한 줄 추가하면 된다.
  // { key: 'myBirthday', label: '생일', emoji: '🎂', when: solar('07-07'), colors: ['pink', 'amber'], particle: 'balloon' },
];

/* ─────────────────────────────────────────────
 * ② 시즌 (한두 주)
 * ───────────────────────────────────────────── */
export const SEASON_THEMES = [
  { key: 'strawberry', label: '딸기 철', emoji: '🍓', when: solar('01-11', '01-19'), colors: ['rose', 'green'], particle: 'confetti', particleChars: ['🍓'] },
  { key: 'graduation', label: '졸업 시즌', emoji: '🎓', when: solar('02-10', '02-18'), colors: ['navy', 'gold'], particle: 'confetti', particleChars: ['🎓', '🎉', '💐'] },
  { key: 'newSemester', label: '새 학기', emoji: '🎒', when: solar('03-02', '03-08'), colors: ['sky', 'amber'], particle: 'confetti', particleChars: ['✏️', '📚', '🎒'] },
  { key: 'cherryBlossom', label: '벚꽃 철', emoji: '🌸', when: solar('03-28', '04-10'), colors: ['pink', 'rose'], particle: 'petal' },
  { key: 'roseSeason', label: '장미 철', emoji: '🥀', when: solar('05-22', '05-30'), colors: ['rose', 'green'], particle: 'flower', particleChars: ['🌹'] },
  { key: 'firefly', label: '반딧불이 철', emoji: '✨', when: solar('06-10', '06-18'), colors: ['lime', 'indigo'], particle: 'firefly' },
  { key: 'rainySeason', label: '장마철', emoji: '☔', when: solar('06-25', '07-16'), colors: ['sky', 'slate'], particle: 'rain' },
  { key: 'vacation', label: '휴가철', emoji: '🏖️', when: solar('07-26', '08-06'), colors: ['cyan', 'amber'], particle: 'bubble' },
  { key: 'sunflower', label: '해바라기 철', emoji: '🌻', when: solar('08-16', '08-22'), colors: ['gold', 'green'], particle: 'flower', particleChars: ['🌻'] },
  { key: 'readingSeason', label: '독서의 계절', emoji: '📖', when: solar('09-01', '09-07'), colors: ['brown', 'amber'], particle: 'none' },
  { key: 'cosmos', label: '코스모스 철', emoji: '🌼', when: solar('09-14', '09-21'), colors: ['fuchsia', 'pink'], particle: 'flower', particleChars: ['🌸', '🌼'] },
  { key: 'autumnLeaves', label: '단풍 철', emoji: '🍁', when: solar('10-14', '10-22'), colors: ['orange', 'red'], particle: 'leaf' },
  { key: 'kimjang', label: '김장철', emoji: '🥬', when: solar('11-18', '11-24'), colors: ['red', 'green'], particle: 'confetti', particleChars: ['🥬', '🌶️'] },
  { key: 'bungeoppang', label: '붕어빵 철', emoji: '🐟', when: solar('12-01', '12-06'), colors: ['amber', 'brown'], particle: 'none' },
];

/* ─────────────────────────────────────────────
 * ③ 24절기 (바탕 테마)
 *
 * 절기 시작일은 해마다 하루쯤 달라지지만, 여기서는 가장 흔한 날짜로 고정해 둔다.
 * 24개를 이으면 1년이 빈 날 없이 채워지므로, 위의 ①② 에 걸리지 않는 날은 항상 이 중 하나가 적용된다.
 * ───────────────────────────────────────────── */
export const SOLAR_TERM_THEMES = [
  // ── 겨울 ──
  { key: 'sohan', label: '소한', emoji: '🥶', when: solar('01-05', '01-19'), colors: ['sky', 'indigo'], particle: 'snow' },
  { key: 'daehan', label: '대한', emoji: '🧊', when: solar('01-20', '02-03'), colors: ['blue', 'slate'], particle: 'snow' },

  // ── 봄 ──
  { key: 'ipchun', label: '입춘', emoji: '🌱', when: solar('02-04', '02-18'), colors: ['lime', 'pink'], particle: 'sprout' },
  { key: 'usu', label: '우수', emoji: '💧', when: solar('02-19', '03-04'), colors: ['teal', 'sky'], particle: 'dew' },
  { key: 'gyeongchip', label: '경칩', emoji: '🐸', when: solar('03-05', '03-19'), colors: ['green', 'gold'], particle: 'sprout' },
  { key: 'chunbun', label: '춘분', emoji: '🌷', when: solar('03-20', '04-04'), colors: ['gold', 'pink'], particle: 'flower' },
  { key: 'cheongmyeong', label: '청명', emoji: '🌤️', when: solar('04-05', '04-19'), colors: ['sky', 'lime'], particle: 'petal' },
  { key: 'gogu', label: '곡우', emoji: '🌧️', when: solar('04-20', '05-04'), colors: ['emerald', 'sky'], particle: 'dew' },

  // ── 여름 ──
  { key: 'ipha', label: '입하', emoji: '🌿', when: solar('05-05', '05-20'), colors: ['green', 'teal'], particle: 'wind' },
  { key: 'soman', label: '소만', emoji: '🌾', when: solar('05-21', '06-05'), colors: ['lime', 'amber'], particle: 'wind' },
  { key: 'mangjong', label: '망종', emoji: '🚜', when: solar('06-06', '06-20'), colors: ['emerald', 'gold'], particle: 'none' },
  { key: 'haji', label: '하지', emoji: '☀️', when: solar('06-21', '07-06'), colors: ['orange', 'gold'], particle: 'none' },
  { key: 'soseo', label: '소서', emoji: '🎐', when: solar('07-07', '07-22'), colors: ['cyan', 'blue'], particle: 'none' },
  { key: 'daeseo', label: '대서', emoji: '🍉', when: solar('07-23', '08-06'), colors: ['red', 'green'], particle: 'none' },

  // ── 가을 ──
  { key: 'ipchu', label: '입추', emoji: '🍃', when: solar('08-07', '08-22'), colors: ['teal', 'amber'], particle: 'wind' },
  { key: 'cheoseo', label: '처서', emoji: '🦗', when: solar('08-23', '09-07'), colors: ['emerald', 'brown'], particle: 'none' },
  { key: 'baengno', label: '백로', emoji: '🌫️', when: solar('09-08', '09-22'), colors: ['teal', 'slate'], particle: 'dew' },
  { key: 'chubun', label: '추분', emoji: '🌗', when: solar('09-23', '10-07'), colors: ['amber', 'indigo'], particle: 'leaf' },
  { key: 'hallo', label: '한로', emoji: '🍂', when: solar('10-08', '10-22'), colors: ['brown', 'orange'], particle: 'leaf' },
  { key: 'sanggang', label: '상강', emoji: '🍁', when: solar('10-23', '11-06'), colors: ['red', 'amber'], particle: 'leaf' },

  // ── 겨울 ──
  { key: 'ipdong', label: '입동', emoji: '🧣', when: solar('11-07', '11-21'), colors: ['indigo', 'slate'], particle: 'wind' },
  { key: 'soseol', label: '소설', emoji: '🌨️', when: solar('11-22', '12-06'), colors: ['sky', 'slate'], particle: 'snow' },
  { key: 'daeseol', label: '대설', emoji: '☃️', when: solar('12-07', '12-21'), colors: ['blue', 'cyan'], particle: 'snow' },
  { key: 'dongji', label: '동지', emoji: '🥣', when: solar('12-22', '01-04'), colors: ['red', 'brown'], particle: 'snow' },
];

/* ─────────────────────────────────────────────
 * ④ 날짜와 상관없는 테마 (직접 골라야만 적용된다)
 * ───────────────────────────────────────────── */

// 블로그 원래 색 (핑크 → 보라). app/globals.css 의 기본값과 똑같다.
export const CLASSIC_THEME = { key: 'classic', label: '기본 핑크', emoji: '💗', when: null, colors: ['pink', 'violet'], particle: 'none' };

export const BASIC_THEMES = [CLASSIC_THEME];

/* ─────────────────────────────────────────────
 * 묶음 · 찾기
 * ───────────────────────────────────────────── */

/** 테마 선택 버튼에 보여 줄 묶음 (화면에 이 순서대로 나온다) */
export const THEME_GROUPS = [
  { title: '명절·기념일', themes: HOLIDAY_THEMES },
  { title: '시즌', themes: SEASON_THEMES },
  { title: '24절기', themes: SOLAR_TERM_THEMES },
  { title: '기본', themes: BASIC_THEMES },
];

/** 모든 테마. 앞에 있을수록 먼저 적용된다 */
export const ALL_THEMES = [...HOLIDAY_THEMES, ...SEASON_THEMES, ...SOLAR_TERM_THEMES, ...BASIC_THEMES];

/** 이름표(key)로 테마 찾기. 없으면 null */
export function findThemeByKey(key) {
  return ALL_THEMES.find(theme => theme.key === key) || null;
}

/** 그 날짜에 자동으로 적용할 테마 (겹치면 목록에서 가장 위에 있는 것) */
export function findThemeByDate(date) {
  return ALL_THEMES.find(theme => isRuleMatched(theme.when, date)) || CLASSIC_THEME;
}
