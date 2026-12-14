/**
 * 여러 재질이 같이 쓰는 셰이더 값과 "눈 덮임 / 바람 흔들림" 재질
 *
 * sharedUniforms 의 값을 바꾸면 이 값을 쓰는 모든 재질에 한 번에 반영된다.
 *  - uSnow : 눈이 쌓인 정도 (0 = 없음, 1 = 하얗게 덮임)
 *  - uTime : 흐른 시간(초). 나무 흔들림에 쓴다
 *  - uWind : 바람 세기 (0 ~ 1)
 */
import * as THREE from 'three';

export const sharedUniforms = {
  uSnow: { value: 0 },
  uTime: { value: 0 },
  uWind: { value: 0.3 },
};

const SNOW_COLOR = 'vec3(0.965, 0.978, 0.995)';

// ── 눈: 위를 보는 면(지붕, 땅, 나무 윗부분)만 하얗게 덮는다 ──
const SNOW_VERTEX_HEAD = `
varying float vSnowUp;`;

const SNOW_VERTEX_BODY = `
  // 면이 하늘을 얼마나 보고 있는지 (1 = 똑바로 위)
  vec3 snowNormal = objectNormal;
  #ifdef USE_INSTANCING
    snowNormal = mat3( instanceMatrix ) * snowNormal;
  #endif
  vSnowUp = normalize( mat3( modelMatrix ) * snowNormal ).y;`;

const SNOW_FRAGMENT_HEAD = `
uniform float uSnow;
uniform float uSnowAmount;
varying float vSnowUp;`;

const SNOW_FRAGMENT_BODY = `
  float snowCover = clamp( uSnow * uSnowAmount, 0.0, 1.0 ) * smoothstep( 0.3, 0.75, vSnowUp );
  diffuseColor.rgb = mix( diffuseColor.rgb, ${SNOW_COLOR}, snowCover );`;

// ── 바람: 높은 곳일수록 살랑살랑 (나무마다 박자가 다르게) ──
const SWAY_VERTEX_HEAD = `
uniform float uTime;
uniform float uWind;`;

const SWAY_VERTEX_BODY = `
  #ifdef USE_INSTANCING
    float swayPhase = instanceMatrix[3].x * 0.21 + instanceMatrix[3].z * 0.17;
  #else
    float swayPhase = 0.0;
  #endif
  float swayAmount = max( 0.0, position.y - 3.5 ) * 0.03 * ( 0.25 + uWind );
  transformed.x += sin( uTime * 1.7 + swayPhase ) * swayAmount;
  transformed.z += cos( uTime * 1.3 + swayPhase ) * swayAmount * 0.6;`;

/**
 * 디오라마용 MeshStandardMaterial
 * @param {object} parameters MeshStandardMaterial 옵션 (color, roughness …)
 * @param {object} options
 * @param {number} options.snow 눈이 얼마나 하얗게 덮을지 (0 = 안 덮임, 지붕·땅 1, 도로 0.4)
 * @param {boolean} options.sway 바람에 흔들릴지 (나무 잎)
 */
export function createTownMaterial(parameters, { snow = 0, sway = false } = {}) {
  const material = new THREE.MeshStandardMaterial(parameters);
  if (snow <= 0 && !sway) return material;

  const snowAmountUniform = { value: snow };

  material.onBeforeCompile = shader => {
    if (snow > 0) {
      shader.uniforms.uSnow = sharedUniforms.uSnow;
      shader.uniforms.uSnowAmount = snowAmountUniform;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>${SNOW_VERTEX_HEAD}`)
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>${SNOW_VERTEX_BODY}`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>${SNOW_FRAGMENT_HEAD}`)
        .replace('#include <color_fragment>', `#include <color_fragment>${SNOW_FRAGMENT_BODY}`);
    }
    if (sway) {
      shader.uniforms.uTime = sharedUniforms.uTime;
      shader.uniforms.uWind = sharedUniforms.uWind;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>${SWAY_VERTEX_HEAD}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>${SWAY_VERTEX_BODY}`);
    }
  };

  // 셰이더 코드가 같은 재질끼리는 프로그램을 같이 쓴다 (눈 정도 값은 재질마다 따로)
  material.customProgramCacheKey = () => `town-${snow > 0 ? 'snow' : 'dry'}-${sway ? 'sway' : 'still'}`;
  return material;
}

// 자주 쓰는 모양을 이름으로 (읽기 쉽게)
export const createSnowyMaterial = (parameters, snowAmount = 1) =>
  createTownMaterial(parameters, { snow: snowAmount });
