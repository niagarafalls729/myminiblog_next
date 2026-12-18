'use client';
import { useState, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Swal from 'sweetalert2';
import {
  IoPersonOutline,
  IoLockClosedOutline,
  IoMailOutline,
  IoEyeOutline,
  IoEyeOffOutline,
  IoChatbubblesOutline,
  IoCreateOutline,
  IoSparklesOutline,
} from 'react-icons/io5';

import { savePost, getPost } from '@/api/baseGet';
import { setUser } from '@/redux/features/userSlice';
import { useAppDispatch } from '@/redux/hooks';
import styles from './login.module.css';

/**
 * 로그인 / 회원가입 화면
 *
 * 화면 구성 (PC)
 *   ┌───────────────────┬──────────────────────┐
 *   │ 왼쪽: 소개 패널     │ 오른쪽: 입력 폼         │
 *   │ (그라데이션 배경)   │ [로그인 | 회원가입] 탭   │
 *   └───────────────────┴──────────────────────┘
 * 모바일에서는 소개 패널을 위쪽 띠로 줄여서 보여준다.
 *
 * ※ 서버 호출(login, saveUser)과 입력 검사 규칙(5글자 이상, 이메일 형식)은 예전과 같다.
 *   화면 모양과 사용 편의(엔터로 제출, 처리 중 버튼 잠금)만 바꿨다.
 */

// 이메일 형식 검사용
const EMAIL_PATTERN = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

// 아이디·비밀번호 최소 글자 수
const MIN_LENGTH = 5;

// 왼쪽 소개 패널에 보여줄 "로그인하면 할 수 있는 것"
const BENEFITS = [
  { icon: <IoCreateOutline />, text: '내 이름으로 방명록 남기기' },
  { icon: <IoChatbubblesOutline />, text: '글에 댓글 달고 대화하기' },
  { icon: <IoSparklesOutline />, text: '내가 쓴 글 수정·관리하기' },
];

export default function LoginPage() {
  // 선택된 탭 ('login' 또는 'join')
  const [mode, setMode] = useState('login');

  return (
    <div className={styles.page}>
      {/* 배경의 은은한 빛 */}
      <div className={`${styles.glow} ${styles.glowPink}`} aria-hidden="true" />
      <div className={`${styles.glow} ${styles.glowViolet}`} aria-hidden="true" />

      <div className={styles.card}>
        {/* ───────── 왼쪽: 소개 패널 ───────── */}
        <aside className={styles.intro}>
          <Link href="/" className={styles.logo}>
            Jisu<span className={styles.logoDot}>.</span>dev
          </Link>

          <div className={styles.introText}>
            <h1 className={styles.introTitle}>
              {mode === 'login' ? (
                <>
                  다시 오셨군요,
                  <br />
                  반가워요!
                </>
              ) : (
                <>
                  처음 오셨나요?
                  <br />
                  환영합니다!
                </>
              )}
            </h1>
            <p className={styles.introDesc}>
              로그인하면 블로그를 더 편하게 이용할 수 있어요.
            </p>
          </div>

          <ul className={styles.benefits}>
            {BENEFITS.map(benefit => (
              <li key={benefit.text} className={styles.benefit}>
                <span className={styles.benefitIcon} aria-hidden="true">
                  {benefit.icon}
                </span>
                {benefit.text}
              </li>
            ))}
          </ul>
        </aside>

        {/* ───────── 오른쪽: 입력 폼 ───────── */}
        <section className={styles.formSide}>
          {/* 로그인 / 회원가입 전환 탭 (선택된 쪽으로 배경이 미끄러진다) */}
          <div
            className={`${styles.tabs} ${mode === 'join' ? styles.tabsJoin : ''}`}
            role="tablist"
          >
            <span className={styles.tabSlider} aria-hidden="true" />
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={`${styles.tab} ${mode === 'login' ? styles.tabActive : ''}`}
              onClick={() => setMode('login')}
            >
              로그인
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'join'}
              className={`${styles.tab} ${mode === 'join' ? styles.tabActive : ''}`}
              onClick={() => setMode('join')}
            >
              회원가입
            </button>
          </div>

          {mode === 'login' ? (
            <LoginForm onSwitch={() => setMode('join')} />
          ) : (
            <JoinForm onSwitch={() => setMode('login')} />
          )}
        </section>
      </div>
    </div>
  );
}

