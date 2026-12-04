'use client';
import { useState } from 'react';
import useIsClient from '@/hooks/useIsClient';
import Table from '@/components/ui/Table';
import styles from './baseTableList.module.css';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPlus } from '@fortawesome/free-solid-svg-icons';
import Link from '@/node_modules/next/link';

import { useAppSelector } from '@/redux/hooks';
import useDetect from '@/app/layout/mediaQuery/Detect';
export default function BaseTableList(props) {
  const userId = useAppSelector(state => state.user.id);
  const { 
    columns, 
    rows, 
    onRowClick, 
    useUrl, 
    disabledWrite, 
    pagination, 
    onPageChange, 
    loading,
    variant = 'default',
    showRowNumbers = false,
    hoverEffect = true,
    striped = false,
    searchValue = '',
    onSearch = null
  } = props;

  const [rowsPerPage, setRowsPerPage] = useState(10);
  // 브라우저에서 그리는 중인지 (서버 렌더링 때는 false)
  const mounted = useIsClient();

  // 부모 컴포넌트의 페이지 상태와 동기화 (0부터 시작하는 인덱스로 변환)
  const currentPage = (pagination?.page || 1) - 1;

  const deviceType = useDetect(); // 'mo' 또는 'pc'
  // 디버깅 로그
  console.log('BaseTableList props:', {
    rowsLength: rows?.length,
    pagination,
    currentPage,
    loading,
    dataLoaded: rows?.length > 0,
    variant,
    showRowNumbers,
    hoverEffect,
    striped
  });

  const handleChangePage = (newPage) => {
    console.log('BaseTableList handleChangePage 호출 - newPage:', newPage);
    if (onPageChange) {
      onPageChange(newPage);
    }
  };

  const handleChangeRowsPerPage = event => {
    setRowsPerPage(+event.target.value);
  };

  const rowClick = (rowData) => {
    console.log('BaseTableList rowClick:', rowData);
    if (onRowClick) {
      onRowClick(rowData);
    }
  };

  return !mounted ? (
    'loading....'
  ) : (
    <div className={styles.tableWrapper}>
      {loading && <div className={styles.loading}>로딩 중...</div>}
      <Table 
        columns={columns}
        rows={rows}
        onRowClick={rowClick}
        pagination={true}
        page={currentPage}
        rowsPerPage={rowsPerPage}
        onPageChange={handleChangePage}
        onRowsPerPageChange={handleChangeRowsPerPage}
        totalRows={pagination?.total || 0}
        totalPages={pagination?.totalPages || 0}
        variant={variant}
        showRowNumbers={showRowNumbers}
        hoverEffect={hoverEffect}
        striped={striped}
        searchValue={searchValue}
        onSearch={onSearch}
      />
    </div>
  );
}
