'use client';
import { useState, useRef } from 'react';
import useIsClient from '@/hooks/useIsClient';

import Button from '@/components/ui/Button';
import styles from './create.module.css';
import Input from '@/components/ui/Input';
import PageHeader from '@/components/layout/PageHeader';
import BasicEditor from '@/components/editor/index';
import { useAppSelector } from '@/redux/hooks';
import { usePathname } from 'next/navigation';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faRefresh } from '@fortawesome/free-solid-svg-icons';

import dayjs from 'dayjs';
import Swal from 'sweetalert2';

// captcha 용 4자리 숫자 (1000 ~ 9999)
const generateRandomNumber = () =>
  Math.floor(Math.random() * (9999 - 1000 + 1)) + 1000;

export default function BaseCreate(props) {
  const { originForm, save } = props;
  const path = usePathname().split('/');

  // 글쓰기 화면인지 확인 (주소: /guestBook/create → 글쓰기,  /guestBook/modify/번호 → 수정)
  const isCreateMode = path[2] == 'create';

  // 브라우저에서 그리는 중인지 (서버 렌더링 때는 false → 'loading....' 표시)
  const mounted = useIsClient();
  const userStatus = useAppSelector(state => state.user.status);
  const userId = useAppSelector(state => state.user.id);
  const isTitle = useRef(null);
  const isContents = useRef(null);
  const isCaptcha = useRef(null);
  const isPw = useRef(null);
  // 저장 중인지 (저장하기 버튼을 여러 번 눌러 글이 두 번 올라가는 것을 막는다)
  const isSaving = useRef(false);
  const [saving, setSaving] = useState(false);

  const [titlelErr, settitlelErr] = useState(false);
  const [helperText, setHelperText] = useState('');
  // captcha 숫자: 처음 한 번 만들고, 새로고침 버튼을 누르면 다시 만든다.
  // (captcha 는 브라우저에서만 그리므로 서버와 숫자가 달라도 문제없다)
  const [captcha, setCaptcha] = useState(generateRandomNumber);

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
  const handleClickShowPassword = () => setCaptcha(generateRandomNumber);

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
    if (!userStatus && isCreateMode && captcha != isCaptcha.current.value) {
      return Swal.fire('Captcha가 틀립니다!');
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

    const createForm = {
      title: isTitle.current.value,
      contents: isContents.current.getContents
        ? isContents.current.getContents()
        : isContents.current.text,
      id: userStatus ? userId : '익명' + dayjs().format('mmss'),
      member_create: userStatus ? 'Y' : 'N',
      password: isPw.current.value,
    };
    // ※ 비밀번호가 브라우저 콘솔에 찍히지 않도록 createForm 을 로그로 남기지 않는다.
    isSaving.current = true;
    setSaving(true);
    try {
      await save(createForm);
    } finally {
      isSaving.current = false;
      setSaving(false);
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
            display: userStatus || !isCreateMode ? 'none' : 'flex',
          }}
        >
          <div className={styles.captchaContainer}>
            <div className={styles.captchaDisplay}>
              <span className={styles.captchaText}>{captcha}</span>
              <button
                className={styles.refreshButton}
                onClick={handleClickShowPassword}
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
