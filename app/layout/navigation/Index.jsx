'use client';

// 클라이언트 사이드로 마킹
import Link from 'next/link';
import { useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import './nav.css';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faBars,
  faTimes,
  faChevronDown,
  faChevronUp,
  faSun,
  faMoon,
  faHome,
} from '@fortawesome/free-solid-svg-icons';
import { toggleDarkAndLight } from '@/redux/features/darkSlice';
import { logout } from '@/redux/features/userSlice';
import { useAppDispatch, useAppSelector } from '@/redux/hooks';
import Typed from '@/components/typed/index';
// 시즌 테마 고르기 버튼 (다크모드 버튼 옆에 둔다)
import SeasonThemeButton from '@/components/seasonTheme/SeasonThemeButton';
import dayjs from 'dayjs';

// "놀이터" 메뉴에 묶어 보여 줄 페이지 (이력서·포트폴리오와 상관없는 재미용 페이지)
//  - 여기에 한 줄 추가하면 PC 드롭다운과 모바일 메뉴에 같이 나온다.
const PLAYGROUND_MENUS = [
  { href: '/town', label: '우리 동네', desc: '안양시청 주변 3D 미니어처' },
  { href: '/dcbest', label: '실베', desc: '10분마다 모으는 실시간 베스트' },
];
const PLAYGROUND_TITLE = '놀이터';

// 다크모드 켜기·끄기 버튼 (PC·모바일 메뉴에서 같이 쓴다)
//  - 라이트 모드에서는 달, 다크 모드에서는 해 아이콘을 보여 준다.
//  - 예전에는 숨긴 <button id="dark"> + <label> 을 PC·모바일에 하나씩 둬서 id 가 두 번 나왔다.
const DarkModeButton = ({ darkV, onToggle }) => {
  const label = darkV ? '라이트 모드로 바꾸기' : '다크 모드로 바꾸기';

  return (
    <button
      type="button"
      className="theme-toggle"
      onClick={onToggle}
      aria-label={label}
      title={label}
    >
      {darkV ? (
        <FontAwesomeIcon icon={faSun} className="theme-icon sun-icon active" />
      ) : (
        <FontAwesomeIcon icon={faMoon} className="theme-icon moon-icon active" />
      )}
    </button>
  );
};

// 현재 페이지 상태를 유지하는 스마트 링크 컴포넌트
const SmartLink = ({ href, children, className, onClick, as }) => {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // 현재 방명록 페이지인지 확인
  const isGuestBookPage = pathname === '/guestBook';
  const currentPage = searchParams.get('page') || '1';

  // 방명록 페이지에서 방명록 링크를 클릭할 때는 현재 페이지 유지
  if (href === '/guestBook' && isGuestBookPage) {
    return (
      <Link
        href={`/guestBook?page=${currentPage}`}
        className={className}
        onClick={onClick}
        as={as}
      >
        {children}
      </Link>
    );
  }

  // 그 외의 경우는 기본 동작
  return (
    <Link href={href} className={className} onClick={onClick} as={as}>
      {children}
    </Link>
  );
};

