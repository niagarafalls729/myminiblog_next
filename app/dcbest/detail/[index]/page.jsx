'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { axiosGet } from '../../../../api/baseGet';
import sanitizeHtml from '@/utils/sanitizeHtml';
import styles from './detail.module.css';
import { IoArrowBack, IoEye, IoTime, IoPerson } from 'react-icons/io5';
import Link from 'next/link';

// ※ 아래 두 함수는 화면 상태를 쓰지 않는 순수 함수라 컴포넌트 밖에 둔다.
//   (컴포넌트 안에 두면 그릴 때마다 새로 만들어져 useEffect 의존성 문제가 생긴다)

// 날짜 형식을 YY-MM-DD HH:mm으로 변환하는 함수
const formatDate = (dateString) => {
  if (!dateString) return '날짜 없음';
  
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) {
      // 이미 한국 시간 형식인 경우 (예: "2025-08-16 21:56")
      const match = dateString.match(/(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2})/);
      if (match) {
        const year = match[1].slice(-2); // 뒤의 2자리만
        const month = match[2];
        const day = match[3];
        const hour = match[4];
        const minute = match[5];
        return `${year}-${month}-${day} ${hour}:${minute}`;
      }
      return dateString;
    }
    
    // 브라우저 로컬 시간 기준으로 표시
    const year = date.getFullYear().toString().slice(-2);
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hour = String(date.getHours()).padStart(2, '0');
    const minute = String(date.getMinutes()).padStart(2, '0');
    
    return `${year}-${month}-${day} ${hour}:${minute}`;
  } catch (error) {
    console.log('날짜 변환 오류:', error);
    return dateString;
  }
};

// 이미지 경로를 서버 URL로 변환하는 함수
const fixImagePaths = (content) => {
  if (typeof content !== 'string') return content;
  
  // 환경변수에서 API URL 가져오기
  const apiUrl = process.env.NEXT_PUBLIC_API_KEY;

  // /crawled_images/ 경로를 서버 URL로 변경
  // ※ 원본에 있던 onerror="..." 속성은 sanitizeHtml 에서 지워진다.
  //   깨진 이미지 숨기기는 아래 useEffect 에서 처리한다.
  return content.replace(
    /src="\/crawled_images\//g,
    `src="${apiUrl}/crawled_images/`
  );
};

