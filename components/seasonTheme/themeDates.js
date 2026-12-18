/**
 * 시즌 테마의 "언제 적용할지" 규칙
 *
 * 규칙은 두 가지다. themeList.js 에서 테마마다 when 에 적는다.
 *
 *  1) 양력 날짜     solar('10-09')                → 매년 10월 9일 하루
 *                   solar('12-18', '12-25')       → 매년 12월 18일 ~ 25일
 *                   solar('12-22', '01-04')       → 해를 넘기는 기간도 그대로 적으면 된다
 *
 *  2) 음력 날짜     lunar('08-15')                → 음력 8월 15일 하루 (추석 당일)
 *                   lunar('01-01', { daysBefore: 1, daysAfter: 1 })
 *                                                 → 음력 1월 1일과 그 전날·다음날 (설 연휴)
 *
 * 음력은 브라우저에 들어 있는 한국 음력 달력(Intl 의 'dangi' = 단기력)으로 계산한다.
 * 그래서 해마다 날짜 표를 손으로 고칠 필요가 없다.
 * (2025 ~ 2030년 설날·추석·부처님오신날이 실제 날짜와 맞는 것을 확인했다)
 *
 * 날짜는 방문자 컴퓨터의 시간대와 상관없이 항상 한국 날짜 기준이다.
 */
// 한국 시각 계산은 "우리 동네" 화면이 쓰는 함수를 같이 쓴다. (그 파일은 three.js 를 불러오지 않는다)
import { getKstParts } from '@/components/town/scene/liveConditions';

const DAY_MS = 24 * 60 * 60 * 1000;

/* ─────────────────────────────────────────────
 * 날짜 다루기 (날짜 하나 = { year, month, day })
 * ───────────────────────────────────────────── */

/** 지금(또는 주어진 시각)의 한국 날짜 */
export function getKoreanToday(now = new Date()) {
  const { year, month, day } = getKstParts(now);
  return { year, month, day };
}

export function isSameDay(a, b) {
  return a.year === b.year && a.month === b.month && a.day === b.day;
}

// 날짜 → 그날 한국 시각 낮 12시의 Date (음력 계산과 날짜 더하기에 쓴다. 한국 낮 12시 = UTC 03시)
function toKoreanNoon(date) {
  return new Date(Date.UTC(date.year, date.month - 1, date.day, 3));
}

// 날짜에서 며칠 앞뒤의 날짜
function addDays(date, days) {
  return getKoreanToday(new Date(toKoreanNoon(date).getTime() + days * DAY_MS));
}

/* ─────────────────────────────────────────────
 * 음력
 * ───────────────────────────────────────────── */

// 음력 달력을 지원하지 않는 환경이면 null (그러면 음력 테마만 적용되지 않는다)
function createLunarFormatter() {
  try {
    const formatter = new Intl.DateTimeFormat('en-u-ca-dangi', {
      timeZone: 'Asia/Seoul',
      month: 'numeric',
      day: 'numeric',
    });
    return formatter.resolvedOptions().calendar === 'dangi' ? formatter : null;
  } catch {
    return null;
  }
}

// 처음 쓸 때 한 번만 만든다. (undefined = 아직 안 만듦)
let lunarFormatter;

/**
 * 양력 날짜 → 음력 날짜 { month, day, isLeapMonth }
 * 윤달이면 isLeapMonth 가 true 다. (명절은 윤달이 아닌 달에만 지낸다)
 */
export function getLunarDate(date) {
  if (lunarFormatter === undefined) lunarFormatter = createLunarFormatter();
  if (!lunarFormatter) return null;

  const parts = lunarFormatter.formatToParts(toKoreanNoon(date));
  const monthText = parts.find(part => part.type === 'month').value; // 보통 '8', 윤달이면 '6bis'
  const dayText = parts.find(part => part.type === 'day').value;

  return {
    month: parseInt(monthText, 10),
    day: parseInt(dayText, 10),
    isLeapMonth: !/^\d+$/.test(monthText),
  };
}

/* ─────────────────────────────────────────────
 * 규칙 만들기
 * ───────────────────────────────────────────── */

// '12-25' → { month: 12, day: 25 }
function parseMonthDay(text) {
  const [month, day] = text.split('-').map(Number);
  return { month, day };
}

/** 양력 날짜 규칙. to 를 생략하면 하루짜리 */
export function solar(from, to = from) {
  return { type: 'solar', from: parseMonthDay(from), to: parseMonthDay(to) };
}

/** 음력 날짜 규칙. daysBefore / daysAfter 로 앞뒤 며칠을 함께 넣을 수 있다 */
export function lunar(monthDay, { daysBefore = 0, daysAfter = 0 } = {}) {
  return { type: 'lunar', ...parseMonthDay(monthDay), daysBefore, daysAfter };
}

/* ─────────────────────────────────────────────
 * 규칙 검사
 * ───────────────────────────────────────────── */

// 월·일을 크기 비교하기 쉬운 숫자로 (12월 25일 → 1225)
function toMonthDayNumber({ month, day }) {
  return month * 100 + day;
}

function isSolarRuleMatched(rule, date) {
  const today = toMonthDayNumber(date);
  const from = toMonthDayNumber(rule.from);
  const to = toMonthDayNumber(rule.to);

  // 같은 해 안의 기간 (예: 3월 2일 ~ 3월 8일)
  if (from <= to) return today >= from && today <= to;
  // 해를 넘기는 기간 (예: 12월 22일 ~ 1월 4일)
  return today >= from || today <= to;
}

function isLunarRuleMatched(rule, date) {
  // 오늘이 "명절 며칠 전 ~ 며칠 뒤" 안에 있는지 보려면,
  // 오늘에서 며칠 옮긴 날 중에 명절 당일이 있는지 찾으면 된다.
  for (let offset = -rule.daysAfter; offset <= rule.daysBefore; offset++) {
    const lunarDate = getLunarDate(addDays(date, offset));
    if (!lunarDate) return false;

    const isTheDay = !lunarDate.isLeapMonth && lunarDate.month === rule.month && lunarDate.day === rule.day;
    if (isTheDay) return true;
  }
  return false;
}

/** 이 날짜에 규칙이 맞는지. 규칙이 없는(when: null) 테마는 날짜로는 절대 걸리지 않는다 */
export function isRuleMatched(rule, date) {
  if (!rule) return false;
  if (rule.type === 'solar') return isSolarRuleMatched(rule, date);
  if (rule.type === 'lunar') return isLunarRuleMatched(rule, date);
  return false;
}

/* ─────────────────────────────────────────────
 * 화면에 보여 줄 설명 (테마 선택 버튼의 말풍선)
 * ───────────────────────────────────────────── */

/** 규칙 → "매년 12월 18일 ~ 12월 25일" 같은 글 */
export function describeRule(rule) {
  if (!rule) return '직접 골라야 적용돼요';

  if (rule.type === 'solar') {
    const from = `${rule.from.month}월 ${rule.from.day}일`;
    const to = `${rule.to.month}월 ${rule.to.day}일`;
    return from === to ? `매년 ${from}` : `매년 ${from} ~ ${to}`;
  }

  if (rule.type === 'lunar') {
    const base = `음력 ${rule.month}월 ${rule.day}일`;
    const extras = [];
    if (rule.daysBefore > 0) extras.push(`${rule.daysBefore}일 전부터`);
    if (rule.daysAfter > 0) extras.push(`${rule.daysAfter}일 뒤까지`);
    return extras.length > 0 ? `${base} (${extras.join(' ')})` : base;
  }

  return '';
}
