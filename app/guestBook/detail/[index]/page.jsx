'use client';

import { useState, useEffect } from 'react';
import BaseDetail from '@/components/detail/BaseDetail';
import BaseReply from '@/components/detail/BaseReply';
import { axiosGet, savePost } from '@/api/baseGet';
import useLoginToken, { LOGIN_EXPIRED_CODE } from '@/hooks/useLoginToken';
import { useRouter, usePathname, useParams } from 'next/navigation';
import Swal from 'sweetalert2';

// ※ React 컴포넌트 이름은 대문자로 시작해야 Hook 규칙 검사가 제대로 동작한다.
export default function GuestBookDetail() {
  // 로그인 토큰 (댓글 등록 때 헤더로 보내서 서버가 작성자를 정한다)
  const { loginToken, needsRelogin, handleLoginExpired } = useLoginToken();
  const [detailform, setDetailform] = useState(null);
  const [arrFrom, setArrFrom] = useState([]);
  const params = useParams();
  const path = usePathname();
  const pathSplit = usePathname().split('/');
  const router = useRouter();

  // 마지막으로 불러오기를 끝낸 글 번호
  // → 지금 글 번호와 다르면 "로딩 중" (글 번호가 바뀌면 자동으로 다시 로딩 중이 된다)
  const [loadedIndex, setLoadedIndex] = useState(null);
  const loading = Boolean(params.index) && loadedIndex !== params.index;

  useEffect(() => {
    // params.index가 있을 때만 API 호출
    if (!params.index) {
      return;
    }

    // 화면을 벗어나거나 글 번호가 바뀐 뒤 도착한 응답은 무시한다.
    let ignore = false;

    const fetchData = async () => {
      try {
        // 게시글 상세 + 댓글 목록을 함께 조회
        const [detailRes, replyRes] = await Promise.all([
          axiosGet(`guestBook/detail/${params.index}`),
          axiosGet('guestBook/reply', { index: params.index }),
        ]);
        if (ignore) return;
        setDetailform(detailRes);
        setArrFrom(replyRes || []);
      } catch (error) {
        console.error('데이터 로딩 실패:', error);
        if (ignore) return;
        setDetailform(null);
        setArrFrom([]);
      } finally {
        if (!ignore) {
          setLoadedIndex(params.index);
        }
      }
    };

    fetchData();
    return () => {
      ignore = true;
    };
  }, [params.index]); // params.index가 변경될 때만 실행

  const detailModify = () => {
    console.log('수정 페이지로 이동:', pathSplit);
    const replacePath = path.replace('detail', 'modify');
    router.push(replacePath);
  };

  const detailDelete = async () => {
    if (!detailform) {
      Swal.fire('데이터가 없습니다.');
      return;
    }

    // 비밀번호 확인은 서버에서 한다.
    // (예전처럼 글 비밀번호를 화면으로 내려받아 브라우저에서 비교하지 않는다)
    // - 회원 글   : 글쓴이 계정 비밀번호
    // - 비회원 글 : 글 쓸 때 입력한 비밀번호
    const isMemberPost = detailform.member_create === 'Y';
    const deletePath = path.replace('detail', 'delete');

    const result = await Swal.fire({
      title: isMemberPost
        ? '계정 비밀번호를 입력해주세요'
        : '글 작성 시 입력한 비밀번호를 입력해주세요',
      input: 'password',
      inputPlaceholder: '비밀번호',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Yes, delete it!',
      cancelButtonText: 'No, cancel!',
      showLoaderOnConfirm: true,
      allowOutsideClick: () => !Swal.isLoading(),
      // 확인 버튼을 누르면 서버에 삭제 요청을 보낸다.
      // 실패하면 창을 닫지 않고 서버가 알려준 이유를 보여준다.
      preConfirm: async password => {
        if (!password) {
          Swal.showValidationMessage('비밀번호를 입력해주세요.');
          return false;
        }
        try {
          const rtn = await savePost(deletePath, {
            index: params.index,
            password: password,
          });
          if (rtn.code !== '0000') {
            Swal.showValidationMessage(rtn.message || '비밀번호가 틀렸습니다 :)');
            return false;
          }
          return rtn;
        } catch (error) {
          console.error('삭제 요청 실패:', error);
          Swal.showValidationMessage('삭제 요청에 실패했습니다.');
          return false;
        }
      },
    });

    // 삭제 성공
    if (result.isConfirmed) {
      Swal.fire(result.value.message);
      router.push('/' + pathSplit[1]);
    }
  };

  // 댓글 저장 → 성공하면 true, 실패하면 false 를 돌려준다
  //  (BaseReply 는 성공했을 때만 입력칸을 비워서, 실패해도 쓴 댓글이 사라지지 않는다)
  const replyCreate = async e => {
    e.guestbook_fk = params.index;

    // 로그인 상태인데 토큰이 없으면(토큰 기능 전에 로그인해 둔 경우) 다시 로그인하게 한다.
    if (needsRelogin) {
      handleLoginExpired();
      return false;
    }

    try {
      // 회원이면 로그인 토큰을 헤더로 보낸다. → 서버가 작성자를 정한다. (비회원은 '익명XXXX')
      const rtn = await savePost('guestBook/reply', e, loginToken);

      // 로그인 토큰이 만료됐거나 잘못됨 → 로그아웃 (쓴 댓글은 입력칸에 그대로 남는다)
      if (rtn.code === LOGIN_EXPIRED_CODE) {
        handleLoginExpired();
        return false;
      }
      if (rtn.code !== '0000') {
        Swal.fire(rtn.message || '댓글 생성에 실패했습니다.');
        return false;
      }
      Swal.fire(rtn.message);

      // 댓글 목록만 다시 가져오기
      const updatedData = await axiosGet('guestBook/reply', { index: params.index });
      setArrFrom(updatedData || []);
      return true;
    } catch (error) {
      console.error('댓글 생성 실패:', error);
      Swal.fire('댓글 생성에 실패했습니다.');
      return false;
    }
  };

  // 로딩 중일 때
  if (loading) {
    return (
      <div className="page-loading">
        데이터 로딩 중...
      </div>
    );
  }

  // 데이터가 없을 때
  if (!detailform) {
    return (
      <div className="page-loading">
        게시글을 찾을 수 없습니다.
      </div>
    );
  }

  return (
    <>
      <BaseDetail
        detailform={detailform}
        onModi={detailModify}
        onDele={detailDelete}
      />
      <BaseReply
        arrFrom={arrFrom}
        onReplyC={replyCreate}
        useUrl={pathSplit[1]}
      />
    </>
  );
}
