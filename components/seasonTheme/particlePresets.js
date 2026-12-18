/**
 * 화면에 흩날리는 장식(눈, 꽃잎, 비 ...) 종류
 *
 * 테마는 themeList.js 에서 particle: 'snow' 처럼 이름만 고른다.
 * 장식을 새로 만들려면 PARTICLE_PRESETS 에 한 개 더 적으면 된다.
 *
 * 장식 하나가 가진 값
 *  - shape   : 무엇을 그릴지
 *                'text'   글자·이모지 (chars 중에서 고른다)
 *                'drop'   빗줄기
 *                'glow'   빛나는 점 (반딧불이)
 *                'bubble' 동그란 물방울
 *  - chars   : shape 가 'text' 일 때 쓸 글자 목록
 *  - motion  : 어떻게 움직일지
 *                'fall'    위에서 아래로 살랑살랑 떨어진다
 *                'rise'    아래에서 위로 떠오른다
 *                'rain'    빠르게 비스듬히 내린다
 *                'twinkle' 제자리에서 반짝인다
 *                'float'   제자리 근처를 떠다닌다
 *  - count   : 화면에 띄울 개수 (휴대폰에서는 절반만 보인다)
 *  - size    : 크기 범위 [가장 작게, 가장 크게] (px)
 *  - seconds : 한 번 움직이는 데 걸리는 시간 범위 [가장 빠르게, 가장 느리게] (초)
 *  - tint    : 이모지가 아닌 글자에 입힐 색 (생략하면 글자 원래 색)
 *                'snow'  눈 색 (밝은 화면에서는 옅은 하늘색, 어두운 화면에서는 흰색)
 *                'brand' 지금 테마의 강조색
 */
export const PARTICLE_PRESETS = {
  // 장식 없음
  none: null,

  // ── 겨울 ──
  snow: { shape: 'text', chars: ['❄', '❅', '❆'], motion: 'fall', count: 26, size: [10, 22], seconds: [10, 20], tint: 'snow' },

  // ── 봄 ──
  petal: { shape: 'text', chars: ['🌸'], motion: 'fall', count: 20, size: [11, 20], seconds: [9, 17] },
  flower: { shape: 'text', chars: ['🌼', '🌷', '🌸'], motion: 'fall', count: 16, size: [12, 20], seconds: [11, 19] },
  sprout: { shape: 'text', chars: ['🌱', '🍀', '🌿'], motion: 'fall', count: 14, size: [12, 19], seconds: [12, 20] },

  // ── 여름 ──
  rain: { shape: 'drop', motion: 'rain', count: 56, size: [14, 26], seconds: [0.7, 1.3] },
  dew: { shape: 'text', chars: ['💧'], motion: 'fall', count: 12, size: [9, 14], seconds: [7, 12] },
  firefly: { shape: 'glow', motion: 'float', count: 18, size: [4, 7], seconds: [5, 10] },
  bubble: { shape: 'bubble', motion: 'rise', count: 16, size: [8, 22], seconds: [9, 17] },
  wind: { shape: 'text', chars: ['🍃'], motion: 'fall', count: 12, size: [12, 18], seconds: [8, 14] },

  // ── 가을 ──
  leaf: { shape: 'text', chars: ['🍁', '🍂'], motion: 'fall', count: 18, size: [12, 21], seconds: [9, 17] },
  harvest: { shape: 'text', chars: ['🌾', '🍂', '🌰'], motion: 'fall', count: 14, size: [12, 20], seconds: [11, 19] },

  // ── 기념일 ──
  heart: { shape: 'text', chars: ['💗', '💕', '💖'], motion: 'rise', count: 16, size: [11, 20], seconds: [9, 16] },
  confetti: { shape: 'text', chars: ['🎉', '🎊', '✨'], motion: 'fall', count: 18, size: [12, 20], seconds: [8, 15] },
  firework: { shape: 'text', chars: ['🎆', '🎇', '✨'], motion: 'twinkle', count: 14, size: [14, 26], seconds: [3, 6] },
  star: { shape: 'text', chars: ['✨', '⭐', '🌟'], motion: 'twinkle', count: 18, size: [10, 18], seconds: [3, 7] },
  balloon: { shape: 'text', chars: ['🎈'], motion: 'rise', count: 12, size: [16, 26], seconds: [10, 18] },
  candy: { shape: 'text', chars: ['🍬', '🍭'], motion: 'fall', count: 14, size: [12, 20], seconds: [10, 17] },
  lantern: { shape: 'text', chars: ['🏮'], motion: 'rise', count: 12, size: [14, 22], seconds: [14, 24] },
  halloween: { shape: 'text', chars: ['🎃', '👻', '🦇'], motion: 'fall', count: 14, size: [13, 22], seconds: [11, 19] },
  luck: { shape: 'text', chars: ['🧧', '🪁', '✨'], motion: 'fall', count: 14, size: [13, 21], seconds: [11, 19] },
  mugunghwa: { shape: 'text', chars: ['🌺'], motion: 'fall', count: 12, size: [12, 19], seconds: [13, 21] },
  paw: { shape: 'text', chars: ['🐾'], motion: 'twinkle', count: 12, size: [13, 20], seconds: [4, 8] },

  // ── 글자 장식 (지금 테마의 강조색으로 칠한다) ──
  hangul: { shape: 'text', chars: ['ㄱ', 'ㄴ', 'ㄷ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅅ', 'ㅇ', 'ㅎ', 'ㅏ', 'ㅗ'], motion: 'fall', count: 18, size: [13, 22], seconds: [10, 18], tint: 'brand' },
  code: { shape: 'text', chars: ['0', '1', '{ }', '</>', ';', '=>'], motion: 'fall', count: 18, size: [11, 17], seconds: [9, 16], tint: 'brand' },
};

