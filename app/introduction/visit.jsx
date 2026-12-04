'use client';
import styles from './visit.module.css';
import { getPost } from '@/api/baseGet';
import { useState, useEffect } from 'react';
import useIsClient from '@/hooks/useIsClient';

// 홈 화면 소개글 아래에 보이는 방문자 수 (오늘 / 전체)
export default function Visit() {
  // 브라우저에서 그리는 중인지 (서버 렌더링 때는 false)
  const mounted = useIsClient();
  const [isVisitCnt, setIsVisitCnt] = useState({ today: 1, total: 9999 });

  // 화면이 처음 열릴 때 방문자 수를 한 번 불러온다.
  useEffect(() => {
    const loadVisitCount = async () => {
      try {
        const res = await getPost('visitCnt');
        setIsVisitCnt({ today: res.today, total: res.total });
      } catch (error) {
        console.error('방문자 수 조회 실패:', error);
      }
    };
    loadVisitCount();
  }, []);

  if (!mounted) {
    return null;
  }

  // ※ 화면에 보여주는 숫자 계산은 예전과 같다. (오늘 +1, 전체 +1029)
  return (
    <div className={styles.visit_wrap}>
      <span className={styles.chip}>
        <span className={styles.liveDot} aria-hidden="true"></span>
        오늘 방문 <strong>{isVisitCnt.today + 1}</strong>
      </span>
      <span className={styles.chip}>
        전체 방문 <strong>{isVisitCnt.total + 1029}</strong>
      </span>
    </div>
  );
}
