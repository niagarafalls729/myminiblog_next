import { createSlice } from '@reduxjs/toolkit';

// 로그인하지 않은 상태 (처음 값이자 로그아웃했을 때 돌아갈 값)
//  - 로그인 정보를 브라우저에 저장하고 다시 불러오는 일은 redux-persist(redux/store.ts)가 한다.
//  - 예전에는 페이지를 열 때 localStorage 'user' 값으로 처음 값을 만들고 로그아웃 때 그 값으로 되돌려서,
//    "로그인 → 새로고침 → 로그아웃" 하면 로그인 상태로 되돌아가는 버그가 있었다.
const LOGGED_OUT_USER = {
  id: '',
  status: false,
  email: '',
  // 로그인 때 서버가 내려준 토큰
  //  - 글·댓글을 등록할 때 "Authorization: Bearer 토큰" 헤더로 보낸다. (api/baseGet.js savePost)
  //  - 서버는 이 토큰으로 작성자를 정한다. 화면이 보내는 id 는 믿지 않는다.
  token: '',
};

// 예전에 따로 저장하던 localStorage 키 (지금은 쓰지 않아서 로그인·로그아웃 때 지운다)
const LEGACY_USER_STORAGE_KEY = 'user';

const removeLegacyUserStorage = () => {
  if (typeof window !== 'undefined') {
    localStorage.removeItem(LEGACY_USER_STORAGE_KEY);
  }
};

const userSlice = createSlice({
  name: 'user',
  initialState: LOGGED_OUT_USER,
  reducers: {
    setUser: (state, action) => {
      state.status = true;
      state.email = action.payload.email;
      state.id = action.payload.id;
      // 토큰을 넘기지 않으면(예: 이메일만 바꿀 때) 원래 토큰을 그대로 둔다.
      if (action.payload.token !== undefined) {
        state.token = action.payload.token;
      }
      removeLegacyUserStorage();
    },
    logout: () => {
      removeLegacyUserStorage();
      return LOGGED_OUT_USER;
    },
  },
});

export const { setUser, logout } = userSlice.actions;

// export const selectId = (state) => state.user.id;
// export const selectEmail = (state) => state.user.email;
// export const selectUsername = (state) => state.user.username;

export default userSlice.reducer;
