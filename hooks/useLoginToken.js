'use client';
/**
 * 글·댓글 등록 때 쓰는 로그인 토큰을 꺼내 주는 훅
 *
 *   const { loginToken, needsRelogin, handleLoginExpired } = useLoginToken();
 *
 *   if (needsRelogin) return handleLoginExpired();        // 보내기 전에 확인
 *   const rtn = await savePost('guestBook/reply', form, loginToken);
 *   if (rtn.code === LOGIN_EXPIRED_CODE) return handleLoginExpired(); // 서버가 만료라고 알려 줌
 *
 * - loginToken      : 로그인 토큰 (비회원이면 '' → 헤더를 붙이지 않아 서버가 비회원으로 처리)
 * - needsRelogin    : 로그인 상태인데 토큰이 없는 경우 true
 *                     (토큰 기능이 생기기 전에 로그인해 둔 사람) → 다시 로그인해야 회원으로 글을 쓸 수 있다.
 * - handleLoginExpired : 로그아웃하고 "다시 로그인해주세요" 안내를 띄운다.
 *                     로그아웃되면 글쓰기 화면은 비회원 입력칸(캡차·비밀번호)으로 바뀐다.
 */
import Swal from 'sweetalert2';
import { useAppDispatch, useAppSelector } from '@/redux/hooks';
import { logout } from '@/redux/features/userSlice';

// 서버가 "로그인 토큰이 위조됐거나 만료됨" 일 때 돌려주는 code (back: sqlExecute/index.js)
export const LOGIN_EXPIRED_CODE = '0002';

export default function useLoginToken() {
  const dispatch = useAppDispatch();
  const userStatus = useAppSelector(state => state.user.status);
  const savedToken = useAppSelector(state => state.user.token);

  // 로그인한 사람만 토큰을 보낸다.
  const loginToken = userStatus && savedToken ? savedToken : '';
  const needsRelogin = Boolean(userStatus && !savedToken);

  const handleLoginExpired = () => {
    dispatch(logout());
    Swal.fire('로그인이 만료되었습니다. 다시 로그인해주세요.');
  };

  return { loginToken, needsRelogin, handleLoginExpired };
}
