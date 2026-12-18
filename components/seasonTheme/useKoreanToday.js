'use client';

/**
 * 오늘의 한국 날짜 { year, month, day } 를 돌려주는 훅
 *
 * 페이지를 켜 둔 채로 자정이 지나면 날짜가 바뀌어야 하므로,
 * 1분마다 (그리고 다른 탭에 갔다가 돌아왔을 때) 날짜를 다시 확인한다.
 * 날짜가 그대로면 화면을 다시 그리지 않는다.
 */
import { useEffect, useState } from 'react';
import { getKoreanToday, isSameDay } from './themeDates';

const CHECK_INTERVAL_MS = 60 * 1000;

export default function useKoreanToday() {
  const [today, setToday] = useState(() => getKoreanToday());

  useEffect(() => {
    const checkDate = () => {
      const now = getKoreanToday();
      // 날짜가 같으면 예전 값을 그대로 돌려줘서 다시 그리지 않게 한다
      setToday(previous => (isSameDay(previous, now) ? previous : now));
    };

    const timer = setInterval(checkDate, CHECK_INTERVAL_MS);
    document.addEventListener('visibilitychange', checkDate);

    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', checkDate);
    };
  }, []);

  return today;
}
