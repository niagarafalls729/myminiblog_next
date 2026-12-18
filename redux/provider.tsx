'use client';

import store from '@/redux/store';
import { Provider } from 'react-redux';
import * as React from 'react';
import { PersistGate } from 'redux-persist/integration/react';
import { persistStore } from 'redux-persist';
import { useAppSelector } from '@/redux/hooks';


export let persistor = persistStore(store);

export function ThemaMod({ children }: { children: React.ReactNode }) {
  const darkV = useAppSelector(state => state.darkAndLight.value);

  // 다크모드 상태를 <html data-theme="dark|light"> 에 적용
  //  - 처음 열 때는 app/layout.tsx 의 THEME_INIT_SCRIPT 가 화면을 그리기 전에 먼저 붙여 둔다. (흰 화면 깜빡임 방지)
  //  - 여기서는 버튼으로 바꿨을 때 따라 바꾼다.
  React.useEffect(() => {
    document.documentElement.setAttribute('data-theme', darkV ? 'dark' : 'light');
  }, [darkV]);

  return <>{children}</>;
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <Provider store={store}>
      <PersistGate loading={null} persistor={persistor}>
        <ThemaMod>{children}</ThemaMod>
      </PersistGate>
    </Provider>
  );
}
