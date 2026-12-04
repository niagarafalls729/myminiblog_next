import styles from './career.module.css';
import { CAREER } from '@/data/careerData';
import Reveal from '@/components/motion/Reveal';

// ※ 경력 내용은 data/careerData.js 에 적혀 있다. (예전에는 DB 에서 불러왔음)
//   내용을 고치려면 그 파일만 수정하면 된다.
//
// 화면 구조 (세로 타임라인)
//   ● 회사 (기간, 프로젝트 수)
//   │  ○ [프로젝트 카드]  ← 오른쪽 위에 대표 성과(highlight) 큰 숫자
//   │  ○ [프로젝트 카드]
//   ● 다음 회사 ...

// 성과 한 줄 (세부 내용이 있으면 아래에 작은 목록으로 보여준다)
function AchievementItem({ item }) {
  // 문자열이면 세부 내용 없이 한 줄만
  if (typeof item === 'string') {
    return <li>{item}</li>;
  }

  return (
    <li>
      {item.text}
      <ul className={styles.detailList}>
        {item.details.map(detail => (
          <li key={detail}>{detail}</li>
        ))}
      </ul>
    </li>
  );
}

// 프로젝트 카드 한 장
function ProjectCard({ project }) {
  return (
    <article className={styles.projectCard}>
      {/* 타임라인 위 작은 동그라미 */}
      <span className={styles.projectDot} aria-hidden="true"></span>

      {/* 제목 줄: 이름·기간 + 오른쪽 대표 성과 */}
      <div className={styles.projectTop}>
        <div>
          <h2 className={styles.projectName}>{project.name}</h2>
          <p className={styles.projectPeriod}>{project.period}</p>
          {project.link && (
            <a
              className={styles.projectLink}
              href={project.link}
              target="_blank"
              rel="noopener noreferrer"
            >
              {project.link.replace(/^https?:\/\//, '').replace(/\/$/, '')} ↗
            </a>
          )}
        </div>

        {project.highlight && (
          <div className={styles.highlight}>
            <div className={styles.highlightValue}>
              {project.highlight.value}
            </div>
            <div className={styles.highlightLabel}>
              {project.highlight.label}
            </div>
          </div>
        )}
      </div>

      <h3 className={styles.sectionTitle}>개요</h3>
      <ul className={styles.list}>
        {project.overview.map(line => (
          <li key={line}>{line}</li>
        ))}
      </ul>

      <h3 className={styles.sectionTitle}>성과</h3>
      <ul className={styles.list}>
        {project.achievements.map((item, index) => (
          <AchievementItem key={index} item={item} />
        ))}
      </ul>

      <div className={styles.stackList}>
        {project.stack.map(tech => (
          <span key={tech} className={styles.stackChip}>
            {tech}
          </span>
        ))}
      </div>
    </article>
  );
}

// 회사별 경력 타임라인
export default function Career() {
  return (
    <div className={styles.timeline}>
      {CAREER.map(company => (
        <section key={company.company} className={styles.company}>
          {/* 회사 이름 + 재직 기간 */}
          <Reveal>
            <div className={styles.companyHead}>
              <span className={styles.companyDot} aria-hidden="true"></span>
              <p className={styles.companyPeriod}>{company.period}</p>
              <h1 className={styles.companyName}>{company.company}</h1>
              <p className={styles.projectCount}>
                프로젝트 {company.projects.length}개
              </p>
            </div>
          </Reveal>

          {/* 그 회사에서 한 프로젝트들 */}
          <div className={styles.projects}>
            {company.projects.map(project => (
              <Reveal key={project.name}>
                <ProjectCard project={project} />
              </Reveal>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