const Pc = () => {
  const dispatch = useAppDispatch();
  const userStatus = useAppSelector(state => state.user.status);
  const userId = useAppSelector(state => state.user.id);
  const darkV = useAppSelector(state => state.darkAndLight.value);
  const pathname = usePathname();

  // 지금 보고 있는 메뉴에 'active' 클래스를 붙인다. (밑줄 + 강조색 표시)
  // - 홈('/')은 주소가 정확히 같을 때만
  // - 나머지는 주소가 그 경로로 시작하면 (예: /guestBook/detail/1 → 방명록)
  const getMenuClass = menuPath => {
    const isActive =
      menuPath === '/' ? pathname === '/' : pathname.startsWith(menuPath);
    return isActive ? 'active' : '';
  };

  // 놀이터 안의 페이지를 보고 있으면 "놀이터" 메뉴에도 표시
  const isPlaygroundActive = PLAYGROUND_MENUS.some(menu =>
    pathname.startsWith(menu.href)
  );

  return (
    <>
      <div className="underLine">
        <nav className="navbar">
          <div className="container">
            {/* 왼쪽 로고 (홈 화면 "김지수입니다." 의 핑크 점을 그대로 사용) */}
            <div className="logo">
              <Link href="/" className="logo-link">
                Jisu<span className="logo-dot">.</span>dev
              </Link>
            </div>
            <div className={`nav-elements main`}>
              <ul>
                <li>
                  <Link href="/" className={getMenuClass('/')}>
                    블로그 주인
                  </Link>
                </li>
                <li>
                  <Link
                    href="/activeOverview/Project"
                    className={getMenuClass('/activeOverview')}
                  >
                    나의 여정
                  </Link>
                </li>
                <li>
                  <SmartLink
                    href="/guestBook"
                    as="/guestBook"
                    className={getMenuClass('/guestBook')}
                  >
                    방명록
                  </SmartLink>
                </li>
                {/* 놀이터: 마우스를 올리거나 Tab 으로 들어오면 하위 메뉴가 펼쳐진다 */}
                <li className="nav-dropdown">
                  <button
                    type="button"
                    className={`nav-dropdown-toggle ${isPlaygroundActive ? 'active' : ''}`}
                    aria-haspopup="true"
                  >
                    {PLAYGROUND_TITLE}
                    <FontAwesomeIcon icon={faChevronDown} className="nav-dropdown-arrow" />
                  </button>
                  <ul className="nav-dropdown-menu">
                    {PLAYGROUND_MENUS.map(menu => (
                      <li key={menu.href}>
                        <Link
                          href={menu.href}
                          className={getMenuClass(menu.href)}
                          // 누른 뒤 포커스가 남아 있으면 메뉴가 계속 펼쳐져 있으므로 포커스를 뺀다
                          onClick={event => event.currentTarget.blur()}
                        >
                          <span className="nav-dropdown-label">{menu.label}</span>
                          <span className="nav-dropdown-desc">{menu.desc}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </li>
                {userStatus ? (
                  <>
                    <li>
                      <Link
                        href="/userModi"
                        className={getMenuClass('/userModi')}
                      >
                        {userId} 비밀번호 변경
                      </Link>
                    </li>
                    <li>
                      <Link
                        href="/"
                        onClick={() => {
                          dispatch(logout());
                          // 로그아웃 후 페이지 새로고침
                          setTimeout(() => {
                            window.location.reload();
                          }, 100);
                        }}
                      >
                        로그아웃
                      </Link>
                    </li>
                  </>
                ) : (
                  <li>
                    <Link
                      href="/login"
                      as="/login"
                      className={getMenuClass('/login')}
                    >
                      로그인/회원가입
                    </Link>
                  </li>
                )}
              </ul>
            </div>
            <div className={`nav-elements`}>
              {/* 오른쪽 도구 모음: 시즌 테마 고르기 + 다크모드 */}
              <div className="nav-tools">
                <SeasonThemeButton align="right" />
                <DarkModeButton darkV={darkV} onToggle={() => dispatch(toggleDarkAndLight())} />
              </div>
            </div>
          </div>
        </nav>
      </div>
    </>
  );
};
const Mo = props => {
  const userStatus = useAppSelector(state => state.user.status);
  const userId = useAppSelector(state => state.user.id);
  const [showNavbar, setShowNavbar] = useState(false);
  const today = dayjs(); // 현재 날짜 및 시간을 가져옵니다
  const formattedDate = today.format('YY년MM월DD일'); // 원하는 형식으로 날짜를 포맷합니다
  const dispatch = useAppDispatch();

  const handleShowNavbar = () => {
    setShowNavbar(!showNavbar);
    if (!showNavbar) {
      document.body.style.overflow = 'hidden'; // body에 CSS를 적용
    } else {
      document.body.style.overflow = 'auto'; // body에 CSS를 적용
    }
  };

  const [expanded, setExpanded] = useState(false);

  // 펼침 메뉴(나의 여정 등)를 누르면 펼치고, 이미 펼친 것을 다시 누르면 접는다
  const handleChange = panel => () => {
    setExpanded(panel === expanded ? false : panel);
  };

  return (
    <>
      <div className="mo_display">
        {/* 왼쪽 도구 모음: 다크모드 + 시즌 테마 고르기 */}
        <div className="logo nav-tools" style={{ zIndex: 25 }}>
          <DarkModeButton darkV={props.darkV} onToggle={() => dispatch(toggleDarkAndLight())} />
          <SeasonThemeButton align="left" />
        </div>
        <div style={{ zIndex: 25 }}>
          <Link href="/" aria-label="홈으로">
            <FontAwesomeIcon icon={faHome} />
          </Link>
        </div>
        <button
          type="button"
          className="menu-icon"
          onClick={handleShowNavbar}
          aria-label={showNavbar ? '메뉴 닫기' : '메뉴 열기'}
          aria-expanded={showNavbar}
        >
          {!showNavbar ? (
            <FontAwesomeIcon icon={faBars} />
          ) : (
            <FontAwesomeIcon icon={faTimes} />
          )}
        </button>
        {/* 오른쪽에서 열리는 모바일 메뉴 (배경색은 nav.css 의 .mobile-drawer) */}
        <div className={`nav-elements main mobile-drawer ${showNavbar ? 'active' : ''}`}>
          <div className={'navUp'}>
            <Typed
              setText={[
                '안녕하세요!<br/> <strong> 지수 </strong>의 블로그입니다.',
                '오늘(' + formattedDate + ')도 <br/>좋은 하루 보내세여>__@',
              ]}
            ></Typed>
          </div>
          <div className={'navDown'}>
            <nav className="mobile-nav">
              <Link href="/" onClick={handleShowNavbar} className="nav-item">
                블로그 주인
              </Link>

              <div className="nav-item">
                <button className="nav-toggle" onClick={handleChange(1)}>
                  <span>나의 여정</span>
                  <FontAwesomeIcon
                    icon={expanded === 1 ? faChevronUp : faChevronDown}
                  />
                </button>
                <div
                  className={`nav-submenu ${expanded === 1 ? 'expanded' : ''}`}
                >
                  <Link
                    href="/activeOverview/Project"
                    onClick={handleShowNavbar}
                    className="nav-subitem"
                  >
                    참여프로젝트
                  </Link>
                  <Link
                    href="/activeOverview/Skills"
                    onClick={handleShowNavbar}
                    className="nav-subitem"
                  >
                    기술 스택
                  </Link>
                  <Link
                    href="/activeOverview/Architecture"
                    onClick={handleShowNavbar}
                    className="nav-subitem"
                  >
                    블로그 구조
                  </Link>
                  <Link
                    href="/activeOverview/Github"
                    onClick={handleShowNavbar}
                    className="nav-subitem"
                  >
                    블로그 변경 이력
                  </Link>
                  {/* <Link
                    href="/activeOverview/StudyHistory"
                    onClick={handleShowNavbar}
                    className="nav-subitem"
                  >
                    공부 일지
                  </Link> */}
                </div>
              </div>

              <SmartLink
                href="/guestBook"
                onClick={handleShowNavbar}
                className="nav-item"
              >
                방명록
              </SmartLink>

              {/* 놀이터 (우리 동네, 실베) */}
              <div className="nav-item">
                <button className="nav-toggle" onClick={handleChange(3)}>
                  <span>{PLAYGROUND_TITLE}</span>
                  <FontAwesomeIcon
                    icon={expanded === 3 ? faChevronUp : faChevronDown}
                  />
                </button>
                <div
                  className={`nav-submenu ${expanded === 3 ? 'expanded' : ''}`}
                >
                  {PLAYGROUND_MENUS.map(menu => (
                    <Link
                      key={menu.href}
                      href={menu.href}
                      onClick={handleShowNavbar}
                      className="nav-subitem"
                    >
                      {menu.label}
                    </Link>
                  ))}
                </div>
              </div>

              {userStatus ? (
                <div className="nav-item">
                  <button className="nav-toggle" onClick={handleChange(2)}>
                    <span>로그아웃 & 수정</span>
                    <FontAwesomeIcon
                      icon={expanded === 2 ? faChevronUp : faChevronDown}
                    />
                  </button>
                  <div
                    className={`nav-submenu ${expanded === 2 ? 'expanded' : ''}`}
                  >
                    <Link
                      href="/"
                      onClick={() => {
                        dispatch(logout());
                        // 로그아웃 후 페이지 새로고침
                        setTimeout(() => {
                          window.location.reload();
                        }, 100);
                      }}
                      className="nav-subitem"
                    >
                      {userId} 로그아웃
                    </Link>
                    <Link
                      href="/userModi"
                      onClick={handleShowNavbar}
                      className="nav-subitem"
                    >
                      {userId} 비밀번호 변경
                    </Link>
                  </div>
                </div>
              ) : (
                <Link
                  href="/login"
                  as="/login"
                  onClick={handleShowNavbar}
                  className="nav-item"
                >
                  로그인/회원가입
                </Link>
              )}
            </nav>
          </div>
        </div>
      </div>
    </>
  );
};
const Navigation = () => {
  const darkV = useAppSelector(state => state.darkAndLight.value);
  // ※ <body data-theme="dark|light"> 는 redux/provider.tsx 의 ThemaMod 가 바꿔 준다.
  //   (예전에는 여기서 화면을 그리는 도중에 document.body 를 직접 바꿨다)
  return (
    <>
      <Pc></Pc>
      <Mo darkV={darkV}></Mo>
    </>
  );
};

export default Navigation;
