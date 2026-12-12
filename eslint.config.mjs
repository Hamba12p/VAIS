import parser from '@typescript-eslint/parser';
import nextPlugin from '@next/eslint-plugin-next';
export default [
  {ignores:['.next/**','node_modules/**','.tmp/**']},
  {files:['**/*.ts','**/*.tsx'],languageOptions:{parser,ecmaVersion:2022,sourceType:'module',parserOptions:{ecmaFeatures:{jsx:true}}},plugins:{'@next/next':nextPlugin},rules:{'@next/next/no-img-element':'warn'}},
];
