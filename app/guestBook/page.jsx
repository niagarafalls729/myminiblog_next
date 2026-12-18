'use client';

import { useState, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import BoardList from '@/components/board/BoardList';
import { axiosGet } from '../../api/baseGet';
import PageHeader from '@/components/layout/PageHeader';
import { IoAdd } from 'react-icons/io5';
import Link from 'next/link';

// ※ 화면 상태를 쓰지 않는 순수 함수라 컴포넌트 밖에 둔다.
//   (컴포넌트 안에 두면 그릴 때마다 새로 만들어져 useEffect 의존성 문제가 생긴다)

// 날짜를 목록용 "MM-DD HH:mm" 으로 바꾸는 함수
//  - 백엔드(sqlExecute 의 convertToKoreanTime)가 이미 한국 시간 "YYYY-MM-DD HH:mm" 으로 보내 준다.
//    → 글자에서 월·일·시·분만 꺼내 그대로 쓴다.
//    (예전에는 이 값에 9시간을 한 번 더 더해서 목록 시간이 상세 화면보다 9시간 늦게 나왔다)
//  - 혹시 "2025-08-16T12:56:00Z" 처럼 시간대가 붙은 값이 오면 한국 시간으로 바꿔서 보여 준다.
const KOREAN_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2})/;

const koreanTimeFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Seoul',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const formatDate = dateString => {
  if (!dateString) return '날짜 없음';

  // 1) 백엔드가 보내는 한국 시간 문자열
  const match = String(dateString).match(KOREAN_DATE_PATTERN);
  if (match) {
    const [, , month, day, hour, minute] = match;
    return `${month}-${day} ${hour}:${minute}`;
  }

  // 2) 시간대가 붙은 날짜 → 한국 시간으로 바꾼다
  const date = new Date(dateString);
  if (isNaN(date.getTime())) {
    return dateString;
  }
  const parts = {};
  koreanTimeFormatter.formatToParts(date).forEach(part => {
    parts[part.type] = part.value;
  });
  return `${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
};

export default function GuestBook() {
  const searchParams = useSearchParams();
  const router = useRouter();

  // URL에서 페이지 파라미터 읽기 (기본값: 1)
  const urlPage = parseInt(searchParams.get('page')) || 1;

  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState({
    page: urlPage,
    limit: 10,
    total: 0,
    totalPages: 0,
  });

  // 마지막으로 불러오기를 끝낸 페이지 번호 → 지금 페이지와 다르면 "로딩 중"
  const [loadedPage, setLoadedPage] = useState(null);
  const loading = loadedPage !== urlPage;

  // 페이지가 바뀔 때마다 목록을 불러온다.
  useEffect(() => {
    // 화면을 벗어나거나 페이지가 바뀐 뒤 도착한 응답은 무시한다.
    let ignore = false;

    const fetchData = async () => {
      try {
        const response = await axiosGet('/guestBook', {
          page: urlPage,
          limit: 10,
        });
        if (ignore) return;

        if (response.data && response.pagination) {
          // 데이터 변환 - API 응답 구조에 맞게 수정
          const transformedData = response.data.map(item => ({
            GUESTBOOK_ID: item.index || '', // 디테일 페이지 이동을 위해 필요
            TITLE: item.title || '', // 제목
            CONTENT: item.contents || '', // contents를 내용으로
            AUTHOR: item.id || '',
            CREATED_AT: formatDate(item.creation_timestamp), // MM-DD HH:mm 형식
            COMMENT_COUNT: item.replyCount || 0, // 댓글 수를 별도 필드로 추가
          }));

          setRows(transformedData);
          setPagination(response.pagination);
        }
      } catch (error) {
        console.error('데이터 가져오기 실패:', error);
      } finally {
        if (!ignore) {
          setLoadedPage(urlPage);
        }
      }
    };

    fetchData();
    return () => {
      ignore = true;
    };
  }, [urlPage]);

  // 게시판 목록 컴포넌트(BoardList)가 쓰는 모양으로 바꾼다.
  const items = rows.map(row => ({
    id: row.GUESTBOOK_ID,
    title: row.TITLE,
    author: row.AUTHOR,
    date: row.CREATED_AT,
    commentCount: row.COMMENT_COUNT,
  }));

  // 페이지 번호를 누르면 주소(?page=)를 바꾼다. → 위 useEffect 가 다시 불러온다.
  const handlePageChange = nextPage => {
    router.push(`/guestBook?page=${nextPage}`);
  };

  // 글을 누르면 상세 화면으로
  const handleItemClick = item => {
    if (item && item.id) {
      router.push(`/guestBook/detail/${item.id}`);
    }
  };

  return (
    <div className="page-shell">
      <PageHeader
        eyebrow="Guestbook"
        title="방명록"
        description="다녀가신 흔적을 남겨주세요. 비회원도 자유롭게 글을 쓸 수 있어요."
      >
        <Link href="/guestBook/create" className="btn-brand">
          <IoAdd />
          글쓰기
        </Link>
      </PageHeader>

      <BoardList
        items={items}
        loading={loading}
        page={urlPage}
        totalPages={pagination.totalPages || 0}
        totalCount={pagination.total || 0}
        onPageChange={handlePageChange}
        onItemClick={handleItemClick}
        emptyMessage="아직 방명록이 없어요. 첫 글을 남겨주세요!"
      />
    </div>
  );
}
