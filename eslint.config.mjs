// ESLint 9+ 설정 (flat config)
// - Next.js 16 부터 `next lint` 명령이 없어져서 `npm run lint` 는 `eslint .` 을 실행한다.
// - 예전 .eslintrc.json 을 대신한다.
// - 줄바꿈/들여쓰기 같은 코드 모양은 Prettier(.prettierrc.js)가 담당하므로 여기서는 검사하지 않는다.
import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';

export default defineConfig([
  // Next.js 권장 규칙 (react, react-hooks, import, jsx-a11y, @next/next 포함)
  ...nextVitals,

  // 예전 .eslintrc.json 에서 옮겨온 규칙
  {
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'no-var': 'error',
      'no-dupe-keys': 'error',
      'react/prop-types': 'off',
      'react/react-in-jsx-scope': 'off',
      'react/jsx-no-useless-fragment': 'off',
      'react/jsx-props-no-spreading': 'off',
    },
  },

  // 검사하지 않을 폴더
  globalIgnores(['.next/**', 'out/**', 'build/**', 'node_modules/**', 'next-env.d.ts']),
]);
