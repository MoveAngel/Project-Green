import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

/*
 * `unslop` hygiene (DESIGN_SYSTEM.md §3.10 constraints and §15-A).
 * Each pattern is matched against string literals, template chunks and JSX text,
 * which is where Tailwind class names and UI copy live.
 */
const FORBIDDEN_CLASS =
  String.raw`(^|[\s"'\x60:])(font-bold|font-extrabold|font-black|italic|uppercase|tracking-wide|tracking-wider|tracking-widest|transition-all|animate-pulse|animate-ping|animate-bounce|animate-spin)(?=$|[\s"'\x60])`;
const FORBIDDEN_EFFECT = String.raw`bg-gradient|backdrop-|blur|drop-shadow|hover:scale-|gradient`;
const ARBITRARY_PX = String.raw`\[-?\d+(\.\d+)?px\]`;
// Emoji ranges (pictographs, dingbats, symbols & pictographs, variation selector 16). The text-presentation
// © ® ™ used in map attribution are intentionally outside these ranges.
const EMOJI = String.raw`[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}]`;

const restricted = (source, flags, message) => [
  { selector: `Literal[value=/${source}/${flags}]`, message },
  { selector: `TemplateElement[value.raw=/${source}/${flags}]`, message },
  { selector: `JSXText[value=/${source}/${flags}]`, message },
];

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'public', 'scripts/*.mjs'] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.browser,
    },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', ignoreRestSiblings: true }],
      'no-restricted-syntax': [
        'error',
        ...restricted(FORBIDDEN_CLASS, '', 'unslop: forbidden utility (bold/italic/uppercase/tracking/transition-all/looping animation).'),
        ...restricted(FORBIDDEN_EFFECT, 'i', 'unslop: no gradients, blur, backdrop filters, drop shadows or hover scaling.'),
        ...restricted(ARBITRARY_PX, '', 'unslop: no arbitrary [..px] Tailwind values; use the 4px spacing scale.'),
        ...restricted(EMOJI, 'u', 'unslop: no emoji in UI strings.'),
      ],
    },
  },
);
