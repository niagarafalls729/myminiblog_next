import './globals.css';
import { Inter } from 'next/font/google';
import UseFooter from './layout/footer/Index';
import Navigation from './layout/navigation/Index';
import '@fortawesome/fontawesome-svg-core/styles.css';
import { Providers } from '@/redux/provider';
// Ctrl+K 터미널 모드 (모든 페이지에서 사용)
import TerminalMode from '@/components/terminal/TerminalMode';
// 시즌 테마: 날짜에 따라 강조색·장식을 자동으로 바꾼다 (테마 목록은 components/seasonTheme/themeList.js)
import { SeasonThemeProvider } from '@/components/seasonTheme/SeasonThemeProvider';
// 에디터 스타일 (예전 react-quill 은 React 19 미지원이라 react-quill-new 로 교체)
import 'react-quill-new/dist/quill.snow.css';

const inter = Inter({ subsets: ['latin'] });
export const metadata = {
  title: '김지수 | Full-stack Developer',
  description:
    '화면부터 서버, DB, 배포까지 직접 만드는 풀스택 개발자 김지수의 포트폴리오 블로그입니다.',
};
export default function RootLayout({ children }: any) {
  return (
    <html lang="ko">
      <meta
        name="viewport"
        content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=0"
      />
      <meta
        name="viewport"
        content="initial-scale=1.0,user-scalable=no,maximum-scale=1,width=device-width"
      />
      <body>
        <Providers>
          <SeasonThemeProvider>
            <div className="wrap">
              <Navigation />
              <div className="content-wrap">{children}</div>
            </div>
            <UseFooter />
            <TerminalMode />
          </SeasonThemeProvider>
        </Providers>
      </body>
    </html>
  );
}
