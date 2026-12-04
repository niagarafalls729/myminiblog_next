'use client';

import { useState } from 'react';
import { IoSearch, IoChatbubbleOutline, IoEyeOutline } from 'react-icons/io5';
import styles from './BoardList.module.css';

/**
 * 게시판 목록 (방명록, 실베 공통)
 *
 * 글 한 개 = 카드 한 줄
 *   [작성자 첫 글자 동그라미]  [말머리] 제목                       💬 3
 *                              작성자 · 12-04 14:56 · 👁 1,205
 *
 * 사용 예)
 *   <BoardList
 *     items={[{ id, title, author, date, views, commentCount }]}
 *     loading={false}
 *     page={1}                 // 지금 페이지 (1부터 시작)
 *     totalPages={8}
 *     totalCount={79}
 *     onPageChange={page => ...}   // 1부터 시작하는 페이지 번호를 넘겨준다
 *     onItemClick={item => ...}
 *     searchValue=""           // (선택) 검색창 처음 값
 *     onSearch={keyword => ...}    // (선택) 넘기면 검색창이 보인다. 엔터/버튼을 눌렀을 때만 호출
 *     showCategory={true}      // (선택) 제목 앞 "[유머]" 같은 말머리를 알약으로 분리해서 보여준다
 *   />
 */
export default function BoardList({
  items = [],
  loading = false,
  page = 1,
  totalPages = 0,
  totalCount = 0,
  onPageChange,
  onItemClick,
  searchValue = '',
  onSearch = null,
  showCategory = false,
  emptyMessage = '아직 글이 없어요.',
}) {
  // 처음 불러오는 중이라 보여줄 글이 하나도 없으면 회색 뼈대(스켈레톤)를 보여준다.
  const showSkeleton = loading && items.length === 0;

  return (
    <div className={styles.board}>
      {/* ───────── 위쪽: 전체 글 수 + 검색 ───────── */}
      <div className={styles.toolbar}>
        <div className={styles.total}>
          전체 <strong>{totalCount.toLocaleString()}</strong>개
        </div>
        {/* key 를 검색어로 주면 뒤로가기 등으로 주소의 검색어가 바뀔 때 입력칸도 새 값으로 다시 그려진다 */}
        {onSearch && (
          <SearchBox
            key={searchValue}
            initialValue={searchValue}
            onSearch={onSearch}
          />
        )}
      </div>

      {/* ───────── 글 목록 ───────── */}
      <ul
        className={`${styles.list} ${loading && !showSkeleton ? styles.listLoading : ''}`}
        aria-busy={loading}
      >
        {showSkeleton &&
          Array.from({ length: 6 }).map((_, index) => (
            <li key={`skeleton-${index}`} className={styles.skeletonItem}>
              <span className={styles.skeletonAvatar} />
              <span className={styles.skeletonLines}>
                <span className={styles.skeletonTitle} />
                <span className={styles.skeletonMeta} />
              </span>
            </li>
          ))}

        {!showSkeleton &&
          items.map(item => (
            <BoardItem
              key={item.id}
              item={item}
              showCategory={showCategory}
              onClick={() => onItemClick && onItemClick(item)}
            />
          ))}

        {!loading && items.length === 0 && (
          <li className={styles.empty}>{emptyMessage}</li>
        )}
      </ul>

      {/* ───────── 아래쪽: 페이지 번호 ───────── */}
      {totalPages > 1 && (
        <Pagination
          page={page}
          totalPages={totalPages}
          onPageChange={onPageChange}
        />
      )}
    </div>
  );
}

/**
 * 글 한 줄
 */
function BoardItem({ item, showCategory, onClick }) {
  const { category, title } = showCategory
    ? splitCategory(item.title)
    : { category: '', title: item.title };

  const author = item.author || '익명';
  const hasComments = item.commentCount > 0;
  const hasViews = item.views !== undefined && item.views !== null;

  return (
    <li>
      <button type="button" className={styles.item} onClick={onClick}>
        {/* 작성자 첫 글자 동그라미 */}
        <span className={styles.avatar} aria-hidden="true">
          {getInitial(author)}
        </span>

        <span className={styles.body}>
          <span className={styles.titleRow}>
            {category && <span className={styles.category}>{category}</span>}
            <span className={styles.title}>{title || '(제목 없음)'}</span>
          </span>

          <span className={styles.meta}>
            <span className={styles.author}>{author}</span>
            <span className={styles.metaDivider} aria-hidden="true" />
            <span>{item.date}</span>
            {hasViews && (
              <>
                <span className={styles.metaDivider} aria-hidden="true" />
                <span className={styles.metaIcon}>
                  <IoEyeOutline aria-label="조회수" />
                  {Number(item.views).toLocaleString()}
                </span>
              </>
            )}
          </span>
        </span>

        {/* 오른쪽 댓글 수 */}
        {hasComments && (
          <span className={styles.comments} aria-label={`댓글 ${item.commentCount}개`}>
            <IoChatbubbleOutline aria-hidden="true" />
            {item.commentCount}
          </span>
        )}
      </button>
    </li>
  );
}

