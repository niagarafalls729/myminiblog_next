'use client';
import { useState } from 'react';
import useIsClient from '@/hooks/useIsClient';
import Table from '@/components/ui/Table';
import styles from './guestBookTable.module.css';

export default function GuestBookTable({ 
  columns, 
  rows, 
  onRowClick, 
  pagination, 
  onPageChange, 
  loading 
}) {
  const [rowsPerPage, setRowsPerPage] = useState(10);
  // 브라우저에서 그리는 중인지 (서버 렌더링 때는 false)
  const mounted = useIsClient();

  const currentPage = (pagination?.page || 1) - 1;

  const handleChangePage = (newPage) => {
    if (onPageChange) {
      onPageChange(newPage);
    }
  };

  const handleChangeRowsPerPage = event => {
    setRowsPerPage(+event.target.value);
  };

  const rowClick = (rowData) => {
    if (onRowClick) {
      onRowClick(rowData);
    }
  };

  return !mounted ? (
    'loading....'
  ) : (
    <div className={styles.guestBookTableContainer}>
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
        variant="minimal"
        hoverEffect={true}
        striped={false}
        className={styles.guestBookTable}
      />
    </div>
  );
}

