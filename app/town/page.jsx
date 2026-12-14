// 우리 동네 (안양시청 일대) 미니어처 디오라마 페이지
// 3D 화면은 브라우저에서만 그려지므로 실제 내용은 클라이언트 컴포넌트(TownDiorama)가 맡는다.
import TownDiorama from '@/components/town/TownDiorama';

export const metadata = {
  title: '우리 동네 미니어처 · 안양 | 김지수',
  description:
    '안양시청 일대를 귀여운 3D 미니어처로 만든 디오라마. 오늘 날짜·시각·날씨를 그대로 반영하고, 차와 사람이 지나다녀요.',
};

export default function TownPage() {
  return <TownDiorama />;
}
