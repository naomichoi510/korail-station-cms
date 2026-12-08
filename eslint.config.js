import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

export default tseslint.config(
  { ignores: ['dist', 'dist-preview', 'test-results', 'playwright-report', 'private-data', 'node_modules', 'contract', 'vendor/mobile-station/packages/station-core/contract'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { files: ['scripts/**/*.mjs'], languageOptions: { globals: { ...globals.node } } },
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.browser } },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'no-restricted-syntax': [
        'error',
        { selector: "CallExpression[callee.property.name='localeCompare']", message: '계약상 정렬은 ASCII 비교를 사용합니다. localeCompare 금지.' },
      ],
      'no-restricted-properties': [
        'error',
        { property: 'innerHTML', message: '원문 SVG/HTML DOM 주입 금지.' },
        { property: 'outerHTML', message: '원문 SVG/HTML DOM 주입 금지.' },
      ],
    },
  },
);
