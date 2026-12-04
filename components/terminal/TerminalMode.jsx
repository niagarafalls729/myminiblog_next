'use client';

/**
 * 터미널 모드
 *
 *  - 어느 페이지에서든 Ctrl + K (맥은 ⌘ + K) 를 누르거나, 왼쪽 아래 ">_" 버튼을 누르면 열린다.
 *  - help, whoami, career, skills, contact, pdf, cd <페이지> 같은 명령어로 사이트를 둘러볼 수 있다.
 *  - 명령어 내용은 commands.js 에 있다.
 *
 * 키 조작
 *  - Enter : 실행
 *  - Tab   : 자동 완성
 *  - ↑ / ↓ : 이전에 입력한 명령 불러오기
 *  - Esc   : 닫기
 */
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { runCommand, autocomplete } from './commands';
import styles from './TerminalMode.module.css';

// 처음 열었을 때 보여 줄 인사말
const WELCOME_LINES = [
  { type: 'title', text: 'jisu-portfolio terminal v1.0' },
  { type: 'muted', text: "'help' 를 입력하면 쓸 수 있는 명령어가 나옵니다. (예: whoami, career, skills)" },
  { type: 'text', text: '' },
];

// 입력 프롬프트 모양
const PROMPT = 'guest@jisu:~$';

export default function TerminalMode() {
  const router = useRouter();

  const [isOpen, setIsOpen] = useState(false);
  const [lines, setLines] = useState(WELCOME_LINES); // 화면에 찍힌 줄 목록
  const [input, setInput] = useState(''); // 지금 입력 중인 글
  const [history, setHistory] = useState([]); // 이전에 실행한 명령 (최신이 뒤)
  const [historyIndex, setHistoryIndex] = useState(-1); // ↑↓ 로 보고 있는 위치 (-1 = 새로 입력 중)

  const inputRef = useRef(null);
  const bodyRef = useRef(null);

  // 어느 화면에서든 Ctrl+K / ⌘+K 로 열고 닫기, Esc 로 닫기
  useEffect(() => {
    const handleKeyDown = event => {
      const isToggleKey = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k';
      // 글쓰기 에디터 안에서는 Ctrl+K 가 "링크 넣기" 이므로 가로채지 않는다
      const isInEditor =
        event.target instanceof HTMLElement &&
        (event.target.isContentEditable || event.target.closest('.monaco-editor'));
      if (isToggleKey && !isInEditor) {
        event.preventDefault();
        setIsOpen(open => !open);
      } else if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // 열리면 입력칸에 커서를 두고, 새 줄이 생기면 맨 아래로 스크롤
  useEffect(() => {
    if (!isOpen) return;
    inputRef.current?.focus();
    if (bodyRef.current) {
      bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
    }
  }, [isOpen, lines]);

  const closeTerminal = () => setIsOpen(false);

  // 명령어 실행
  const execute = () => {
    const command = input.trim();
    const inputLine = { type: 'input', text: command };

    let cleared = false;
    const ctx = {
      // 다른 페이지로 이동하면 터미널은 닫는다
      goTo: path => {
        closeTerminal();
        router.push(path);
      },
      clear: () => {
        cleared = true;
      },
      close: closeTerminal,
    };

    const output = runCommand(command, ctx);

    if (cleared) {
      setLines([]);
    } else {
      setLines(previous => [...previous, inputLine, ...output]);
    }
    if (command) {
      setHistory(previous => [...previous, command]);
    }
    setHistoryIndex(-1);
    setInput('');
  };

  // 입력칸 키 처리 (Enter / Tab / ↑ / ↓)
  const handleInputKeyDown = event => {
    if (event.key === 'Enter') {
      event.preventDefault();
      execute();
      return;
    }

    if (event.key === 'Tab') {
      event.preventDefault();
      const completed = autocomplete(input);
      if (completed) setInput(completed + ' ');
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (history.length === 0) return;
      // 새로 입력 중이었으면 가장 최근 명령부터
      const nextIndex = historyIndex === -1 ? history.length - 1 : Math.max(0, historyIndex - 1);
      setHistoryIndex(nextIndex);
      setInput(history[nextIndex]);
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (historyIndex === -1) return;
      const nextIndex = historyIndex + 1;
      if (nextIndex >= history.length) {
        // 마지막을 넘어가면 다시 빈 입력칸
        setHistoryIndex(-1);
        setInput('');
      } else {
        setHistoryIndex(nextIndex);
        setInput(history[nextIndex]);
      }
    }
  };

  // 링크 줄 클릭: 사이트 안 주소면 페이지 이동, 바깥 주소면 새 창
  const handleLinkClick = (event, href) => {
    const isInternal = href.startsWith('/') && !href.endsWith('.pdf');
    if (isInternal) {
      event.preventDefault();
      closeTerminal();
      router.push(href);
    }
  };

  // 줄 하나 그리기
  const renderLine = (line, index) => {
    if (line.type === 'input') {
      return (
        <div key={index} className={styles.line}>
          <span className={styles.prompt}>{PROMPT}</span> {line.text}
        </div>
      );
    }
    if (line.type === 'link') {
      const isExternal = line.href.startsWith('http');
      return (
        <div key={index} className={styles.line}>
          <a
            href={line.href}
            className={styles.link}
            onClick={event => handleLinkClick(event, line.href)}
            target={isExternal ? '_blank' : undefined}
            rel={isExternal ? 'noopener noreferrer' : undefined}
          >
            {line.text}
          </a>
        </div>
      );
    }
    // text / title / muted / error 는 글자 색만 다르다
    return (
      <div key={index} className={`${styles.line} ${styles[line.type] || ''}`}>
        {line.text || ' '}
      </div>
    );
  };

  return (
    <>
      {/* 왼쪽 아래 여는 버튼 (휴대폰처럼 키보드가 없을 때도 열 수 있게) */}
      <button
        type="button"
        className={styles.openButton}
        onClick={() => setIsOpen(true)}
        title="터미널 모드 (Ctrl + K)"
        aria-label="터미널 모드 열기"
      >
        &gt;_
      </button>

      {isOpen && (
        // 바깥(어두운 배경)을 누르면 닫힌다
        <div className={styles.backdrop} onClick={closeTerminal}>
          <div
            className={styles.window}
            role="dialog"
            aria-modal="true"
            aria-label="터미널 모드"
            onClick={event => {
              // 창 안쪽 클릭은 닫히지 않게 하고, 입력칸에 커서를 둔다
              event.stopPropagation();
              if (!window.getSelection()?.toString()) inputRef.current?.focus();
            }}
          >
            {/* 창 윗부분 (맥 창 버튼 모양) */}
            <div className={styles.titleBar}>
              <button type="button" className={`${styles.dot} ${styles.dotRed}`} onClick={closeTerminal} aria-label="닫기" />
              <span className={`${styles.dot} ${styles.dotYellow}`} />
              <span className={`${styles.dot} ${styles.dotGreen}`} />
              <span className={styles.titleText}>guest@jisu: ~</span>
              <span className={styles.shortcut}>Esc 닫기</span>
            </div>

            {/* 출력 + 입력 */}
            <div className={styles.body} ref={bodyRef}>
              {lines.map(renderLine)}
              <div className={styles.inputRow}>
                <span className={styles.prompt}>{PROMPT}</span>
                <input
                  ref={inputRef}
                  className={styles.input}
                  value={input}
                  onChange={event => setInput(event.target.value)}
                  onKeyDown={handleInputKeyDown}
                  spellCheck={false}
                  autoComplete="off"
                  autoCapitalize="off"
                  aria-label="명령어 입력"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
