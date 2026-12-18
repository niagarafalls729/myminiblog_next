/**
 * 시즌 테마 색상표
 *
 * 테마 하나는 "주 색 + 보조 색" 두 가지 색 이름만 고르면 된다. (themeList.js 의 colors: ['red', 'green'])
 * 색 이름 하나에는 밝은 화면·어두운 화면에서 쓸 색이 미리 묶여 있어서,
 * 테마를 새로 만들 때 "글자가 잘 읽히는지"를 다시 따져 볼 필요가 없다.
 *
 * 색 하나(ramp)가 가진 값
 *  - text          : 밝은 화면의 강조 글자색 (흰 배경에서 또렷하게 읽히는 진한 색)
 *  - textHover     : 밝은 화면에서 마우스를 올렸을 때 (더 진한 색)
 *  - vivid         : 그라데이션·버튼 배경·그림자에 쓰는 선명한 색 (위에 흰 글자가 올라간다)
 *  - point         : 로고 점 같은 장식에 쓰는 밝은 포인트 색
 *  - darkText      : 어두운 화면의 강조 글자색 (어두운 배경에서 읽히는 밝은 색)
 *  - darkTextHover : 어두운 화면에서 마우스를 올렸을 때 (더 밝은 색)
 *
 * 새 색을 추가할 때 지킬 기준 (명암비)
 *  - text     ↔ 흰 배경(#ffffff)      : 4.5 이상
 *  - darkText ↔ 어두운 카드(#181b21)  : 4.5 이상
 *  - vivid    ↔ 흰 글자(#ffffff)      : 3 이상
 */
export const COLOR_RAMPS = {
  // 분홍·빨강 계열
  pink: { text: '#db2777', textHover: '#be185d', vivid: '#ec4899', point: '#ff69b4', darkText: '#f472b6', darkTextHover: '#f9a8d4' },
  rose: { text: '#be123c', textHover: '#9f1239', vivid: '#e11d48', point: '#fb7185', darkText: '#fb7185', darkTextHover: '#fda4af' },
  red: { text: '#b91c1c', textHover: '#991b1b', vivid: '#dc2626', point: '#ef4444', darkText: '#f87171', darkTextHover: '#fca5a5' },

  // 주황·노랑·갈색 계열
  orange: { text: '#c2410c', textHover: '#9a3412', vivid: '#ea580c', point: '#f97316', darkText: '#fb923c', darkTextHover: '#fdba74' },
  amber: { text: '#b45309', textHover: '#92400e', vivid: '#d97706', point: '#f59e0b', darkText: '#fbbf24', darkTextHover: '#fcd34d' },
  gold: { text: '#a16207', textHover: '#854d0e', vivid: '#b7791f', point: '#eab308', darkText: '#facc15', darkTextHover: '#fde047' },
  brown: { text: '#8a4b21', textHover: '#6f3a17', vivid: '#a45a2a', point: '#c0763f', darkText: '#dba77a', darkTextHover: '#e9c4a3' },

  // 초록 계열
  lime: { text: '#4d7c0f', textHover: '#3f6212', vivid: '#5c9210', point: '#84cc16', darkText: '#a3e635', darkTextHover: '#bef264' },
  green: { text: '#15803d', textHover: '#166534', vivid: '#16a34a', point: '#22c55e', darkText: '#4ade80', darkTextHover: '#86efac' },
  emerald: { text: '#047857', textHover: '#065f46', vivid: '#059669', point: '#10b981', darkText: '#34d399', darkTextHover: '#6ee7b7' },
  teal: { text: '#0f766e', textHover: '#115e59', vivid: '#0d9488', point: '#14b8a6', darkText: '#2dd4bf', darkTextHover: '#5eead4' },

  // 파랑 계열
  cyan: { text: '#0e7490', textHover: '#155e75', vivid: '#0891b2', point: '#06b6d4', darkText: '#22d3ee', darkTextHover: '#67e8f9' },
  sky: { text: '#0369a1', textHover: '#075985', vivid: '#0284c7', point: '#0ea5e9', darkText: '#38bdf8', darkTextHover: '#7dd3fc' },
  blue: { text: '#2563eb', textHover: '#1d4ed8', vivid: '#3b82f6', point: '#3b82f6', darkText: '#60a5fa', darkTextHover: '#93c5fd' },
  navy: { text: '#1e3a8a', textHover: '#172554', vivid: '#1e40af', point: '#3b82f6', darkText: '#93c5fd', darkTextHover: '#bfdbfe' },
  indigo: { text: '#4f46e5', textHover: '#4338ca', vivid: '#6366f1', point: '#6366f1', darkText: '#818cf8', darkTextHover: '#a5b4fc' },

  // 보라 계열
  violet: { text: '#7c3aed', textHover: '#6d28d9', vivid: '#8b5cf6', point: '#8b5cf6', darkText: '#a78bfa', darkTextHover: '#c4b5fd' },
  purple: { text: '#7e22ce', textHover: '#6b21a8', vivid: '#9333ea', point: '#a855f7', darkText: '#c084fc', darkTextHover: '#d8b4fe' },
  fuchsia: { text: '#a21caf', textHover: '#86198f', vivid: '#c026d3', point: '#d946ef', darkText: '#e879f9', darkTextHover: '#f0abfc' },

  // 무채색 계열 (차분한 날에 쓴다)
  slate: { text: '#475569', textHover: '#334155', vivid: '#64748b', point: '#94a3b8', darkText: '#94a3b8', darkTextHover: '#cbd5e1' },
  ink: { text: '#1f2937', textHover: '#111827', vivid: '#374151', point: '#6b7280', darkText: '#d1d5db', darkTextHover: '#e5e7eb' },
};