// ※ 아래 LoginForm / JoinForm / TextField 는 LoginPage 안이 아니라 파일 최상단에 만든다.
//   (컴포넌트 안에서 컴포넌트를 만들면 화면을 다시 그릴 때마다 새 컴포넌트가 되어
//    "비밀번호 보기" 같은 입력 상태가 계속 초기화된다)

/**
 * 로그인 폼
 */
function LoginForm({ onSwitch }) {
  const idRef = useRef(null);
  const pwRef = useRef(null);
  const router = useRouter();
  const dispatch = useAppDispatch();

  // 서버 응답을 기다리는 중이면 버튼을 잠근다 (두 번 눌러서 두 번 요청되지 않도록)
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async event => {
    event.preventDefault(); // 폼 기본 동작(페이지 새로고침) 막기

    const id = idRef.current.value;
    const pw = pwRef.current.value;

    if (!id || id.length < MIN_LENGTH) {
      return Swal.fire(`아이디는 ${MIN_LENGTH}글자 이상 입력해주세요.`);
    }
    if (!pw || pw.length < MIN_LENGTH) {
      return Swal.fire(`비밀번호는 ${MIN_LENGTH}글자 이상 입력해주세요.`);
    }

    setSubmitting(true);
    try {
      const rtn = await getPost('login', { id, pw });

      if (rtn.code === '0000') {
        // 로그인 성공 → 사용자 정보를 저장하고 홈으로
        dispatch(
          setUser({
            id: rtn.id,
            email: rtn.email,
            status: rtn.status,
            // 글·댓글 등록 때 서버가 작성자를 확인하는 로그인 토큰
            token: rtn.token || '',
          })
        );
        Swal.fire(rtn.message);
        router.push('/');
      } else {
        // 로그인 실패 → 서버 메시지가 있으면 그대로 보여준다
        Swal.fire(rtn.message || '아이디 또는 비밀번호를 확인해주세요.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className={styles.form} onSubmit={handleSubmit}>
      <div className={styles.formHead}>
        <h2 className={styles.formTitle}>로그인</h2>
        <p className={styles.formDesc}>아이디와 비밀번호를 입력해주세요.</p>
      </div>

      <TextField
        label="아이디"
        icon={<IoPersonOutline />}
        inputRef={idRef}
        autoComplete="username"
        placeholder={`${MIN_LENGTH}글자 이상`}
      />
      <PasswordField
        label="비밀번호"
        inputRef={pwRef}
        autoComplete="current-password"
      />

      <button type="submit" className={styles.submit} disabled={submitting}>
        {submitting ? '로그인 중...' : '로그인'}
      </button>

      <p className={styles.switchText}>
        아직 계정이 없으신가요?
        <button type="button" className={styles.switchButton} onClick={onSwitch}>
          회원가입
        </button>
      </p>
    </form>
  );
}

/**
 * 회원가입 폼
 */
function JoinForm({ onSwitch }) {
  const idRef = useRef(null);
  const pwRef = useRef(null);
  const emailRef = useRef(null);

  // 이메일 검사 결과 ('' = 아직 입력 전, 'ok', 'error')
  const [emailState, setEmailState] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const checkEmail = () => {
    const emailValue = emailRef.current.value;
    if (!emailValue) {
      setEmailState('');
    } else if (EMAIL_PATTERN.test(emailValue)) {
      setEmailState('ok');
    } else {
      setEmailState('error');
    }
  };

  // 이메일 아래 안내 문구
  const emailHelper = {
    '': '비밀번호를 찾을 때 사용해요.',
    ok: '올바른 이메일 주소예요.',
    error: '이메일 형식이 올바르지 않아요.',
  }[emailState];

  const handleSubmit = async event => {
    event.preventDefault();

    const id = idRef.current.value;
    const pw = pwRef.current.value;
    const email = emailRef.current.value;

    if (emailState === 'error') {
      return Swal.fire('이메일을 확인해주세요. (비밀번호 찾기에 사용해요)');
    }
    if (!id || id.length < MIN_LENGTH) {
      return Swal.fire(`아이디는 ${MIN_LENGTH}글자 이상 입력해주세요.`);
    }
    if (!pw || pw.length < MIN_LENGTH) {
      return Swal.fire(`비밀번호는 ${MIN_LENGTH}글자 이상 입력해주세요.`);
    }

    setSubmitting(true);
    try {
      const rtn = await savePost('saveUser', { id, pw, email });
      await Swal.fire(rtn.message);
      // 가입 후 화면을 새로 불러와 로그인 탭으로 돌아간다 (예전과 같은 동작)
      location.reload();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className={styles.form} onSubmit={handleSubmit}>
      <div className={styles.formHead}>
        <h2 className={styles.formTitle}>회원가입</h2>
        <p className={styles.formDesc}>간단한 정보만 있으면 바로 시작할 수 있어요.</p>
      </div>

      <TextField
        label="아이디"
        icon={<IoPersonOutline />}
        inputRef={idRef}
        autoComplete="username"
        placeholder={`${MIN_LENGTH}글자 이상`}
      />
      <PasswordField
        label="비밀번호"
        inputRef={pwRef}
        autoComplete="new-password"
      />
      <TextField
        label="이메일"
        type="email"
        icon={<IoMailOutline />}
        inputRef={emailRef}
        autoComplete="email"
        placeholder="name@example.com"
        onChange={checkEmail}
        onBlur={checkEmail}
        status={emailState}
        helper={emailHelper}
      />

      <button type="submit" className={styles.submit} disabled={submitting}>
        {submitting ? '가입 중...' : '회원가입'}
      </button>

      <p className={styles.switchText}>
        이미 계정이 있으신가요?
        <button type="button" className={styles.switchButton} onClick={onSwitch}>
          로그인
        </button>
      </p>
    </form>
  );
}

/**
 * 아이콘이 붙은 입력칸
 *  - status : '' | 'ok' | 'error' (테두리·안내 문구 색이 바뀐다)
 *  - helper : 입력칸 아래 안내 문구 (선택)
 *  - right  : 입력칸 오른쪽 끝에 넣을 요소 (예: 비밀번호 보기 버튼)
 */
function TextField({
  label,
  icon,
  inputRef,
  type = 'text',
  status = '',
  helper,
  right,
  ...inputProps
}) {
  const statusClass =
    status === 'error' ? styles.fieldError : status === 'ok' ? styles.fieldOk : '';

  return (
    <label className={`${styles.field} ${statusClass}`}>
      <span className={styles.fieldLabel}>{label}</span>
      <span className={styles.fieldBox}>
        <span className={styles.fieldIcon} aria-hidden="true">
          {icon}
        </span>
        <input
          ref={inputRef}
          type={type}
          className={styles.fieldInput}
          {...inputProps}
        />
        {right}
      </span>
      {helper && <span className={styles.fieldHelper}>{helper}</span>}
    </label>
  );
}

/**
 * 비밀번호 입력칸 (눈 모양 버튼으로 글자 보이기/숨기기)
 */
function PasswordField({ label, inputRef, autoComplete }) {
  const [showPassword, setShowPassword] = useState(false);

  return (
    <TextField
      label={label}
      icon={<IoLockClosedOutline />}
      inputRef={inputRef}
      type={showPassword ? 'text' : 'password'}
      autoComplete={autoComplete}
      placeholder={`${MIN_LENGTH}글자 이상`}
      right={
        <button
          type="button"
          className={styles.eyeButton}
          onClick={() => setShowPassword(!showPassword)}
          aria-label={showPassword ? '비밀번호 숨기기' : '비밀번호 보기'}
        >
          {showPassword ? <IoEyeOffOutline /> : <IoEyeOutline />}
        </button>
      }
    />
  );
}