export default function DCBestDetail() {
  const params = useParams();
  const router = useRouter();
  const [post, setPost] = useState(null);
  const [error, setError] = useState(null);

  const postId = params.index;

  // 마지막으로 불러오기를 끝낸 글 번호
  // → 지금 글 번호와 다르면 "로딩 중" (글 번호가 바뀌면 자동으로 다시 로딩 중이 된다)
  const [loadedPostId, setLoadedPostId] = useState(null);
  const loading = Boolean(postId) && loadedPostId !== postId;

  // 본문 HTML 정화 (XSS 방지)
  // ※ Hook 은 아래 if (loading) return ... 보다 먼저 호출해야 하므로 여기에 둔다.
  const safeContent = useMemo(
    () => sanitizeHtml(post?.CONTENT),
    [post?.CONTENT]
  );

  // 본문 영역 (깨진 이미지를 찾기 위해 사용)
  const contentRef = useRef(null);

  // 깨진 이미지 숨기기
  // (예전에는 HTML 에 onerror="this.style.display='none'" 를 넣었지만,
  //  HTML 안의 이벤트 속성은 XSS 통로라서 정화 단계에서 지워진다. 대신 여기서 이벤트를 단다.)
  useEffect(() => {
    const contentElement = contentRef.current;
    if (!contentElement) {
      return;
    }

    const hideImage = event => {
      event.target.style.display = 'none';
    };

    const images = contentElement.querySelectorAll('img');
    images.forEach(image => {
      // 이벤트를 달기 전에 이미 로딩에 실패한 이미지
      if (image.complete && image.naturalWidth === 0) {
        image.style.display = 'none';
        return;
      }
      image.addEventListener('error', hideImage);
    });

    return () => {
      images.forEach(image => image.removeEventListener('error', hideImage));
    };
  }, [safeContent]);

  // 글 번호가 바뀔 때마다 게시글 상세를 불러온다.
  useEffect(() => {
    if (!postId) {
      return;
    }

    // 화면을 벗어나거나 글 번호가 바뀐 뒤 도착한 응답은 무시한다.
    let ignore = false;

    const fetchPostDetail = async () => {
      try {
        const response = await axiosGet(`/dcbest/${postId}`);
        if (ignore) return;

        if (response) {
          // API 응답 구조: { POST_ID, TITLE, CONTENT, POST_DATE, ... }
          const postData = response;

          // CONTENT가 [object Object]인 경우 처리
          let content = postData.CONTENT;
          if (content === '[object Object]' || typeof content === 'object') {
            content = '게시글 내용을 불러올 수 없습니다.';
          }

          setPost({
            ...postData,
            CONTENT: fixImagePaths(content), // 이미지 경로 수정
            POST_DATE: formatDate(postData.POST_DATE), // 날짜 포맷팅
          });
          setError(null);
        } else {
          setError('게시글을 찾을 수 없습니다.');
        }
      } catch (error) {
        console.error('게시글 상세 조회 실패:', error);
        if (ignore) return;
        setError('게시글을 불러오는 중 오류가 발생했습니다.');
      } finally {
        if (!ignore) {
          setLoadedPostId(postId);
        }
      }
    };

    fetchPostDetail();
    return () => {
      ignore = true;
    };
  }, [postId]);

  if (loading) {
    return (
      <div className={styles.container}>
        <div className={styles.loading}>
          <div className={styles.spinner}></div>
          <p>게시글을 불러오는 중...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={styles.container}>
        <div className={styles.error}>
          <h2>오류 발생</h2>
          <p>{error}</p>
          <Link href="/dcbest" className={styles.backButton}>
            <IoArrowBack />
            목록으로 돌아가기
          </Link>
        </div>
      </div>
    );
  }

  if (!post) {
    return (
      <div className={styles.container}>
        <div className={styles.error}>
          <h2>게시글을 찾을 수 없습니다</h2>
          <Link href="/dcbest" className={styles.backButton}>
            <IoArrowBack />
            목록으로 돌아가기
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <Link href="/dcbest" className={styles.backButton}>
          <IoArrowBack />
          목록으로
        </Link>
        <h1 className={styles.title}>실시간베스트</h1>
      </div>

      <div className={styles.postContainer}>
        <div className={styles.postHeader}>
          <h2 className={styles.postTitle}>{post.TITLE}</h2>
          <div className={styles.postMeta}>
            <div className={styles.metaItem}>
              <IoPerson />
              <span>{post.AUTHOR || '익명'}</span>
            </div>
            <div className={styles.metaItem}>
              <IoTime />
              <span>{post.POST_DATE}</span>
            </div>
            <div className={styles.metaItem}>
              <IoEye />
              <span>조회수 {post.VIEW_COUNT || 0}</span>
            </div>
          </div>
        </div>

                 <div className={styles.postContent}>
           <div className={styles.content}>
             {typeof post.CONTENT === 'string' ? (
               // XSS 방지를 위해 정화된 HTML(safeContent)만 그린다
               <div
                 ref={contentRef}
                 dangerouslySetInnerHTML={{ __html: safeContent }}
               />
             ) : (
               <div>
                 <p>게시글 내용을 불러올 수 없습니다.</p>
                 <p>콘솔에서 데이터 구조를 확인해주세요.</p>
                 <pre style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>
                   {JSON.stringify(post.CONTENT, null, 2)}
                 </pre>
               </div>
             )}
           </div>
         </div>

        {post.POST_URL && (
          <div className={styles.originalLink}>
            <a 
              href={post.POST_URL} 
              target="_blank" 
              rel="noopener noreferrer"
              className={styles.linkButton}
            >
              원본 게시글 보기
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
