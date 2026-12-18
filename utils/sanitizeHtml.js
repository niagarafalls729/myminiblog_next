/**
 * HTML 정화(sanitize) 유틸 - XSS(스크립트 삽입) 방지
 *
 * 게시글 본문처럼 사용자가 쓴 HTML 을 dangerouslySetInnerHTML 로 화면에 그릴 때는
 * 반드시 이 함수를 거친 값을 넣는다.
 *
 *   <div dangerouslySetInnerHTML={{ __html: sanitizeHtml(본문) }} />
 *
 * 하는 일
 *  - <script>, onerror="..." 같은 이벤트 속성, javascript: 링크 등 위험한 내용을 지운다.
 *  - <style>, <form>, <input> 등 페이지 모양을 바꾸거나 가짜 입력창을 만들 수 있는 태그를 지운다.
 *  - <iframe> 은 유튜브 동영상 주소일 때만 남긴다.
 *  - 새 창으로 열리는 링크(target 속성)에는 rel="noopener noreferrer" 를 붙인다.
 *  - style 속성은 글자색·배경색 같은 안전한 CSS 만, class 속성은 에디터용 ql-* 만 남긴다.
 *
 * 주의
 *  - DOMPurify 는 브라우저 DOM 이 있어야 동작한다.
 *    서버 렌더링(SSR) 중에는 정화할 수 없으므로 빈 문자열을 돌려준다.
 *    (게시글 본문은 모두 브라우저에서 API 로 받아오므로 화면에는 영향이 없다.)
 */
import DOMPurify from 'dompurify';
import { API_BASE_URL, OLD_BACKEND_ORIGINS } from '@/data/siteData';

// iframe 으로 넣어도 되는 주소 (유튜브 동영상 embed 만 허용)
const ALLOWED_IFRAME_SRC_PREFIXES = [
  'https://www.youtube.com/embed/',
  'https://youtube.com/embed/',
  'https://www.youtube-nocookie.com/embed/',
];

// 기본 허용 목록 외에 추가로 지울 태그
const FORBIDDEN_TAGS = [
  'style', // 페이지 전체 CSS 를 바꿀 수 있음
  'form', // 가짜 로그인 창 등을 만들 수 있음
  'input',
  'button',
  'select',
  'textarea',
];

// 기본 허용 목록 외에 추가로 남길 속성
const EXTRA_ALLOWED_ATTRIBUTES = [
  'target', // 링크 새 창 열기
  'allow', // iframe 동영상 옵션
  'allowfullscreen', // iframe 전체화면
  'frameborder', // iframe 테두리
];

// DOMPurify 훅은 전역으로 등록되므로 한 번만 등록한다.
/*
 * style 속성에서 남겨 둘 CSS 속성
 *  - 에디터(Quill)는 글자색·배경색만 style 로 넣는다. (정렬·크기 등은 ql-* class 로 넣는다)
 *  - 크롤링한 글(dcbest)의 이미지 크기 정도만 더 허용한다.
 *  - position, z-index, top/left 같은 속성은 지운다.
 *    (남겨 두면 "화면 전체를 덮는 가짜 링크" 같은 글을 만들 수 있다)
 */
const ALLOWED_STYLE_PROPERTIES = new Set([
  'color',
  'background-color',
  'text-align',
  'font-weight',
  'font-style',
  'text-decoration',
  'width',
  'height',
  'max-width',
]);

// class 속성은 에디터(Quill)가 쓰는 ql-* 만 남긴다. (사이트 CSS 의 class 를 빌려 화면을 덮는 것 방지)
const ALLOWED_CLASS_PREFIX = 'ql-';

// style 속성에서 허용한 CSS 속성만 남긴다
const keepSafeStyle = node => {
  if (!node.hasAttribute('style')) {
    return;
  }
  const safeDeclarations = [];
  for (let i = 0; i < node.style.length; i++) {
    const property = node.style[i];
    if (ALLOWED_STYLE_PROPERTIES.has(property)) {
      safeDeclarations.push(`${property}: ${node.style.getPropertyValue(property)}`);
    }
  }
  if (safeDeclarations.length > 0) {
    node.setAttribute('style', safeDeclarations.join('; '));
  } else {
    node.removeAttribute('style');
  }
};

// class 속성에서 ql-* 만 남긴다
const keepSafeClass = node => {
  if (!node.hasAttribute('class')) {
    return;
  }
  const safeClasses = Array.from(node.classList).filter(name =>
    name.startsWith(ALLOWED_CLASS_PREFIX)
  );
  if (safeClasses.length > 0) {
    node.setAttribute('class', safeClasses.join(' '));
  } else {
    node.removeAttribute('class');
  }
};

let isHookRegistered = false;

const isAllowedIframeSrc = src => {
  if (!src) {
    return false;
  }
  return ALLOWED_IFRAME_SRC_PREFIXES.some(prefix => src.startsWith(prefix));
};

const registerHooks = () => {
  if (isHookRegistered) {
    return;
  }

  // 1) 유튜브가 아닌 iframe 은 통째로 지운다.
  DOMPurify.addHook('uponSanitizeElement', (node, data) => {
    if (data.tagName !== 'iframe') {
      return;
    }
    const src = node.getAttribute('src');
    if (!isAllowedIframeSrc(src)) {
      node.parentNode?.removeChild(node);
    }
  });

  // 2) target 속성이 있는 링크에는 rel="noopener noreferrer" 를 붙인다.
  //    (새 창에서 열린 페이지가 window.opener 로 우리 페이지를 조작하는 것 방지)
  DOMPurify.addHook('afterSanitizeAttributes', node => {
    if (node.tagName === 'A' && node.hasAttribute('target')) {
      node.setAttribute('rel', 'noopener noreferrer');
    }
    // 글자 노드 등은 속성이 없으므로 요소(Element)일 때만 검사한다
    if (node.nodeType === 1) {
      keepSafeStyle(node);
      keepSafeClass(node);
    }
  });

  isHookRegistered = true;
};

/**
 * 위험한 내용을 제거한 HTML 문자열을 돌려준다.
 * @param {string} dirtyHtml 사용자가 작성한 HTML
 * @returns {string} 정화된 HTML (서버 렌더링 중이거나 값이 없으면 '')
 */
// 예전 백엔드 주소(http://IP:4000)로 저장된 이미지를 지금 주소(https://도메인/backend)로 바꾼다.
//  (DB 는 그대로 두고 화면에 그릴 때만 바꾼다)
function replaceOldBackendUrls(html) {
  if (!API_BASE_URL) return html;
  let result = html;
  for (const oldOrigin of OLD_BACKEND_ORIGINS) {
    result = result.split(oldOrigin).join(API_BASE_URL);
  }
  return result;
}

export default function sanitizeHtml(dirtyHtml) {
  if (typeof dirtyHtml !== 'string' || dirtyHtml === '') {
    return '';
  }

  // 서버 렌더링 중 (브라우저 DOM 없음) → 정화할 수 없으므로 아무것도 그리지 않는다.
  if (typeof window === 'undefined' || !DOMPurify.isSupported) {
    return '';
  }

  registerHooks();

  return DOMPurify.sanitize(replaceOldBackendUrls(dirtyHtml), {
    ADD_TAGS: ['iframe'],
    ADD_ATTR: EXTRA_ALLOWED_ATTRIBUTES,
    FORBID_TAGS: FORBIDDEN_TAGS,
  });
}