/**
 * '#ec4899' → '236, 72, 153'
 * CSS 에서 rgba(var(--brand-rgb), 0.28) 처럼 투명도만 바꿔 쓰기 위한 모양이다.
 */
export function hexToRgbText(hex) {
  const red = parseInt(hex.slice(1, 3), 16);
  const green = parseInt(hex.slice(3, 5), 16);
  const blue = parseInt(hex.slice(5, 7), 16);
  return `${red}, ${green}, ${blue}`;
}

/**
 * 테마 + 밝은/어두운 화면 → body 에 넣을 CSS 변수 목록
 *
 * 여기서 만드는 변수 이름은 app/globals.css 의 "포트폴리오 공통 디자인 토큰"과 같다.
 * (globals.css 의 값은 테마가 적용되기 전의 기본값이고, 이 함수의 결과가 그 위를 덮어쓴다)
 */
export function buildThemeCssVariables(theme, isDark) {
  const [mainName, subName] = theme.colors;
  const main = COLOR_RAMPS[mainName];
  const sub = COLOR_RAMPS[subName];

  return {
    // 강조 글자색
    '--brand': isDark ? main.darkText : main.text,
    '--brand-strong': isDark ? main.darkTextHover : main.textHover,
    '--brand-2': isDark ? sub.darkText : sub.text,
    // 강조색 옅은 배경 (hover, 배지)
    '--brand-soft': isDark ? `rgba(${hexToRgbText(main.darkText)}, 0.14)` : `rgba(${hexToRgbText(main.vivid)}, 0.1)`,
    // 버튼·밑줄에 쓰는 그라데이션 (주 색 → 보조 색)
    '--gradient-brand': `linear-gradient(135deg, ${main.vivid} 0%, ${sub.vivid} 100%)`,
    // 장식용 포인트 색 (로고 점, 타임라인 점 등)
    '--brand-point': main.point,
    '--brand-point-2': sub.vivid,
    // 투명도를 섞어 쓰는 곳(그림자, 옅은 테두리)용 숫자 값
    '--brand-rgb': hexToRgbText(main.vivid),
    '--brand-2-rgb': hexToRgbText(sub.vivid),
  };
}

/** 선택 버튼의 색 미리보기 점에 쓸 그라데이션 */
export function getThemePreviewGradient(theme) {
  const [mainName, subName] = theme.colors;
  return `linear-gradient(135deg, ${COLOR_RAMPS[mainName].vivid} 0%, ${COLOR_RAMPS[subName].vivid} 100%)`;
}
