'use client';

import { useEffect, useRef } from 'react';
import { getPost } from '@/api/baseGet';
import dayjs from 'dayjs';
import { setWeather } from '@/redux/features/weatherSlice';
import { useAppDispatch, useAppSelector } from '@/redux/hooks';

export default function Weather() {
  const dispatch = useAppDispatch();

  // 날씨는 Redux(브라우저 localStorage 에 저장됨)에 보관한 값을 그대로 화면에 쓴다.
  // (예전에는 같은 값을 화면용 state 에 한 번 더 복사했는데, 두 값이 어긋날 수 있어서 Redux 하나로 통일)
  const reduxCity = useAppSelector(state => state.weather.city);
  const reduxWeather = useAppSelector(state => state.weather.weather);
  const reduxDate = useAppSelector(state => state.weather.date);
  const formattedDate = dayjs().format('M월 D일');

  // 이 화면에서 날씨 API 를 이미 불렀는지 (응답이 이상해도 무한 재호출하지 않도록 한 번만 부른다)
  const hasRequestedRef = useRef(false);

  useEffect(() => {
    const missingCity = !reduxCity;
    const missingWeather =
      !reduxWeather ||
      (typeof reduxWeather === 'object' && !reduxWeather.description);
    const isStale = reduxDate !== formattedDate || missingCity || missingWeather;

    // 오늘 날씨가 이미 저장되어 있거나, 이미 요청했으면 다시 부르지 않는다.
    if (!isStale || hasRequestedRef.current) {
      return;
    }
    hasRequestedRef.current = true;

    const loadWeather = async () => {
      try {
        // ※ 날씨 API 키는 백엔드에서만 사용한다. (예전처럼 NEXT_PUBLIC_WEATHER 로 브라우저에 키를 두지 않음)
        const res = await getPost('weather', {});
        dispatch(
          setWeather({
            city: res.city,
            weather: res.weather[0],
            date: formattedDate,
          })
        );
      } catch (error) {
        console.error('getWeather error:', error);
      }
    };
    loadWeather();
  }, [dispatch, reduxDate, reduxCity, reduxWeather, formattedDate]);

  return (
    <>
      지금 방문하신 {reduxCity || ''}
      <br />
      {formattedDate} 날씨는 {reduxWeather?.description} !
      <br />
      좋은 하루 되세요!
    </>
  );
}
