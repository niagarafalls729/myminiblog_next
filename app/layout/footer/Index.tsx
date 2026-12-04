'use client';

// 클라이언트 사이드로 마킹
import Link from 'next/link';
import './Footer.css';

// GitHub 사용자명은 공개 정보라 화면에 그대로 써도 된다. (Github.jsx 와 같은 값)
const GITHUB_USER = process.env.NEXT_PUBLIC_GITHUB || 'niagarafalls729';

const Footer = () => {
  const year = new Date().getFullYear();

  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        {/* 왼쪽: 로고 + 한 줄 소개 */}
        <div className="site-footer-brand">
          <Link href="/" className="site-footer-logo">
            Jisu<span className="site-footer-dot">.</span>dev
          </Link>
          <p className="site-footer-desc">
            풀스택 개발자 김지수의 포트폴리오 · Next.js · Node.js · Oracle 로
            직접 만들고 운영합니다
          </p>
        </div>

        {/* 오른쪽: 바로가기 링크 */}
        <nav className="site-footer-links" aria-label="푸터 바로가기">
          <Link href="/activeOverview/Project">경력</Link>
          <Link href="/activeOverview/Skills">기술 스택</Link>
          <Link href="/activeOverview/Architecture">블로그 구조</Link>
          <Link href="/activeOverview/Github">변경 이력</Link>
          <Link href="/guestBook">방명록</Link>
          <a
            href={`https://github.com/${GITHUB_USER}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            GitHub ↗
          </a>
        </nav>
      </div>

      <div className="site-footer-bottom">
        © {year} Kim Jisu. All rights reserved.
      </div>
    </footer>
  );
};

export default Footer;
