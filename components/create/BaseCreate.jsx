'use client';
import { useState, useRef, useEffect, useCallback } from 'react';
import useIsClient from '@/hooks/useIsClient';

import Button from '@/components/ui/Button';
import styles from './create.module.css';
import Input from '@/components/ui/Input';
import PageHeader from '@/components/layout/PageHeader';
import BasicEditor from '@/components/editor/index';
import { useAppSelector } from '@/redux/hooks';
import { axiosGet } from '@/api/baseGet';
import { usePathname } from 'next/navigation';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faRefresh } from '@fortawesome/free-solid-svg-icons';

import Swal from 'sweetalert2';

// captcha 를 아직 못 받았을 때 (처음 받는 중 / 받기 실패)
const EMPTY_CAPTCHA = { number: null, token: '' };

// 서버(GET /captcha)에서 새 captcha 를 받아 { number, token } 으로 돌려준다.
//  - 받지 못하면 EMPTY_CAPTCHA 를 돌려준다. (저장할 때 다시 받도록 안내한다)
const fetchCaptcha = async () => {
  try {
    const res = await axiosGet('captcha');
    return { number: res.captcha, token: res.captchaToken };
  } catch (error) {
    console.error('captcha 불러오기 실패:', error);
    return EMPTY_CAPTCHA;
  }
};

