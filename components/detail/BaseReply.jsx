import { useState, useRef } from 'react';
import React from 'react';
import styles from './detail.module.css';
import { useAppSelector } from '@/redux/hooks';
import Link from 'next/link';
import dayjs from 'dayjs';

const BaseReply = ({ arrFrom, onReplyC, useUrl, index }) => {
  const [openReply, setOpenReply] = useState(true);
  const isContents = useRef('');
  const userStatus = useAppSelector(state => state.user.status);
  const userId = useAppSelector(state => state.user.id);

  const handleClick = () => {
    setOpenReply(!openReply);
  };

  const save_reply = async () => {
    const contents = isContents.current.value.trim();

    // 빈 댓글은 보내지 않는다
    if (!contents) {
      isContents.current.focus();
      return;
    }

    const createForm = {
      contents,
      id: userStatus ? userId : '익명' + dayjs().format('mmss'),
      member_create: userStatus ? 'Y' : 'N',
      guestbook_fk: index,
    };

    // 저장에 성공했을 때만 입력칸을 비운다 (실패하면 쓴 내용을 그대로 둔다)
    const isSaved = await onReplyC(createForm);
    if (isSaved !== false) {
      isContents.current.value = '';
    }
  };

  return (
    <section className={styles.replyContainer}>
      <div className={styles.replyBox}>
        {/* 댓글 제목 (누르면 목록 접기/펼치기) */}
        <button
          className={styles.replyHeader}
          onClick={handleClick}
          aria-expanded={openReply}
        >
          <span>
            댓글 <span className={styles.replyCount}>{arrFrom.length}</span>
          </span>
          <span className={styles.icon}>{openReply ? '접기 ▲' : '펼치기 ▼'}</span>
        </button>

        {openReply && (
          <ul className={styles.replyList}>
            {arrFrom.length === 0 && (
              <li className={styles.replyEmpty}>
                아직 댓글이 없습니다. 첫 댓글을 남겨주세요!
              </li>
            )}
            {arrFrom.map((e, index) => (
              <li key={index} className={styles.replyItem}>
                {/* 작성자 이름 첫 글자로 만든 동그란 프로필 */}
                <div className={styles.avatar} aria-hidden="true">
                  {String(e.id || '?').charAt(0)}
                </div>
                <div className={styles.replyBody}>
                  <div className={styles.replyMeta}>
                    <strong className={styles.replyAuthor}>{e.id}</strong>
                    <span>{e.creation_timestamp}</span>
                  </div>
                  <div className={styles.replyContent}>{e.contents}</div>
                </div>
              </li>
            ))}
          </ul>
        )}

        {/* 댓글 입력 */}
        <div className={styles.inputSection}>
          <textarea
            ref={isContents}
            className={styles.textInput}
            rows={4}
            placeholder="비회원도 입력 가능! 단 댓글 삭제 및 수정 불가능합니다."
          />
          <div className={styles.inputActions}>
            <Link href={`/${useUrl}`} className="btn-ghost">
              ← 목록으로
            </Link>
            <button className="btn-brand" onClick={save_reply}>
              댓글 저장
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};

export default React.memo(BaseReply);
