'use client';

import CountUp from '@/components/motion/CountUp';
import {
  SKILL_GROUPS,
  getCareerYears,
  getProjectCount,
} from '@/data/skillsData';
import styles from './introduction.module.css';

// 홈 첫 화면 아래쪽 숫자 3개 (경력 / 프로젝트 / 기술)
// ※ 경력 연수는 "오늘 날짜" 기준이라, 빌드할 때가 아니라 브라우저에서 계산하도록 클라이언트 컴포넌트로 둔다.
export default function HeroStats() {
  const skillCount = SKILL_GROUPS.reduce(
    (sum, group) => sum + group.skills.length,
    0
  );

  const stats = [
    { label: '개발 경력', end: getCareerYears(), suffix: '년+' },
    { label: '참여 프로젝트', end: getProjectCount(), suffix: '개' },
    { label: '다뤄 본 기술', end: skillCount, suffix: '개' },
  ];

  return (
    <div className={styles.stats}>
      {stats.map(stat => (
        <div key={stat.label} className={styles.statItem}>
          <div className={styles.statValue}>
            <CountUp end={stat.end} suffix={stat.suffix} />
          </div>
          <div className={styles.statLabel}>{stat.label}</div>
        </div>
      ))}
    </div>
  );
}
