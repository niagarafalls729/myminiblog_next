'use client';

import PageHeader from '@/components/layout/PageHeader';
import styles from './Architecture.module.css';

// 요청이 흘러가는 순서 (왼쪽 → 오른쪽)
const FLOW_STEPS = [
  {
    emoji: '🌐',
    title: '브라우저',
    desc: 'PC · 모바일 반응형 화면',
  },
  {
    emoji: '⚛️',
    title: 'Next.js 프론트',
    desc: '화면 렌더링 · GitHub 커밋 API 라우트',
  },
  {
    emoji: '🟢',
    title: 'Node.js API 서버',
    desc: 'Express · Nginx 뒤에서 PM2 로 실행',
  },
  {
    emoji: '🗄️',
    title: 'Oracle DB',
    desc: '방명록 · 회원 · 실베 게시글 저장',
  },
];

// 프론트엔드 / 백엔드에서 쓰는 주요 기술
const STACK_COLUMNS = [
  {
    title: 'Frontend',
    items: [
      { name: 'Next.js 16', desc: 'App Router, Turbopack' },
      { name: 'React 19', desc: '화면 컴포넌트' },
      { name: 'Redux Toolkit', desc: '로그인·다크모드 상태 (redux-persist 로 유지)' },
      { name: 'Tailwind CSS 4 + CSS Modules', desc: '공통 디자인 토큰 기반 스타일' },
      { name: 'react-quill-new', desc: '글쓰기 에디터 (이미지 붙여넣기 업로드)' },
      { name: 'DOMPurify', desc: '게시글 HTML 을 그리기 전에 위험한 코드 제거' },
    ],
  },
  {
    title: 'Backend',
    items: [
      { name: 'Node.js + Express 5', desc: 'REST API 서버' },
      { name: 'oracledb', desc: 'Oracle DB 연결 (Thin 모드)' },
      { name: 'multer', desc: '이미지 업로드 (형식·용량 제한)' },
      { name: 'node-cron', desc: '정해진 시간마다 크롤러 실행' },
      { name: 'Puppeteer + Cheerio', desc: '실시간 베스트 게시글 수집' },
      { name: 'Nginx + PM2', desc: '리버스 프록시 · 프로세스 관리' },
    ],
  },
];

// 지금까지 블로그를 다듬으면서 손본 것들
const IMPROVEMENTS = [
  '게시글·댓글 화면의 XSS(스크립트 삽입) 방지 - DOMPurify 로 HTML 정화',
  '글 수정·삭제 비밀번호를 화면이 아닌 서버에서 확인하도록 변경',
  'GitHub 토큰을 서버에만 두고 브라우저로 내려보내지 않도록 변경',
  '이미지 업로드 형식(jpg, png, gif, webp)과 용량(10MB) 제한',
  '프론트·백엔드 라이브러리 전체 최신 버전으로 업데이트 (React 19, Next.js 16, Express 5)',
  'React 19 ESLint 규칙 기준 경고 0건 정리',
  '전체 페이지 디자인을 하나의 디자인 토큰으로 통일 (라이트 / 다크 / 모바일)',
];

// 블로그 구조 소개 화면
export default function Architecture() {
  return (
    <div className={styles.wrap}>
      <PageHeader
        eyebrow="Architecture"
        title="블로그 구조"
        description="지금 보고 계신 이 블로그는 프론트엔드부터 서버, DB, 배포까지 직접 만들고 운영하고 있습니다."
      />

      {/* 요청 흐름 */}
      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>요청 흐름</h2>
        <div className={styles.flow}>
          {FLOW_STEPS.map((step, index) => (
            <div key={step.title} className={styles.flowItem}>
              <div className={styles.flowCard}>
                <div className={styles.flowEmoji}>{step.emoji}</div>
                <div className={styles.flowTitle}>{step.title}</div>
                <div className={styles.flowDesc}>{step.desc}</div>
              </div>
              {/* 마지막 칸 뒤에는 화살표를 그리지 않는다 */}
              {index < FLOW_STEPS.length - 1 && (
                <div className={styles.arrow} aria-hidden="true">
                  →
                </div>
              )}
            </div>
          ))}
        </div>
        <p className={styles.note}>
          🕷️ 실베 게시판은 API 서버의 크롤러가 node-cron 일정에 맞춰 게시글을
          모아 DB 에 저장하고, 화면은 저장된 글을 읽어서 보여줍니다.
        </p>
      </section>

      {/* 사용 기술 */}
      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>사용 기술</h2>
        <div className={styles.stackColumns}>
          {STACK_COLUMNS.map(column => (
            <div key={column.title} className={styles.stackCard}>
              <h3 className={styles.stackTitle}>{column.title}</h3>
              <ul className={styles.stackList}>
                {column.items.map(item => (
                  <li key={item.name}>
                    <strong>{item.name}</strong>
                    <span>{item.desc}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* 개선 기록 */}
      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>최근 개선 기록</h2>
        <ul className={styles.improveList}>
          {IMPROVEMENTS.map(item => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
