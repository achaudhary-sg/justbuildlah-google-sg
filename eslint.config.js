import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', 'generated_media/**/*'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