/**
 * 검색창
 * - 글자를 칠 때마다 검색하지 않고, 엔터나 검색 버튼을 눌렀을 때만 검색한다.
 */
function SearchBox({ initialValue, onSearch }) {
  const [keyword, setKeyword] = useState(initialValue);

  const handleSubmit = event => {
    event.preventDefault();
    onSearch(keyword.trim());
  };

  return (
    <form className={styles.search} onSubmit={handleSubmit} role="search">
      <IoSearch className={styles.searchIcon} aria-hidden="true" />
      <input
        type="search"
        className={styles.searchInput}
        placeholder="제목으로 검색"
        value={keyword}
        onChange={event => setKeyword(event.target.value)}
        aria-label="제목 검색"
      />
      <button type="submit" className={styles.searchButton}>
        검색
      </button>
    </form>
  );
}

/**
 * 페이지 번호
 *   « ‹  3 4 [5] 6 7  › »
 * 지금 페이지를 가운데에 두고 앞뒤로 최대 5개 번호를 보여준다.
 */
function Pagination({ page, totalPages, onPageChange }) {
  const VISIBLE_COUNT = 5;

  let start = Math.max(1, page - Math.floor(VISIBLE_COUNT / 2));
  const end = Math.min(totalPages, start + VISIBLE_COUNT - 1);
  start = Math.max(1, end - VISIBLE_COUNT + 1);

  const pageNumbers = [];
  for (let number = start; number <= end; number++) {
    pageNumbers.push(number);
  }

  const goTo = number => {
    if (number < 1 || number > totalPages || number === page) return;
    if (onPageChange) onPageChange(number);
  };

  const isFirst = page <= 1;
  const isLast = page >= totalPages;

  return (
    <nav className={styles.pagination} aria-label="페이지 이동">
      <button
        type="button"
        className={styles.pageArrow}
        onClick={() => goTo(1)}
        disabled={isFirst}
        aria-label="첫 페이지"
      >
        «
      </button>
      <button
        type="button"
        className={styles.pageArrow}
        onClick={() => goTo(page - 1)}
        disabled={isFirst}
        aria-label="이전 페이지"
      >
        ‹
      </button>

      {pageNumbers.map(number => (
        <button
          key={number}
          type="button"
          className={`${styles.pageNumber} ${number === page ? styles.pageCurrent : ''}`}
          onClick={() => goTo(number)}
          aria-current={number === page ? 'page' : undefined}
        >
          {number}
        </button>
      ))}

      <button
        type="button"
        className={styles.pageArrow}
        onClick={() => goTo(page + 1)}
        disabled={isLast}
        aria-label="다음 페이지"
      >
        ›
      </button>
      <button
        type="button"
        className={styles.pageArrow}
        onClick={() => goTo(totalPages)}
        disabled={isLast}
        aria-label="마지막 페이지"
      >
        »
      </button>
    </nav>
  );
}

/**
 * 작성자 동그라미에 넣을 첫 글자
 * "[작성]" 처럼 기호로 시작하면 기호를 건너뛰고 첫 한글·영문·숫자를 쓴다. (없으면 '?')
 */
function getInitial(author = '') {
  const match = author.match(/[가-힣ㄱ-ㅎA-Za-z0-9]/);
  return match ? match[0].toUpperCase() : '?';
}

/**
 * "[유머] 제목" → { category: '유머', title: '제목' }
 * 말머리가 없으면 category 는 빈 문자열
 */
function splitCategory(fullTitle = '') {
  const match = fullTitle.match(/^\s*\[([^\]]{1,10})\]\s*(.*)$/);
  if (!match) {
    return { category: '', title: fullTitle };
  }
  return { category: match[1], title: match[2] };
}