export default function BaseCreate(props) {
  const { originForm, save } = props;
  const path = usePathname().split('/');

  // 글쓰기 화면인지 확인 (주소: /guestBook/create → 글쓰기,  /guestBook/modify/번호 → 수정)
  const isCreateMode = path[2] == 'create';

  // 브라우저에서 그리는 중인지 (서버 렌더링 때는 false → 'loading....' 표시)
  const mounted = useIsClient();
  const userStatus = useAppSelector(state => state.user.status);
  const isTitle = useRef(null);
  const isContents = useRef(null);
  const isCaptcha = useRef(null);
  const isPw = useRef(null);
  // 저장 중인지 (저장하기 버튼을 여러 번 눌러 글이 두 번 올라가는 것을 막는다)
  const isSaving = useRef(false);
  const [saving, setSaving] = useState(false);

  const [titlelErr, settitlelErr] = useState(false);
  const [helperText, setHelperText] = useState('');

  // 비회원 글쓰기일 때만 captcha 를 쓴다.
  const needsCaptcha = isCreateMode && !userStatus;

  // captcha: 서버(GET /captcha)에서 받은 숫자와 토큰
  //  - number : 화면에 보여줄 4자리 숫자
  //  - token  : 글 등록 때 입력한 숫자와 같이 보내는 값 (서버가 이 둘로 맞는지 확인한다)
  //  ※ 예전에는 화면에서 숫자를 만들고 화면에서만 비교해서, API 를 직접 부르면 건너뛸 수 있었다.
  const [captcha, setCaptcha] = useState(EMPTY_CAPTCHA);

  // 새로고침 버튼을 누르거나 저장을 시도한 뒤 새 captcha 를 받는다.
  //  - 한 번 서버에서 확인한 captcha 는 다시 쓸 수 없어서 저장을 시도할 때마다 새로 받는다.
  const loadCaptcha = useCallback(async () => {
    const nextCaptcha = await fetchCaptcha();
    setCaptcha(nextCaptcha);
    // 예전 숫자로 입력한 값은 지운다.
    if (isCaptcha.current) {
      isCaptcha.current.value = '';
    }
  }, []);

  // 비회원 글쓰기 화면이 되면 captcha 를 받아 온다.
  // (로그인이 만료돼 로그아웃된 경우에도 비회원 화면으로 바뀌면서 여기서 받아 온다)
  useEffect(() => {
    if (!needsCaptcha) {
      return;
    }
    // 응답이 오기 전에 화면을 벗어나면 그 응답은 무시한다.
    let ignore = false;
    fetchCaptcha().then(nextCaptcha => {
      if (!ignore) {
        setCaptcha(nextCaptcha);
      }
    });
    return () => {
      ignore = true;
    };
  }, [needsCaptcha]);

  // 수정 화면에서 부모가 넘겨준 원래 글 (글쓰기 화면이면 없음)
  // ※ 예전에는 state 로 한 번 더 복사했는데, props 를 그대로 쓰면 되므로 복사하지 않는다.
  const form = originForm;

  // 수정하는 글이 회원 글인지 (회원 글은 글쓴이 계정 비밀번호로 확인한다)
  const isMemberPost = form?.member_create === 'Y';

  const errCHK = () => {
    const titleValue = isTitle.current.value;
    if (titleValue.length === 0) {
      settitlelErr(true);
      setHelperText('제목을 입력해주세요!!!!');
    } else {
      settitlelErr(false);
      setHelperText('');
    }
  };
  const handleClickRefreshCaptcha = () => loadCaptcha();

  // 비밀번호 입력칸 안내 문구
  const getPasswordPlaceholder = () => {
    if (isCreateMode) {
      return '비밀번호 입력';
    }
    if (isMemberPost) {
      return '계정 비밀번호 입력';
    }
    return '글 작성 시 입력한 비밀번호 입력';
  };

  const fn_save = async () => {
    // 이미 저장 중이면 무시 (버튼 연타 방지)
    if (isSaving.current) {
      return;
    }

    // 제목은 꼭 있어야 한다
    if (!isTitle.current.value.trim()) {
      errCHK();
      isTitle.current.focus();
      return Swal.fire('제목을 입력해주세요!');
    }

    // 글쓰기: 비회원은 captcha 를 확인한다. (로그인 회원은 통과)
    //  - 여기서는 잘못 입력했는지만 먼저 알려 주고, 진짜 확인은 서버에서 한다.
    const captchaAnswer = needsCaptcha ? isCaptcha.current.value.trim() : '';
    if (needsCaptcha) {
      if (!captcha.token) {
        loadCaptcha();
        return Swal.fire('Captcha를 불러오지 못했습니다. 잠시 후 다시 시도해주세요.');
      }
      if (String(captcha.number) !== captchaAnswer) {
        return Swal.fire('Captcha가 틀립니다!');
      }
    }

    // 비밀번호
    //  - 비회원 글쓰기: 나중에 수정·삭제할 때 쓰므로 꼭 입력한다.
    //    (비밀번호 없이 올린 글은 서버가 수정·삭제를 막아서 아무도 지울 수 없게 된다)
    //  - 수정: 맞는지는 서버에서 확인한다. (화면으로는 글 비밀번호가 내려오지 않음) 여기서는 입력했는지만 확인한다.
    const needsPassword = !isCreateMode || !userStatus;
    if (needsPassword && !isPw.current.value) {
      isPw.current.focus();
      return Swal.fire('비밀번호를 입력해주세요!');
    }

    // ※ 작성자(id)와 회원 여부(member_create)는 보내지 않는다.
    //   서버가 로그인 토큰으로 정한다. (회원: 계정 아이디 / 비회원: '익명XXXX')
    //   로그인 토큰은 이 화면을 쓰는 페이지에서 savePost 로 같이 보낸다. (app/guestBook/create/page.jsx)
    const createForm = {
      title: isTitle.current.value,
      contents: isContents.current.getContents
        ? isContents.current.getContents()
        : isContents.current.text,
      password: isPw.current.value,
    };
    if (needsCaptcha) {
      createForm.captchaAnswer = captchaAnswer;
      createForm.captchaToken = captcha.token;
    }
    // ※ 비밀번호가 브라우저 콘솔에 찍히지 않도록 createForm 을 로그로 남기지 않는다.
    isSaving.current = true;
    setSaving(true);
    try {
      await save(createForm);
    } finally {
      isSaving.current = false;
      setSaving(false);
      // 서버에서 한 번 확인한 captcha 는 다시 쓸 수 없으므로 새로 받는다.
      // (저장에 성공하면 목록으로 이동하므로 실패해서 화면에 남았을 때를 위한 것)
      if (needsCaptcha) {
        loadCaptcha();
      }
    }
  };

  return !mounted ? (
    'loading....'
  ) : (
    <div className={`page-shell page-shell--narrow ${styles.create_wrap}`}>
      <PageHeader
        eyebrow={isCreateMode ? 'Write' : 'Edit'}
        title={isCreateMode ? '새 글 쓰기' : '글 수정하기'}
        description={
          isCreateMode
            ? '편하게 한마디 남겨주세요. 이미지는 붙여넣기(Ctrl+V)로도 올릴 수 있어요.'
            : '내용을 고친 뒤 비밀번호를 입력하고 저장해주세요.'
        }
      />

      {/* 입력 칸 전체를 감싸는 카드 */}
      <div className={styles.formCard}>
        {/* 제목 */}
        <div>
          <Input
            placeholder="제목"
            helperText={helperText}
            fullWidth
            error={titlelErr}
            onBlur={errCHK}
            onChange={errCHK}
            ref={isTitle}
            defaultValue={form?.title || ''}
            autoFocus={form?.title && true}
          />
        </div>

        {/* 본문 에디터 */}
        <div className={styles.editorWrap}>
          {/* 에디터 높이는 create.module.css 의 .editorWrap 에서 정한다 */}
          <BasicEditor value={form?.contents || ''} ref={isContents} />
        </div>

        {/* captcha (비회원 글쓰기일 때만) */}
        <div
          className={styles.captchaSection}
          style={{
            display: needsCaptcha ? 'flex' : 'none',
          }}
        >
          <div className={styles.captchaContainer}>
            <div className={styles.captchaDisplay}>
              {/* 서버에서 숫자를 받기 전에는 ---- 로 보인다 */}
              <span className={styles.captchaText}>{captcha.number ?? '----'}</span>
              <button
                className={styles.refreshButton}
                onClick={handleClickRefreshCaptcha}
                type="button"
                aria-label="captcha 숫자 새로 받기"
              >
                <FontAwesomeIcon icon={faRefresh} />
              </button>
            </div>
          </div>
          <div className={styles.captchaInput}>
            <Input
              type="number"
              placeholder="captcha 번호 입력"
              fullWidth
              ref={isCaptcha}
            />
          </div>
        </div>

        {/* 비밀번호 입력
            - 글쓰기 : 비회원만 입력 (나중에 수정/삭제할 때 쓰는 비밀번호)
            - 수정   : 모두 입력 (회원 글은 계정 비밀번호, 비회원 글은 글 쓸 때 입력한 비밀번호)
                       → 맞는지는 서버에서 확인한다. */}
        <div
          className={styles.passwordSection}
          style={{ display: isCreateMode && userStatus ? 'none' : 'flex' }}
        >
          <div className={styles.passwordInput}>
            {/* 예전에는 글쓰기 때 type="number" 라 숫자만 되고 입력한 비밀번호가 그대로 보였다 */}
            <Input
              type="password"
              autoComplete={isCreateMode ? 'new-password' : 'current-password'}
              placeholder={getPasswordPlaceholder()}
              fullWidth
              ref={isPw}
            />
          </div>
        </div>

        {/* 저장 */}
        <div className={styles.saveRow}>
          <Button
            fullWidth
            variant="primary"
            size="large"
            onClick={fn_save}
            disabled={saving}
          >
            {saving ? '저장하는 중...' : '저장하기'}
          </Button>
        </div>
      </div>
    </div>
  );
}
