'use client';

import useIsClient from '@/hooks/useIsClient';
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
  const createApi = async e => {
    const rtn = await savePost(path + '/init', e);
    Swal.fire(rtn.message);
    //   {
    //     "title": "adsda",
    //     "contents": "<p>asdasd</p>",
    //     "id": "익명1944",
    //     "member_create": "N",
    //     "password": ""
    // }
    // 페이지를 이동합니다.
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
