'use client';

import { useState, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import BaseTableList from '../../components/table/BaseTableList';
import { axiosGet } from '../../api/baseGet';
import PageHeader from '@/components/layout/PageHeader';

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

    // 브라우저 로컬 시간 기준으로 표시
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hour = String(date.getHours()).padStart(2, '0');
    const minute = String(date.getMinutes()).padStart(2, '0');

    return `${month}-${day} ${hour}:${minute}`;
  } catch (error) {
    console.log('날짜 변환 오류:', error);
    return dateString;
  }
};

export default function DCBest() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [isMobile, setIsMobile] = useState(false);

  // URL에서 페이지 파라미터 읽기 (기본값: 1)
  const urlPage = parseInt(searchParams.get('page')) || 1;
  const urlSearch = searchParams.get('search') || '';

  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState({
    page: urlPage,
    limit: 10,
    total: 0,
    totalPages: 0,
  });
  const [searchTerm, setSearchTerm] = useState(urlSearch);

  // 지금 화면에 필요한 목록의 "요청 키" (페이지·검색어가 바뀌면 키도 바뀐다)
  const requestKey = `${urlPage}|${urlSearch}`;
  // 마지막으로 불러오기를 끝낸 요청 키 → 지금 키와 다르면 "로딩 중"
  const [loadedKey, setLoadedKey] = useState(null);
  const loading = loadedKey !== requestKey;
 
// 모바일 체크
  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth <= 768);
    };

    // 컴포넌트 마운트 시 초기 실행
    if (typeof window !== 'undefined') { // window 객체 존재 시에만 실행 보장
      checkMobile(); 
    }

    window.addEventListener('resize', checkMobile);

    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  // 칸 너비 합계가 100% 가 되도록 맞춘다. (넘으면 작성일 칸이 잘려 보인다)
  const columns = [
    { id: 'TITLE', label: '제목', width: '63%', padding: '20px' },
    {
      id: 'AUTHOR',
      label: '작성자',
      align: 'center',
      width: '13%',
      padding: '16px 8px',
    },
    {
      id: 'VIEW_COUNT',
      label: '조회수',
      align: 'center',
      width: '9%',
      padding: '16px 8px',
    },
    {
      id: 'POST_DATE',
      label: '작성일',
      align: 'center',
      width: '15%',
      padding: '16px 8px',
    },
  ];

  // 페이지·검색어가 바뀔 때마다 목록을 불러온다.
  useEffect(() => {
    // 화면을 벗어나거나 페이지가 바뀐 뒤 도착한 응답은 무시한다.
    let ignore = false;

    const fetchData = async () => {
      try {
        const response = await axiosGet('/dcbest', {
          page: urlPage,
          limit: 10,
          search: urlSearch,
        });
        if (ignore) return;

        if (response.data && response.pagination) {
          // 데이터 변환 - API 응답 구조에 맞게 수정
          const transformedData = response.data.map(item => ({
            POST_ID: item.POST_ID || '', // 디테일 페이지 이동을 위해 필요
            TITLE: item.TITLE || '', // 제목
            CONTENT: item.CONTENT || '', // 내용
            AUTHOR: item.AUTHOR || '',
            VIEW_COUNT: item.VIEW_COUNT || 0,
            POST_DATE: formatDate(item.POST_DATE), // MM-DD HH:mm 형식
            POST_URL: item.POST_URL || '',
          }));

          setRows(transformedData);
          setPagination(response.pagination);
        }
      } catch (error) {
        console.error('데이터 가져오기 실패:', error);
      } finally {
        if (!ignore) {
          setLoadedKey(`${urlPage}|${urlSearch}`);
        }
      }
    };

    fetchData();
    return () => {
      ignore = true;
    };
  }, [urlPage, urlSearch]);

  const handlePageChange = newPage => {
    console.log('페이지 변경:', newPage);
    const nextPage = newPage + 1; // 0-based를 1-based로 변환
    const params = new URLSearchParams();
    params.set('page', nextPage.toString());
    if (searchTerm) {
      params.set('search', searchTerm);
    }
    router.push(`/dcbest?${params.toString()}`);
  };

  const handleSearch = searchValue => {
    console.log('검색:', searchValue);
    setSearchTerm(searchValue);
    const params = new URLSearchParams();
    params.set('page', '1'); // 검색 시 첫 페이지로 이동
    if (searchValue.trim()) {
      params.set('search', searchValue.trim());
    }
    router.push(`/dcbest?${params.toString()}`);
  };

  const handleRowClick = rowData => {
    console.log('행 클릭:', rowData);
    // 상세 페이지로 이동
    if (rowData && rowData.POST_ID) {
      router.push(`/dcbest/detail/${rowData.POST_ID}`);
    }
  };

  return (
    <div className="page-shell">
      <PageHeader
        eyebrow="Trending"
        title="실베"
        description="디시인사이드 실시간 베스트 게시글을 서버에서 주기적으로 모아 보여줍니다."
      />

      <div>
        <BaseTableList
          columns={columns}
          rows={rows}
          onRowClick={handleRowClick}
          useUrl="dcbest"
          pagination={pagination}
          onPageChange={handlePageChange}
          loading={loading}
          variant="minimal"
          hoverEffect={true}
          striped={false}
          searchValue={searchTerm}
          onSearch={handleSearch}
        />
      </div>
    </div>
  );
}
