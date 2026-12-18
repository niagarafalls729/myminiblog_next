'use client';

import useIsClient from '@/hooks/useIsClient';
import useLoginToken, { LOGIN_EXPIRED_CODE } from '@/hooks/useLoginToken';
import BaseCreate from '@/components/create/BaseCreate';
import { savePost } from '@/api/baseGet';
import { usePathname, useParams } from 'next/navigation';
import { useRouter } from 'next/navigation';
import Swal from 'sweetalert2';
export default function CreateAndModify() {
  // 브라우저에서 그리는 중인지 (서버 렌더링 때는 false)
  const dataLoaded = useIsClient();
  const path = usePathname();
  const router = useRouter();
  // 로그인 토큰 (회원이면 헤더로 보내서 서버가 작성자를 정한다)
  const { loginToken, needsRelogin, handleLoginExpired } = useLoginToken();

  // 보내는 값 예)
  //  - 회원  : { title, contents: '<p>...</p>', password: '' }            + 헤더 Authorization: Bearer 토큰
  //  - 비회원: { title, contents, password, captchaAnswer, captchaToken }   (헤더 없음)
  //  ※ 작성자(id)·회원 여부(member_create)는 서버가 정하므로 보내지 않는다.
  const createApi = async form => {
    // 로그인 상태인데 토큰이 없으면(토큰 기능 전에 로그인해 둔 경우) 다시 로그인하게 한다.
    if (needsRelogin) {
      handleLoginExpired();
      return;
    }

    let rtn;
    try {
      rtn = await savePost(path + '/init', form, loginToken);
    } catch (error) {
      // 네트워크 오류·서버 오류 → 글쓰기 화면에 그대로 머물러 쓴 내용이 사라지지 않게 한다
      Swal.fire('저장하지 못했습니다. 잠시 후 다시 시도해주세요.');
      return;
    }

    // 로그인 토큰이 만료됐거나 잘못됨 → 로그아웃하고 화면에 머문다 (비회원으로 쓰거나 다시 로그인)
    if (rtn?.code === LOGIN_EXPIRED_CODE) {
      handleLoginExpired();
      return;
    }

    // 서버가 실패 코드를 주면 화면에 머문다 (성공은 code '0000')
    if (rtn?.code && rtn.code !== '0000') {
      Swal.fire(rtn.message || '저장하지 못했습니다.');
      return;
    }

    Swal.fire(rtn?.message || '등록 성공');
    // 목록으로 이동합니다.
    router.push('/' + path.split('/')[1]);
  };
  return (
    <>
      {dataLoaded ? (
        <>
          <BaseCreate save={createApi}></BaseCreate>
        </>
      ) : (
        <p className="page-loading">데이터 로딩 중...</p>
      )}
    </>
  );
}
