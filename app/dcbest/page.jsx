'use client';

import { useState, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import BoardList from '@/components/board/BoardList';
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

  // 지금 화면에 필요한 목록의 "요청 키" (페이지·검색어가 바뀌면 키도 바뀐다)
  const requestKey = `${urlPage}|${urlSearch}`;
  // 마지막으로 불러오기를 끝낸 요청 키 → 지금 키와 다르면 "로딩 중"
  const [loadedKey, setLoadedKey] = useState(null);
  const loading = loadedKey !== requestKey;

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

  // 게시판 목록 컴포넌트(BoardList)가 쓰는 모양으로 바꾼다.
  const items = rows.map(row => ({
    id: row.POST_ID,
    title: row.TITLE,
    author: row.AUTHOR,
    date: row.POST_DATE,
    views: row.VIEW_COUNT,
  }));

  // 주소(?page=&search=)를 만든다. 주소가 바뀌면 위 useEffect 가 다시 불러온다.
  const buildUrl = (pageNumber, keyword) => {
    const params = new URLSearchParams();
    params.set('page', String(pageNumber));
    if (keyword) {
      params.set('search', keyword);
    }
    return `/dcbest?${params.toString()}`;
  };

  // 페이지 번호를 누르면 검색어는 그대로 두고 페이지만 바꾼다.
  const handlePageChange = nextPage => {
    router.push(buildUrl(nextPage, urlSearch));
  };

  // 검색하면 첫 페이지부터 다시 보여준다.
  const handleSearch = keyword => {
    router.push(buildUrl(1, keyword));
  };

  // 글을 누르면 상세 화면으로
  const handleItemClick = item => {
    if (item && item.id) {
      router.push(`/dcbest/detail/${item.id}`);
    }
  };

  return (
    <div className="page-shell">
      <PageHeader
        eyebrow="Trending"
        title="실베"
        description="디시인사이드 실시간 베스트 게시글을 서버에서 주기적으로 모아 보여줍니다."
      />

      <BoardList
        items={items}
        loading={loading}
        page={urlPage}
        totalPages={pagination.totalPages || 0}
        totalCount={pagination.total || 0}
        onPageChange={handlePageChange}
        onItemClick={handleItemClick}
        searchValue={urlSearch}
        onSearch={handleSearch}
        showCategory={true}
        emptyMessage={
          urlSearch
            ? `"${urlSearch}" 검색 결과가 없어요.`
            : '아직 모은 글이 없어요.'
        }
      />
    </div>
  );
}
