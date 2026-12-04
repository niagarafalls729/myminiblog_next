import styles from './PageHeader.module.css';

/**
 * 페이지 맨 위 제목 영역 (모든 페이지가 같은 모양을 쓰도록 공통으로 만든 컴포넌트)
 *
 * 사용 예)
 *   <PageHeader
 *     eyebrow="Guestbook"          // 제목 위 작은 영문 라벨 (선택)
 *     title="방명록"                // 큰 제목
 *     description="설명 문구"       // 제목 아래 설명 (선택)
 *   >
 *     <Link className="btn-brand" href="...">글쓰기</Link>   // 오른쪽 버튼 영역 (선택)
 *   </PageHeader>
 *
 * 제목 끝의 핑크 점(.)은 홈 화면 "김지수입니다." 의 포인트를 그대로 가져온 것이다.
 */
export default function PageHeader({ eyebrow, title, description, children }) {
  return (
    <header className={styles.header}>
      <div className={styles.text}>
        {eyebrow && <p className={styles.eyebrow}>{eyebrow}</p>}
        <h1 className={styles.title}>
          {title}
          <span className={styles.dot}>.</span>
        </h1>
        {description && <p className={styles.description}>{description}</p>}
      </div>

      {/* 오른쪽 버튼 영역 (글쓰기 버튼 등) */}
      {children && <div className={styles.actions}>{children}</div>}
    </header>
  );
}