/** 흩날리는 장식을 보여 주지 않을 화면 (주소가 이 글자로 시작하면 숨긴다) */
export const PARTICLE_HIDDEN_PATHS = [
  '/town', // 3D 화면이 무겁고, 자체 날씨 효과(비·눈)가 따로 있다
];

/* ─────────────────────────────────────────────
 * 장식 하나하나의 위치·크기·속도 정하기
 * ───────────────────────────────────────────── */

/**
 * 씨앗(seed)이 같으면 항상 같은 순서의 숫자(0 ~ 1)를 돌려주는 난수 생성기.
 * Math.random 대신 써서, 화면을 다시 그려도 장식 위치가 제멋대로 바뀌지 않게 한다.
 */
function createSeededRandom(seedText) {
  // 글자를 숫자 씨앗으로 바꾼다
  let seed = 0;
  for (let index = 0; index < seedText.length; index++) {
    seed = (seed * 31 + seedText.charCodeAt(index)) >>> 0;
  }

  // mulberry32 (짧고 고르게 퍼지는 난수 공식)
  return function random() {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let value = seed;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 테마 → 화면에 띄울 장식 목록
 * 테마에 particleChars 가 있으면 장식의 움직임은 그대로 두고 글자만 그것으로 바꾼다.
 */
export function createParticles(theme) {
  const preset = PARTICLE_PRESETS[theme.particle];
  if (!preset) return [];

  const random = createSeededRandom(theme.key);
  const between = ([min, max]) => min + random() * (max - min);
  const chars = theme.particleChars || preset.chars || [];

  const particles = [];
  for (let index = 0; index < preset.count; index++) {
    const seconds = between(preset.seconds);
    particles.push({
      id: index,
      char: chars.length > 0 ? chars[Math.floor(random() * chars.length)] : '',
      left: random() * 100, // 가로 위치 (%)
      top: random() * 90, // 세로 위치 (%) - 제자리에서 움직이는 장식만 쓴다
      size: between(preset.size), // 크기 (px)
      seconds, // 한 번 움직이는 시간
      delay: -random() * seconds, // 음수 = 이미 움직이던 중인 것처럼 시작 (처음부터 화면에 고루 퍼진다)
      drift: (random() - 0.5) * 24, // 움직이는 동안 옆으로 밀리는 거리 (vw)
      spin: (random() - 0.5) * 360, // 흔들리며 도는 각도 (deg)
      swaySeconds: 2.5 + random() * 3, // 좌우로 한 번 흔들리는 시간
      opacity: 0.5 + random() * 0.4,
    });
  }
  return particles;
}
