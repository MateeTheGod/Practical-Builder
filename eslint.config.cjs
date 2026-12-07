// ESLint: correctness rules only, no style rules (the page's compact one-line style is deliberate).
// Run with `npm run lint`: npx fetches the pinned ESLint version; nothing is installed in the repo.
// The page is checked as one script (.lint/page.js, extracted from the built index.html), so src/*.js
// are covered there rather than one by one: alone, each would show the other's names as undefined.
const readonly = names => Object.fromEntries(names.split(' ').map(n => [n, 'readonly']));

const correctness = {
  'for-direction': 'error', 'getter-return': 'error', 'no-async-promise-executor': 'error', 'no-compare-neg-zero': 'error',
  'no-cond-assign': 'error', 'no-const-assign': 'error', 'no-constant-condition': 'error', 'no-control-regex': 'error',
  'no-debugger': 'error', 'no-dupe-args': 'error', 'no-dupe-else-if': 'error', 'no-dupe-keys': 'error',
  'no-duplicate-case': 'error', 'no-empty-character-class': 'error', 'no-empty-pattern': 'error', 'no-ex-assign': 'error',
  'no-fallthrough': 'error', 'no-func-assign': 'error', 'no-global-assign': 'error', 'no-invalid-regexp': 'error',
  'no-irregular-whitespace': 'error', 'no-loss-of-precision': 'error', 'no-misleading-character-class': 'error',
  'no-new-native-nonconstructor': 'error', 'no-obj-calls': 'error', 'no-redeclare': 'error', 'no-self-assign': 'error',
  'no-self-compare': 'error', 'no-setter-return': 'error', 'no-shadow-restricted-names': 'error', 'no-sparse-arrays': 'error',
  'no-undef': 'error', 'no-unreachable': 'error', 'no-unsafe-finally': 'error', 'no-unsafe-negation': 'error',
  'no-unsafe-optional-chaining': 'error', 'no-unused-labels': 'error', 'no-useless-backreference': 'error',
  'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }], 'use-isnan': 'error', 'valid-typeof': 'error',
};

module.exports = [
  { ignores: ['src/**', 'observations/**', 'node_modules/**'] },
  { rules: correctness },
  {
    files: ['.lint/page.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'script',
      // module: the optimizer also exports itself for Node, behind a typeof check.
      globals: readonly('window document localStorage navigator performance setTimeout clearTimeout console module location history URLSearchParams') },
  },
  {
    files: ['**/*.cjs'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'commonjs',
      globals: readonly('process __dirname console performance setTimeout clearTimeout setInterval clearInterval Buffer') },
  },
];
