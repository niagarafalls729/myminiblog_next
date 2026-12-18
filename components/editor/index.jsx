'use client';

import { useState, useMemo, useRef, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { forwardRef, useImperativeHandle } from 'react';
import { saveBlob } from '../../api/baseGet';
import useIsClient from '@/hooks/useIsClient';
import Swal from 'sweetalert2';

// 이미지 업로드 실패 안내
// (서버는 jpg, jpeg, png, gif, webp 형식의 10MB 이하 이미지만 받는다. 백엔드 multer/index.js 참고)
const showUploadFailMessage = () => {
  Swal.fire(
    '이미지 업로드 실패',
    'jpg, png, gif, webp 형식의 10MB 이하 이미지만 올릴 수 있습니다.',
    'error'
  );
};

// react-quill-new를 동적으로 import
const ReactQuill = dynamic(
  () => import('react-quill-new').then(mod => mod.default),
  {
    ssr: false,
    loading: () => <p>에디터 로딩 중...</p>,
  }
);

import 'react-quill-new/dist/quill.snow.css';

const BasicEditor = forwardRef(({ style, value }, parent_ref) => {
  // 브라우저에서 그리는 중인지 (서버 렌더링 때는 false → '에디터 로딩 중...' 표시)
  const mounted = useIsClient();
  const [text, setText] = useState(value || '');
  const quillRef = useRef(null);

  // 부모가 넘겨준 value 가 바뀌면 에디터 내용도 그 값으로 바꾼다.
  // (React 권장 방식: useEffect 대신, 그리는 중에 "이전 value" 와 비교해서 바로 반영)
  const [prevValue, setPrevValue] = useState(value);
  if (value !== prevValue) {
    setPrevValue(value);
    setText(value);
  }

  const handleChange = value => {
    setText(value);
  };

  // useImperativeHandle을 사용하여 외부에서 호출 가능한 메서드를 정의
  useImperativeHandle(parent_ref, () => ({
    text,
    getContents: () => {
      if (quillRef.current) {
        const editor = quillRef.current.getEditor();
        return editor.root.innerHTML;
      }
      return text;
    },
  }));

  const containerStyle = {
    ...style,
  };

  // 이미지 붙여넣기 처리 - 브라우저에서 화면이 그려진 뒤 한 번 등록
  useEffect(() => {
    if (!mounted) {
      return;
    }

    const handlePaste = async e => {
      // 에디터는 동적으로 불러오므로, 붙여넣는 시점에 에디터를 꺼낸다.
      const editor = quillRef.current?.getEditor();
      if (!editor) {
        return; // 에디터가 아직 준비되지 않음
      }

      // 에디터 안에서 붙여넣을 때만 처리한다.
      // (예전에는 페이지 어디서 붙여넣든 가로채서, 제목 칸에 붙여넣은 글이 에디터로 들어갔다)
      if (!editor.root.contains(e.target)) {
        return;
      }

      e.preventDefault();
      e.stopPropagation();

      const items = e.clipboardData.items;
      let hasImage = false;

      for (let i = 0; i < items.length; i++) {
        if (items[i].type.indexOf('image') !== -1) {
          hasImage = true;

          const file = items[i].getAsFile();
          if (file) {
            const formData = new FormData();
            formData.append('img', file);

            try {
              const result = await saveBlob('/img', formData);
              // 커서 위치에 넣는다 (커서가 없으면 글 맨 끝)
              const range = editor.getSelection();
              const insertIndex = range ? range.index : editor.getLength();
              editor.insertEmbed(insertIndex, 'image', result.url);
            } catch (error) {
              console.log('붙여넣기 실패:', error);
              showUploadFailMessage();
            }
          }
          break;
        }
      }

      // 이미지가 없으면 텍스트만 허용
      if (!hasImage) {
        const textData = e.clipboardData.getData('text/plain');
        if (textData) {
          const range = editor.getSelection();
          const insertIndex = range ? range.index : editor.getLength();
          // 글자를 드래그로 선택한 채 붙여넣으면 선택한 글자를 먼저 지운다 (일반 붙여넣기와 같게)
          if (range && range.length > 0) {
            editor.deleteText(range.index, range.length);
          }
          editor.insertText(insertIndex, textData);
          editor.setSelection(insertIndex + textData.length, 0);
        }
      }
    };

    // document 레벨에서 이벤트 리스너 추가 (Quill 기본 붙여넣기보다 먼저 받기 위해 capture 사용)
    document.addEventListener('paste', handlePaste, true);

    return () => {
      document.removeEventListener('paste', handlePaste, true);
    };
  }, [mounted]);

  // 이미지 처리를 하는 핸들러
  const imageHandler = () => {
    // 1. 이미지를 저장할 input type=file DOM을 만든다.
    const input = document.createElement('input');
    // 속성 써주기
    input.setAttribute('type', 'file');
    input.setAttribute('accept', 'image/*');
    input.click(); // 에디터 이미지버튼을 클릭하면 이 input이 클릭된다.
    // input이 클릭되면 파일 선택창이 나타난다.

    // input에 변화가 생긴다면 = 이미지를 선택
    input.addEventListener('change', async () => {
      console.log('온체인지');
      const file = input.files[0];
      console.log('ddd', file);
      // multer에 맞는 형식으로 데이터 만들어준다.
      const formData = new FormData();
      formData.append('img', file); // formData는 키-밸류 구조
      // 백엔드 multer라우터에 이미지를 보낸다.
      try {
        const result = await saveBlob('/img', formData);
        console.log('성공 시, 백엔드가 보내주는 데이터', result.url);
        const IMG_URL = result.url;

        // 이 URL을 img 태그의 src에 넣은 요소를 현재 에디터의 커서에 넣어주면 에디터 내에서 이미지가 나타난다
        // src가 base64가 아닌 짧은 URL이기 때문에 데이터베이스에 에디터의 전체 글 내용을 저장할 수있게된다
        // 이미지는 꼭 로컬 백엔드 uploads 폴더가 아닌 다른 곳에 저장해 URL로 사용하면된다.

        // 이미지 태그를 에디터에 써주기 - 여러 방법이 있다.
        if (quillRef.current) {
          const editor = quillRef.current.getEditor(); // 에디터 객체 가져오기
          // 1. 에디터 root의 innerHTML을 수정해주기
          // editor의 root는 에디터 컨텐츠들이 담겨있다. 거기에 img태그를 추가해준다.
          // 이미지를 업로드하면 -> 멀터에서 이미지 경로 URL을 받아와 -> 이미지 요소로 만들어 에디터 안에 넣어준다.
          // editor.root.innerHTML =
          //   editor.root.innerHTML + `<img src=${IMG_URL} /><br/>`; // 현재 있는 내용들 뒤에 써줘야한다.

          // 2. 현재 에디터 커서 위치값을 가져온다 (커서가 없으면 글 맨 끝)
          const range = editor.getSelection();
          const insertIndex = range ? range.index : editor.getLength();
          // 가져온 위치에 이미지를 삽입한다 (예전에는 위치 숫자 대신 range 객체를 넘겨서 엉뚱한 곳에 들어갔다)
          editor.insertEmbed(insertIndex, 'image', IMG_URL);
        }
      } catch (error) {
        console.log('실패했어요ㅠ');
        showUploadFailMessage();
      }
    });
  };

  // Quill 에디터에서 사용하고싶은 모듈들을 설정한다.
  // useMemo를 사용해 modules를 만들지 않는다면 매 렌더링 마다 modules가 다시 생성된다.
  // 그렇게 되면 addrange() the given range isn't in document 에러가 발생한다.
  // -> 에디터 내에 글이 쓰여지는 위치를 찾지 못하는듯
  const modules = useMemo(() => {
    return {
      toolbar: {
        container: [
          ['image'],
          [{ header: [1, 2, 3, false] }],
          ['bold', 'italic', 'underline', 'strike', 'blockquote'],
        ],
        handlers: {
          // 이미지 처리는 우리가 직접 imageHandler라는 함수로 처리할 것이다.
          image: imageHandler,
        },
      },
      clipboard: {
        matchVisual: false,
        onPaste: async (e) => {
          console.log('onPaste 실행됨');
          e.preventDefault();
          e.stopPropagation();
          
          const items = e.clipboardData.items;
          let hasImage = false;
          
          for (let i = 0; i < items.length; i++) {
            console.log('item type:', items[i].type);
            if (items[i].type.indexOf('image') !== -1) {
              hasImage = true;
              console.log('이미지 발견!');
              
              const file = items[i].getAsFile();
              console.log('onPaste에서 이미지 발견:', file);

              if (file) {
                const formData = new FormData();
                formData.append('img', file);

                try {
                  const result = await saveBlob('/img', formData);
                  console.log('onPaste에서 업로드 성공:', result.url);
                  const IMG_URL = result.url;

                  const range = quillRef.current.getEditor().getSelection();
                  quillRef.current.getEditor().insertEmbed(range.index, 'image', IMG_URL);
                } catch (error) {
                  console.log('onPaste에서 업로드 실패:', error);
                  showUploadFailMessage();
                }
              }
              break;
            }
          }
          
          // 이미지가 없으면 텍스트만 허용
          if (!hasImage) {
            const textData = e.clipboardData.getData('text/plain');
            if (textData) {
              const range = quillRef.current.getEditor().getSelection();
              quillRef.current.getEditor().insertText(range.index, textData);
            }
          }
          
          return false; // 모든 기본 붙여넣기 동작 차단
        },
      },
    };
  }, []);

  // 위에서 설정한 모듈들 foramts을 설정한다
  const formats = [
    'header',
    'bold',
    'italic',
    'underline',
    'strike',
    'blockquote',
    'image',
  ];

  if (!mounted) {
    return <div>에디터 로딩 중...</div>;
  }

  return (
    <div>
      <ReactQuill
        ref={quillRef}
        style={containerStyle}
        theme="snow"
        placeholder="내용을 입력해주세요!"
        value={text}
        onChange={handleChange}
        modules={modules}
        formats={formats}
      />
    </div>
  );
});

BasicEditor.displayName = 'BasicEditor';

export default BasicEditor;
