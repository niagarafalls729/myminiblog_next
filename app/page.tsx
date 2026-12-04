import Image from 'next/image';
import Introduction from './introduction/page';
import 'animate.css';
// 에디터 스타일 (예전 react-quill 은 React 19 미지원이라 react-quill-new 로 교체)
import 'react-quill-new/dist/quill.snow.css';

export default function Home() {
  return <Introduction />;
}
