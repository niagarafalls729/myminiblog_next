'use client';

import PageHeader from '@/components/layout/PageHeader';
import { CAREER } from '@/data/careerData';
import {
  SKILL_GROUPS,
  findAllUsages,
  getCareerYears,
  getProjectCount,
} from '@/data/skillsData';
import styles from './Skills.module.css';

// 기술 스택 화면
// ※ 기술 목록은 data/skillsData.js, 사용한 프로젝트는 data/careerData.js 에서 자동으로 찾는다.
//
// 화면 구성
//   1) 숫자 요약 카드 4개
//   2) 분류(Backend, Database ...)별 섹션
//      - 섹션 머리: 아이콘 + 분류 이름 + 기술 개수
//      - 기술 카드: 기술 이름 + "N곳" 배지 + 사용한 곳 목록(회사 프로젝트 / 이 블로그)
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

      {/* 1) 숫자 요약 카드 */}
      <div className={styles.summary}>
        {summary.map(item => (
          <div key={item.label} className={styles.summaryCard}>
            <div className={styles.summaryValue}>{item.value}</div>
            <div className={styles.summaryLabel}>{item.label}</div>
          </div>
        ))}
      </div>

      {/* 2) 분류별 기술 카드 */}
      {SKILL_GROUPS.map(group => (
        <section key={group.title} className={styles.group}>
          <header className={styles.groupHead}>
            <span className={styles.groupIcon} aria-hidden="true">
              {group.emoji}
            </span>
            <h2 className={styles.groupTitle}>{group.title}</h2>
            <span className={styles.groupCount}>
              {group.skills.length}개 기술
            </span>
          </header>

          <div className={styles.skillGrid}>
            {group.skills.map(skill => (
              <SkillCard key={skill.name} skill={skill} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

// 기술 카드 하나
function SkillCard({ skill }) {
  const usages = findAllUsages(skill);

  return (
    <div className={styles.skillCard}>
      <div className={styles.skillTop}>
        <div className={styles.skillName}>{skill.name}</div>
        <span className={styles.usageCount}>{usages.length}곳</span>
      </div>

      <div className={styles.usedLabel}>사용한 곳</div>
      <ul className={styles.usedList}>
        {usages.map(usage => (
          <li
            key={usage.fullName}
            className={styles.usedItem}
            // 짧은 이름으로 보여줄 때도 마우스를 올리면 전체 이름이 보이도록
            title={
              usage.company
                ? `${usage.company} · ${usage.fullName}`
                : usage.fullName
            }
          >
            {/* 회사 프로젝트는 꽉 찬 점, 이 블로그 같은 개인 사용처는 속이 빈 점으로 구분 */}
            <span
              className={usage.company ? styles.dotWork : styles.dotPersonal}
              aria-hidden="true"
            />
            <span className={styles.usedName}>{usage.label}</span>
            {usage.company && (
              <span className={styles.usedCompany}>{usage.company}</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
