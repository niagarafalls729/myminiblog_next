import './globals.css';
import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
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

/*
 * ───────── 글꼴 ─────────
 * 자세한 설명은 app/fonts/README.md
 *
 * 1) 본문 글꼴: Pretendard
 *    - 화면에서 한글이 또렷하게 읽히는 글꼴. 본문·메뉴·버튼 등 거의 모든 글자에 쓴다.
 *    - 92개로 쪼갠 파일 중 "화면에 나온 글자가 들어 있는 파일"만 내려받는다.
 *    - globals.css 의 --font-sans 변수에서 'Pretendard Variable' 이름으로 쓴다.
 */
import './fonts/pretendard/pretendardvariable-dynamic-subset.css';

/*
 * 2) 제목 글꼴: G마켓 산스 Bold
 *    - 큰 제목(h1, h2)·로고·큰 숫자에만 쓴다. (본문에 쓰면 글자가 넓고 얇아 읽기 힘들다)
 *    - globals.css 의 --font-display 변수에서 --font-gmarket 으로 쓴다.
 *    - display: 'swap' → 글꼴을 받는 동안에도 글자가 안 보이는 일 없이 본문 글꼴로 먼저 보여 준다.
 */
const gmarketSans = localFont({
  src: './fonts/gmarket/GmarketSansBold.woff2',
  weight: '700',
  style: 'normal',
  variable: '--font-gmarket',
  display: 'swap',
});

export const metadata: Metadata = {
  title: '김지수 | Full-stack Developer',
  description:
    '화면부터 서버, DB, 배포까지 직접 만드는 풀스택 개발자 김지수의 포트폴리오 블로그입니다.',
};

/*
 * 화면 크기 설정 (<meta name="viewport"> 를 Next.js 가 만들어 준다)
 *  - 예전에는 <html> 안에 meta 태그를 직접 두 번 적고 확대(user-scalable)를 막아 두었는데,
 *    글자가 작게 보일 때 손가락으로 확대할 수 없어서 확대 제한을 풀었다.
 *  - 3D 동네(/town) 화면은 캔버스에 touch-action: none 이 걸려 있어서 확대와 겹치지 않는다.
 */
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

/*
 * 다크모드 깜빡임 방지 스크립트
 *  - 다크모드 설정은 redux-persist 가 localStorage 의 'persist:root' 에 저장한다.
 *    (값 모양: {"darkAndLight":"{\"value\":true}", ...}  ← 슬라이스마다 한 번 더 JSON 문자열로 들어 있다)
 *  - 이 스크립트는 HTML 을 읽는 도중(화면을 그리기 전)에 실행되어 <html data-theme="dark"> 를 먼저 붙인다.
 *    그래서 다크모드 사용자가 페이지를 열 때 흰 화면이 잠깐 보이지 않는다.
 *  - 그 뒤의 변경(버튼으로 바꾸기)은 redux/provider.tsx 의 ThemaMod 가 처리한다.
 *  - 참고: node_modules/next/dist/docs/app/guides/preventing-flash-before-hydration.md
 */
const THEME_INIT_SCRIPT = `(function () {
  try {
    var saved = localStorage.getItem('persist:root');
    if (!saved) return;
    var darkAndLight = JSON.parse(JSON.parse(saved).darkAndLight || '{}');
    document.documentElement.setAttribute('data-theme', darkAndLight.value ? 'dark' : 'light');
  } catch (error) {}
})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // data-theme 은 위 스크립트가 화면을 그리기 전에 바꾸므로, 서버 HTML 과 달라도 경고하지 않게 한다
    <html lang="ko" className={gmarketSans.variable} data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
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
