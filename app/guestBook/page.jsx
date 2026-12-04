'use client';

import { useState, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import BaseTableList from '../../components/table/BaseTableList';
import { axiosGet } from '../../api/baseGet';
import PageHeader from '@/components/layout/PageHeader';
import { IoAdd } from 'react-icons/io5';
import Link from 'next/link';

// ※ 화면 상태를 쓰지 않는 순수 함수라 컴포넌트 밖에 둔다.
//   (컴포넌트 안에 두면 그릴 때마다 새로 만들어져 useEffect 의존성 문제가 생긴다)

// 날짜 형식을 MM-DD HH:mm으로 변환하는 함수
const formatDate = dateString => {
  if (!dateString) return '날짜 없음';

  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) {
      // 이미 한국 시간 형식인 경우 (예: "2025-08-16 21:56")
      const match = dateString.match(
        /(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2})/
      );
      if (match) {
        const month = match[2];
        const day = match[3];
        const hour = match[4];
        const minute = match[5];
        return `${month}-${day} ${hour}:${minute}`;
      }
      return dateString;
    }

    // UTC 시간을 한국 시간으로 변환
    const koreanTime = new Date(date.getTime() + 9 * 60 * 60 * 1000);
    const month = String(koreanTime.getMonth() + 1).padStart(2, '0');
    const day = String(koreanTime.getDate()).padStart(2, '0');
    const hour = String(koreanTime.getHours()).padStart(2, '0');
    const minute = String(koreanTime.getMinutes()).padStart(2, '0');

    return `${month}-${day} ${hour}:${minute}`;
  } catch (error) {
    console.log('날짜 변환 오류:', error);
    return dateString;
  }
};

export default function GuestBook() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [isMobile, setIsMobile] = useState(false);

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

  // 모바일 체크
  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth <= 768);
    };

    checkMobile();
    window.addEventListener('resize', checkMobile);

    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  const columns = [
    { id: 'TITLE', label: '제목', width: '70%', padding: '20px' },
    {
      id: 'AUTHOR',
      label: '작성자',
      align: 'center',
      width: '15%',
      padding: '16px 8px',
    },
    {
      id: 'CREATED_AT',
      label: '작성일',
      align: 'center',
      width: '15%',
      padding: '16px 8px',
    },
  ];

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

  // 화면에 보여줄 목록
  // PC에서만 제목 뒤에 댓글 수를 붙인다. (모바일은 배지로 표시)
  // ※ 그릴 때 계산하므로 화면 크기가 바뀌어도 바로 반영된다.
  const displayRows = rows.map(row =>
    !isMobile && row.COMMENT_COUNT > 0
      ? { ...row, TITLE: `${row.TITLE} (${row.COMMENT_COUNT})` }
      : row
  );

  const handlePageChange = newPage => {
    console.log('페이지 변경:', newPage);
    const nextPage = newPage + 1; // 0-based를 1-based로 변환
    router.push(`/guestBook?page=${nextPage}`);
  };

  const handleRowClick = rowData => {
    console.log('행 클릭:', rowData);
    // 상세 페이지로 이동
    if (rowData && rowData.GUESTBOOK_ID) {
      router.push(`/guestBook/detail/${rowData.GUESTBOOK_ID}`);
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

      <BaseTableList
        columns={columns}
        rows={displayRows}
        onRowClick={handleRowClick}
        useUrl="guestBook"
        pagination={pagination}
        onPageChange={handlePageChange}
        loading={loading}
        variant="minimal"
        hoverEffect={true}
        striped={false}
      />
    </div>
  );
}
