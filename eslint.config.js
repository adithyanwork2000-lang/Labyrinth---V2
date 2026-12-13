import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'src/**/*', 'server.ts', '*.ts', '*.js'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
