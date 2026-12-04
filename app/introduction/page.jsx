import styles from './introduction.module.css';

import Link from 'next/link';
import Weather from '@/app/introduction/weather';
import Visit from '@/app/introduction/visit';
import HeroStats from '@/app/introduction/HeroStats';
import BaseDial from '@/components/dial/BaseDial';
import TypedText from '@/components/typed/index';
import Reveal from '@/components/motion/Reveal';
import { getFeaturedProjects } from '@/data/careerData';
import { PORTFOLIO_PDF } from '@/data/siteData';

// 이름 아래에서 한 줄씩 타이핑되며 바뀌는 문구
const ROLE_TEXTS = [
  'Full-stack Developer',
  '화면부터 서버·DB·배포까지 만드는 개발자',
  '문제를 끝까지 파고드는 개발자',
];

export default function Introduction() {
  // 홈 "대표 성과" 카드 (data/careerData.js 의 highlight 값을 사용)
  const featuredProjects = getFeaturedProjects();

  return (
    <>
      {/* ───────── 첫 화면 (Hero) ───────── */}
      <section className={styles.hero}>
        {/* 움직이는 배경 (빛 번짐 3개 + 점 격자) - 장식용이라 화면 읽기 프로그램에서는 숨긴다 */}
        <div className={styles.heroBg} aria-hidden="true">
          <span className={`${styles.blob} ${styles.blobPink}`}></span>
          <span className={`${styles.blob} ${styles.blobViolet}`}></span>
          <span className={`${styles.blob} ${styles.blobPeach}`}></span>
          <div className={styles.grid}></div>
        </div>

        <div className={styles.heroInner}>
          {/* 지금 상태 */}
          <p className={`${styles.statusChip} ${styles.fadeUp}`}>
            <span className={styles.liveDot}></span>
            MDS테크 재직중 · Full-stack Developer
          </p>

          {/* 인사 + 이름 */}
          <h1 className={`${styles.title} ${styles.fadeUp} ${styles.delay1}`}>
            안녕하세요!
            <br />
            <span className={styles.nameGradient}>김지수</span>입니다
            <span className={styles['pin_point']}>.</span>
          </h1>

          {/* 타이핑 문구 */}
          <div className={`${styles.typedLine} ${styles.fadeUp} ${styles.delay2}`}>
            <span className={styles.typedPrefix}>&gt;</span>
            <TypedText setText={ROLE_TEXTS} />
          </div>

          {/* 오늘 날씨 인사 */}
          <p className={`${styles.weather} ${styles.fadeUp} ${styles.delay3}`}>
            <Weather />
          </p>

          {/* 바로가기 버튼 */}
          <div className={`${styles['cta_row']} ${styles.fadeUp} ${styles.delay3}`}>
            <Link href="/activeOverview/Project" className="btn-brand">
              저의 참여 프로젝트 보기 👉
            </Link>
            {/* 포트폴리오 PDF 내려받기 */}
            <a
              href={PORTFOLIO_PDF.url}
              download={PORTFOLIO_PDF.downloadName}
              className="btn-ghost"
            >
              📄 포트폴리오 PDF
            </a>
            <Link href="/guestBook" className="btn-ghost">
              방명록 남기기
            </Link>
          </div>

          {/* 터미널 모드 안내 */}
          <p className={`${styles.terminalHint} ${styles.fadeUp} ${styles.delay3}`}>
            <kbd>Ctrl</kbd> + <kbd>K</kbd> 를 눌러 터미널로 둘러보세요
          </p>

          {/* 숫자 요약 (화면에 보이면 숫자가 올라간다) */}
          <div className={`${styles.fadeUp} ${styles.delay4}`}>
            <HeroStats />
          </div>
        </div>

        {/* 아래로 스크롤 안내 */}
        <a href="#about" className={styles.scrollHint}>
          <span>SCROLL</span>
          <span className={styles.scrollLine}></span>
        </a>
      </section>

      {/* ───────── 소개 ───────── */}
      <section id="about" className={styles.section}>
        <Reveal>
          <p className={styles.sectionEyebrow}>About me</p>
          <h2 className={styles.sectionTitle}>
            화면부터 서버, DB, 배포까지 직접 만듭니다
          </h2>
          <p className={styles['about_me']}>
            저는 7년 이상 웹 서비스를 만들어 온 풀스택 개발자입니다.
            <br /> 화면(Next.js, Vue)부터 API 서버(Spring, Node.js), DB(Oracle,
            Redis), 배포·인프라(AWS·NCP, Docker, Nginx)까지 직접 다룹니다.
            <br /> 중복 결제, 매일 반복되던 서버 다운처럼 서비스를 멈추게 하는
            문제를 원인까지 파고들어 해결해 왔습니다.
            <br /> 지금 보고 계신 이 블로그도 Next.js, Node.js, Oracle, PM2,
            Nginx 로 기획부터 배포·운영까지 혼자 만들고 있습니다.
          </p>
          {/* 방문자 수 */}
          <Visit />
        </Reveal>
      </section>

      {/* ───────── 대표 성과 ───────── */}
      <section className={styles.section}>
        <Reveal>
          <p className={styles.sectionEyebrow}>Highlights</p>
          <h2 className={styles.sectionTitle}>이런 문제들을 해결해 왔어요</h2>
        </Reveal>

        <div className={styles.featuredGrid}>
          {featuredProjects.map((project, index) => (
            <Reveal key={project.name} delay={index * 120}>
              <Link href="/activeOverview/Project" className={styles.featuredCard}>
                <div className={styles.featuredValue}>
                  {project.highlight.value}
                </div>
                <div className={styles.featuredLabel}>
                  {project.highlight.label}
                </div>
                {/* 회사(작게) → 프로젝트 이름 순서로 세로 배치 */}
                <div className={styles.featuredFooter}>
                  <span className={styles.featuredCompany}>
                    {project.company}
                  </span>
                  <span className={styles.featuredName}>{project.name}</span>
                </div>
                <div className={styles.featuredStack}>
                  {project.stack.slice(0, 3).map(tech => (
                    <span key={tech}>{tech}</span>
                  ))}
                </div>
                <span className={styles.featuredArrow} aria-hidden="true">
                  ↗
                </span>
              </Link>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ───────── 마지막 안내 띠 ───────── */}
      <section className={styles.section}>
        <Reveal>
          <div className={styles.ctaBand}>
            <div>
              <h2 className={styles.ctaTitle}>더 궁금하신 점이 있으신가요?</h2>
              <p className={styles.ctaDesc}>
                경력과 기술 스택을 자세히 보시거나, 방명록에 한마디 남겨주세요.
              </p>
            </div>
            <div className={styles['cta_row']}>
              <Link href="/activeOverview/Project" className="btn-brand">
                경력 보기
              </Link>
              <Link href="/activeOverview/Skills" className="btn-ghost">
                기술 스택
              </Link>
            </div>
          </div>
        </Reveal>
      </section>

      <BaseDial />
    </>
  );
}
