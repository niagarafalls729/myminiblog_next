/**
 * 사이트 여러 곳에서 같이 쓰는 값 모음
 */

// 포트폴리오 PDF (public/portfolio 폴더에 있는 파일)
//  - 경력 내용이 바뀌면 PPT 를 다시 만들어 이 파일도 같이 바꿔 준다.
export const PORTFOLIO_PDF = {
  url: '/portfolio/kimjisu-portfolio.pdf',
  downloadName: '김지수_포트폴리오.pdf', // 내려받을 때 저장되는 파일 이름
};

// 연락처
export const CONTACT = {
  phone: '010-9898-9845',
  email: 'wltn729@gmail.com',
  github: 'https://github.com/niagarafalls729',
};

// 백엔드 API 주소
//  - HTTPS 적용 후에는 프론트 Nginx 가 https://도메인/backend/ 요청을 백 서버(4000)로 넘겨준다.
//  - 실제 값은 next.config.js 의 NEXT_PUBLIC_API_KEY 에서 정한다.
export const API_BASE_URL = process.env.NEXT_PUBLIC_API_KEY;

// 예전 게시글 본문에 그대로 저장되어 있는 백엔드 주소 (HTTP)
//  - HTTPS 페이지에서 http 이미지는 브라우저가 막으므로, 화면에 그릴 때 새 주소로 바꿔 준다.
export const OLD_BACKEND_ORIGINS = ['http://158.180.78.245:4000'];
