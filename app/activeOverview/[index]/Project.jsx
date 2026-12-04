'use client';

import useIsClient from '@/hooks/useIsClient';
import styles from './activeOverview.module.css';
import Career from '@/app/introduction/career';
import PageHeader from '@/components/layout/PageHeader';

export default function Proejct() {
  // 브라우저에서 그리는 중인지 (서버 렌더링 때는 false)
  const isMounted = useIsClient();

  return (
    <>
      {isMounted && (
        <>
          <div className={styles['project_wrap']}>
            <PageHeader
              eyebrow="Experience"
              title="경력사항"
              description="화면부터 API 서버, DB, 배포까지 풀스택으로 참여한 회사와 프로젝트, 그 안에서 해결한 문제들입니다."
            />
            <Career></Career>

            {/* 연락처 카드 */}
            <section className={styles['contact_card']}>
              <p className={styles['contact_eyebrow']}>Contact</p>
              <h3 className={styles['contact_title']}>
                제 포트폴리오를 확인해 주셔서 감사합니다.
              </h3>
              <p className={styles['contact_desc']}>
                어떠한 질문이나 제안이 있으시면 언제든지 연락 주시기 바랍니다.
              </p>
              <div className={styles['contact_links']}>
                <a href="tel:010-9898-9845" className="btn-ghost">
                  👻 010-9898-9845
                </a>
                <a href="mailto:wltn729@gmail.com" className="btn-brand">
                  👌 wltn729@gmail.com
                </a>
              </div>
            </section>
          </div>
        </>
      )}
    </>
  );
}
