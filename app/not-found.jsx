import Link from 'next/link';
import styles from './not-found.module.css';

// 없는 주소로 들어왔을 때 보여주는 화면 (Next.js 가 자동으로 사용한다)
export default function NotFound() {
  return (
    <div className={`page-shell ${styles.wrap}`}>
      <p className={styles.code}>404</p>
      <h1 className={styles.title}>
        페이지를 찾을 수 없어요<span className={styles.dot}>.</span>
      </h1>
      <p className={styles.desc}>
        주소가 바뀌었거나 삭제된 페이지일 수 있습니다.
        <br />
        아래 버튼으로 다른 곳을 둘러보세요.
      </p>
      <div className={styles.actions}>
        <Link href="/" className="btn-brand">
          홈으로 가기
        </Link>
        <Link href="/activeOverview/Project" className="btn-ghost">
          경력 보기
        </Link>
      </div>
    </div>
  );
}
