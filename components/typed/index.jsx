'use client';

import { useEffect, useRef } from 'react';
import Typed from 'typed.js';

// 문장 배열을 문자열 하나로 합칠 때 쓰는 구분자 (문장 안에 나올 일이 없는 문자)
const TEXT_SEPARATOR = '\u0000';

// 글자가 한 글자씩 타이핑되는 효과 (setText: 보여줄 문장 배열)
// ※ React 컴포넌트 이름은 대문자로 시작해야 Hook 규칙 검사가 제대로 동작한다.
function TypedText({ setText }) {
  const el = useRef(null);

  // 부모가 그릴 때마다 새 배열을 넘겨도, 문장 내용이 같으면 타이핑을 다시 시작하지 않도록
  // 배열 대신 "내용을 합친 문자열"을 기준으로 삼는다.
  const textKey = setText.join(TEXT_SEPARATOR);

  useEffect(() => {
    const options = {
      strings: textKey.split(TEXT_SEPARATOR),
      typeSpeed: 90,
      backSpeed: 80,
      loop: true, // 루프 설정
      loopCount: Infinity, // 무한 루프
    };

    const typed = new Typed(el.current, options);
    return () => {
      typed.destroy();
    };
  }, [textKey]);

  return (
    <div className="App">
      <span ref={el} />
    </div>
  );
}
export default TypedText;
