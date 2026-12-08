const pluginSecurity = require('eslint-plugin-security');

module.exports = [
  pluginSecurity.configs.recommended,
  {
    rules: {
      'security/detect-eval-with-expression': 'error',
      'security/detect-child-process': 'error',
      'security/detect-unsafe-regex': 'error',
      'security/detect-pseudoRandomBytes': 'error',
      'security/detect-bidi-characters': 'error',
        'security/detect-invisible-characters': 'error',
        'security/detect-buffer-noassert': 'error',
        'security/detect-new-buffer': 'error',
           'security/detect-disable-mustache-escape': 'error',

    },
  },
];