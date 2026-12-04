'use client';
/**
 * 지금 브라우저에서 화면을 그리고 있는지 알려주는 훅
 *
 *   const isClient = useIsClient();
 *   if (!isClient) return '로딩 중...';
 *
 * - 서버 렌더링(SSR)과 첫 hydration 때는 false, 그 다음 렌더링부터는 true 를 돌려준다.
 * - window, localStorage 등 브라우저에만 있는 것을 쓰는 화면을
 *   "브라우저에서만 그리기" 위해 사용한다.
 *
 * 예전에는 각 화면마다 아래처럼 썼는데,
 *   const [mounted, setMounted] = useState(false);
 *   useEffect(() => { setMounted(true); }, []);
 * React 19 린트 규칙(react-hooks/set-state-in-effect)이 이 방식을 막기 때문에
 * React 가 권장하는 useSyncExternalStore 방식으로 한 곳에 모았다.
 */
import { useSyncExternalStore } from 'react';

// 바뀔 일이 없는 값이라 구독할 것이 없다.
const subscribe = () => () => {};

export default function useIsClient() {
  return useSyncExternalStore(
    subscribe,
    () => true, // 브라우저에서의 값
    () => false // 서버 렌더링·hydration 때의 값
  );
}
