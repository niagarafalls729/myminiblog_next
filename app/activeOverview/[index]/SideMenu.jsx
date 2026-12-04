'use client';

import { usePathname, useRouter } from 'next/navigation';
import styles from './SideMenu.module.css';

// 왼쪽 메뉴 목록
// - path  : 이동할 주소
// - label : 메뉴 이름
// - desc  : 메뉴 아래 작은 설명
const MENU_ITEMS = [
  {
    path: '/activeOverview/Project',
    emoji: '😎',
    label: '참여 프로젝트',
    desc: '경력과 프로젝트 이야기',
  },
  {
    path: '/activeOverview/Skills',
    emoji: '🛠️',
    label: '기술 스택',
    desc: '써 본 기술과 사용처',
  },
  {
    path: '/activeOverview/Architecture',
    emoji: '🏗️',
    label: '블로그 구조',
    desc: '이 블로그는 이렇게 만들었어요',
  },
  {
    path: '/activeOverview/Github',
    emoji: '😄',
    label: '블로그 변경 이력',
    desc: 'GitHub 커밋 기록',
  },
  // 공부 일지는 아직 준비 중이라 숨겨 둔다.
  // { path: '/activeOverview/StudyHistory', emoji: '🙂', label: '공부 일지', desc: '' },
];

// 메뉴를 누르면 주소만 바꾼다. (보여줄 화면은 page.jsx 가 주소를 보고 정한다)
export default function SideMenu() {
  const router = useRouter();
  const pathname = usePathname();

  return (
    <nav className={styles.menu} aria-label="나의 여정 메뉴">
      <p className={styles.menuTitle}>My Journey</p>
      {MENU_ITEMS.map(item => {
        const isActive = pathname === item.path;
        return (
          <button
            key={item.path}
            className={`${styles.menuItem} ${isActive ? styles.active : ''}`}
            onClick={() => router.push(item.path)}
            aria-current={isActive ? 'page' : undefined}
          >
            <span className={styles.emoji}>{item.emoji}</span>
            <span className={styles.text}>
              <span className={styles.label}>{item.label}</span>
              <span className={styles.desc}>{item.desc}</span>
            </span>
          </button>
        );
      })}
    </nav>
  );
}
