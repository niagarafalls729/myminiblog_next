'use client';

import { useEffect, useState } from 'react';
import useIsClient from '@/hooks/useIsClient';
// react-github-calendar v5 부터는 default export 가 없어져서 이름으로 가져온다.
import { GitHubCalendar } from 'react-github-calendar';
import axios from 'axios';
import dayjs from 'dayjs';
import styles from './Github.module.css';
import PageHeader from '@/components/layout/PageHeader';

export default function Github() {
  const [combinedCommits, setCombinedCommits] = useState([]);
  // 브라우저에서 그리는 중인지 (서버 렌더링 때는 false)
  const isMounted = useIsClient();
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [displayedCommits, setDisplayedCommits] = useState([]);
  const commitsPerPage = 10; // 한 번에 보여줄 커밋 개수

  // GitHub 사용자명은 공개 정보라 브라우저에서 써도 된다. (잔디 캘린더용)
  const owner = process.env.NEXT_PUBLIC_GITHUB || 'niagarafalls729';

  useEffect(() => {
    // 커밋 목록은 우리 서버의 API(/api/github-commits)에서 받아온다.
    // ※ GitHub 토큰은 서버에만 있고 브라우저로는 내려오지 않는다. (app/api/github-commits/route.js 참고)
    //   응답 형식: { commits: [{ sha, repo, message, date }] }  (이미 최신순으로 정렬됨)
    const fetchCommits = async () => {
      try {
        setLoading(true);
        setError(null);

        const response = await axios.get('/api/github-commits');
        const sortedCommits = response.data.commits || [];

        setCombinedCommits(sortedCommits);
        setDisplayedCommits(sortedCommits.slice(0, commitsPerPage));
        setHasMore(sortedCommits.length > commitsPerPage);
        setCurrentPage(1);
      } catch (error) {
        console.error('Error fetching commits:', error);
        // 서버가 알려준 실패 이유가 있으면 그대로 보여준다.
        const serverMessage = error.response?.data?.error;
        setError(serverMessage || '커밋 데이터를 가져오는 중 오류가 발생했습니다.');
      } finally {
        setLoading(false);
      }
    };

    if (isMounted) {
      fetchCommits();
    }
  }, [isMounted]);

  const loadMore = () => {
    if (loadingMore || !hasMore) return;

    setLoadingMore(true);
    
    const nextPage = currentPage + 1;
    const startIndex = (nextPage - 1) * commitsPerPage;
    const endIndex = startIndex + commitsPerPage;
    const newCommits = combinedCommits.slice(startIndex, endIndex);
    
    setDisplayedCommits(prev => [...prev, ...newCommits]);
    setCurrentPage(nextPage);
    setHasMore(endIndex < combinedCommits.length);
    setLoadingMore(false);
  };

  if (!isMounted) {
    return null;
  }

  if (loading) {
    return (
      <div className={styles.container}>
        <div className={styles.loadingContainer}>
          <div className={styles.loadingSpinner}></div>
          <p className={styles.loadingText}>GitHub 활동을 불러오는 중...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={styles.container}>
        <div className={styles.errorContainer}>
          <div className={styles.errorIcon}>⚠️</div>
          <h3 className={styles.errorTitle}>오류가 발생했습니다</h3>
          <p className={styles.errorMessage}>{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <PageHeader
        eyebrow="GitHub Activity"
        title="블로그 변경 이력"
        description="이 블로그의 프론트엔드·백엔드 저장소 커밋으로 보는 개발 히스토리입니다."
      />

      <div className={styles.calendarSection}>
        <h2 className={styles.sectionTitle}>📅 커밋 캘린더</h2>
        <div className={styles.calendarWrapper}>
          <GitHubCalendar username={owner} />
        </div>
      </div>

      <div className={styles.commitsSection}>
        <h2 className={styles.sectionTitle}>📝 최근 커밋 내역</h2>
        <div className={styles.tableContainer}>
          <table className={styles.table}>
            <thead className={styles.thead}>
              <tr>
                <th className={`${styles.th} ${styles.thRepo}`}>저장소</th>
                <th className={`${styles.th} ${styles.thMessage}`}>커밋 메시지</th>
                <th className={`${styles.th} ${styles.thDate}`}>날짜</th>
              </tr>
            </thead>
            <tbody>
              {displayedCommits.map((commit, index) => (
                <tr key={`${commit.sha}-${index}`} className={styles.tableRow}>
                  <td className={`${styles.td} ${styles.tdRepo}`}>
                    <span className={`${styles.repoBadge} ${
                      commit.repo === 'myminiblog_next' ? styles.frontend : styles.backend
                    }`}>
                      {commit.repo === 'myminiblog_next' ? 'Frontend' : 'Backend'}
                    </span>
                  </td>
                  <td className={`${styles.td} ${styles.tdMessage}`}>
                    <div className={styles.commitMessage}>
                      <span className={styles.messageText}>{commit.message}</span>
                      <span className={styles.commitHash}>{commit.sha.substring(0, 7)}</span>
                    </div>
                  </td>
                  <td className={`${styles.td} ${styles.tdDate}`}>
                    <span className={styles.dateText}>
                      {dayjs(commit.date).format('YYYY-MM-DD HH:mm')}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        
        {hasMore && (
          <div className={styles.loadMoreContainer}>
            <button 
              onClick={loadMore} 
              disabled={loadingMore}
              className={styles.loadMoreButton}
            >
              {loadingMore ? (
                <>
                  <div className={styles.loadingSpinner}></div>
                  로딩 중...
                </>
              ) : (
                '더보기'
              )}
            </button>
            <p className={styles.loadMoreInfo}>
              {displayedCommits.length} / {combinedCommits.length} 커밋 표시됨
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
