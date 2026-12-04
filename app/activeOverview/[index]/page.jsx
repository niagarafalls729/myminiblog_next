'use client';

import { usePathname } from 'next/navigation';
import styles from './activeOverview.module.css';
import Github from '@/app/activeOverview/[index]/Github';
import StudyHistory from '@/app/activeOverview/[index]/StudyHistory';
import Project from '@/app/activeOverview/[index]/Project';
import Skills from '@/app/activeOverview/[index]/Skills';
import Architecture from '@/app/activeOverview/[index]/Architecture';
import SideMenu from '@/app/activeOverview/[index]/SideMenu';
import useIsClient from '@/hooks/useIsClient';

// 주소 마지막 부분(/activeOverview/○○○)에 따라 보여줄 화면
// (목록에 없는 주소면 Project 를 보여준다)
const PAGE_COMPONENTS = {
  Project: Project,
  Skills: Skills,
  Architecture: Architecture,
  Github: Github,
  StudyHistory: StudyHistory,
};

export default function History() {
  // 브라우저에서 그리는 중인지 (서버 렌더링 때는 false)
  const isMounted = useIsClient();
  const pathname = usePathname();

  // 보여줄 화면은 주소에서 바로 계산한다.
  // (SideMenu 는 router.push 로 주소만 바꾸므로 따로 상태를 둘 필요가 없다)
  const pageName = pathname.replace('/activeOverview/', '');
  const PageComponent = PAGE_COMPONENTS[pageName] || Project;

  return (
    <>
      {isMounted && (
        <>
          <div className={styles['wrap']}>
            <div className={styles['left']}>
              <SideMenu />
            </div>
            <div className={styles['center']}>
              <PageComponent />
            </div>
            <div className={styles['right']}></div>
          </div>
        </>
      )}
    </>
  );
}
