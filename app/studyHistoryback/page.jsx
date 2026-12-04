'use client';

import { useState, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import BaseTableList from '../../components/table/BaseTableList';
import { axiosGet } from '../../api/baseGet';
import PageHeader from '@/components/layout/PageHeader';

export default function StudyHistoryBack() {
  const searchParams = useSearchParams();
  const router = useRouter();
  
  // URL에서 페이지 파라미터 읽기 (기본값: 1)
  const urlPage = parseInt(searchParams.get('page')) || 1;
  
  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState({
    page: urlPage,
    limit: 10,
    total: 0,
    totalPages: 0
  });

  // 마지막으로 불러오기를 끝낸 페이지 번호 → 지금 페이지와 다르면 "로딩 중"
  const [loadedPage, setLoadedPage] = useState(null);
  const loading = loadedPage !== urlPage;

  const columns = [
    { id: 'STUDY_HISTORY_ID', label: '번호', align: 'center' },
    { id: 'TITLE', label: '제목' },
    { id: 'CONTENT', label: '내용' },
    { id: 'AUTHOR', label: '작성자' },
    { id: 'CREATED_AT', label: '작성일' }
  ];

  // URL 파라미터(페이지)가 변경될 때마다 데이터 가져오기
  useEffect(() => {
    // 화면을 벗어나거나 페이지가 바뀐 뒤 도착한 응답은 무시한다.
    let ignore = false;

    const fetchData = async () => {
      try {
        const response = await axiosGet('/studyHistoryback', {
          page: urlPage,
          limit: 10,
        });
        if (ignore) return;

        if (response.data && response.pagination) {
          // 데이터 변환 - API 응답 구조에 맞게 수정
          const transformedData = response.data.map(item => ({
            STUDY_HISTORY_ID: item.index || '',
            TITLE: item.title || '',
            CONTENT: item.contents || '',
            AUTHOR: item.id || '',
            // 서버에서 이미 한국 시간 문자열로 내려오므로 그대로 사용
            CREATED_AT: item.creation_timestamp || '날짜 없음',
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

  const handlePageChange = (newPage) => {
    console.log('handlePageChange 호출 - newPage:', newPage);
    
    if (newPage === undefined || newPage === null || isNaN(newPage)) {
      console.log('유효하지 않은 페이지 번호:', newPage);
      return;
    }

    // API는 1-indexed, frontend는 0-indexed이므로 +1
    const apiPage = newPage + 1;
    console.log('API 호출할 페이지:', apiPage);

    // URL 업데이트
    const params = new URLSearchParams(searchParams);
    params.set('page', apiPage.toString());
    router.push(`/studyHistoryback?${params.toString()}`);
  };

  return (
    <div className="page-shell">
      <PageHeader
        eyebrow="Study log"
        title="학습 기록"
        description="공부하면서 정리한 내용을 모아 둔 곳입니다."
      />
      <BaseTableList
        columns={columns}
        rows={rows}
        pagination={pagination}
        onPageChange={handlePageChange}
        loading={loading}
        dataLoaded={true}
      />
    </div>
  );
}
