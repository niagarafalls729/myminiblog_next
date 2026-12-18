import Introduction from './introduction/page';

// 메인 주소(/)는 소개 화면을 그대로 보여 준다. (실제 내용은 app/introduction/page.jsx)
export default function Home() {
  return <Introduction />;
}
