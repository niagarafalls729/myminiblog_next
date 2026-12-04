'use client';

import PageHeader from '@/components/layout/PageHeader';
import { CAREER } from '@/data/careerData';
import {
  SKILL_GROUPS,
  findProjectsUsingSkill,
  getCareerYears,
  getProjectCount,
} from '@/data/skillsData';
import styles from './Skills.module.css';

// 기술 스택 화면
// ※ 기술 목록은 data/skillsData.js, 사용한 프로젝트는 data/careerData.js 에서 자동으로 찾는다.
export default function Skills() {
  // 맨 위 숫자 카드
  const skillCount = SKILL_GROUPS.reduce(
    (sum, group) => sum + group.skills.length,
    0
  );
  const summary = [
    { label: '개발 경력', value: `${getCareerYears()}년+` },
    { label: '거쳐 온 회사', value: `${CAREER.length}곳` },
    { label: '참여 프로젝트', value: `${getProjectCount()}개` },
    { label: '다뤄 본 기술', value: `${skillCount}개` },
  ];

  return (
    <div className={styles.wrap}>
      <PageHeader
        eyebrow="Skills"
        title="기술 스택"
        description="백엔드·DB·인프라부터 프론트엔드까지, 실무 프로젝트와 이 블로그에서 직접 사용해 본 기술들입니다. 기술마다 어디에 썼는지 함께 적었어요."
      />

      {/* 숫자 요약 카드 */}
      <div className={styles.summary}>
        {summary.map(item => (
          <div key={item.label} className={styles.summaryCard}>
            <div className={styles.summaryValue}>{item.value}</div>
            <div className={styles.summaryLabel}>{item.label}</div>
          </div>
        ))}
      </div>

      {/* 분류별 기술 카드 */}
      {SKILL_GROUPS.map(group => (
        <section key={group.title} className={styles.group}>
          <h2 className={styles.groupTitle}>
            <span>{group.emoji}</span> {group.title}
          </h2>

          <div className={styles.skillGrid}>
            {group.skills.map(skill => {
              // 사용한 곳 = 경력 프로젝트 + 따로 적은 사용처(이 블로그 등)
              const usedIn = [
                ...findProjectsUsingSkill(skill),
                ...(skill.extra || []),
              ];
              return (
                <div key={skill.name} className={styles.skillCard}>
                  <div className={styles.skillName}>{skill.name}</div>
                  <div className={styles.usedIn}>
                    {usedIn.map(name => (
                      <span key={name} className={styles.usedChip}>
                        {name}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
