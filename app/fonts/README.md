# 글꼴 파일

사이트에서 쓰는 글꼴을 모아 둔 폴더입니다. 글꼴 이름은 CSS 에 직접 적지 말고
`app/globals.css` 의 변수(`--font-sans`, `--font-display`, `--font-mono`)를 씁니다.

| 용도 | 글꼴 | 파일 | 불러오는 곳 |
| --- | --- | --- | --- |
| 본문·메뉴·버튼 (`--font-sans`) | Pretendard Variable 1.3.9 | `pretendard/` | `app/layout.tsx` 에서 CSS import |
| 큰 제목·로고·큰 숫자 (`--font-display`) | G마켓 산스 Bold | `gmarket/GmarketSansBold.woff2` | `app/layout.tsx` 의 `localFont` |
| 코드·터미널 (`--font-mono`) | 컴퓨터에 설치된 D2Coding / Consolas 등 | 없음 | - |

## Pretendard (`pretendard/`)

- 출처: npm `pretendard@1.3.9` 의 `dist/web/variable/` (https://github.com/orioncactus/pretendard)
- 라이선스: SIL Open Font License 1.1 (`pretendard/LICENSE.txt`)
- 한글은 글자 수가 많아 파일이 크기 때문에 92개로 쪼갠 파일(`woff2-dynamic-subset/`)을 쓴다.
  브라우저는 화면에 나온 글자가 들어 있는 조각만 내려받는다.
- `pretendardvariable-dynamic-subset.css` 는 받은 그대로 두었다. 버전을 올릴 때는 폴더째 바꾸면 된다.

## G마켓 산스 (`gmarket/`)

- 예전 `public/fonts/GmarketSansTTF*.ttf` (3개, 7.3MB) 중 Bold 만 woff2 형식으로 바꿔 넣었다. (2.5MB → 0.6MB, 글자는 그대로)
- 본문에 쓰던 Light(얇은 글씨)는 화면에서 흐리게 보여서 더 이상 쓰지 않는다.
- `next/font/local` 이 파일 이름에 해시를 붙여 오래 캐시하고, 글꼴을 받는 동안에는 본문 글꼴로 먼저 보여 준다(`display: 'swap'`).
