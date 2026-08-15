import importPlugin from 'eslint-plugin-import';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

function asWarnings(rules = {}) {
  return Object.fromEntries(
    Object.entries(rules).map(([name, setting]) => [
      name,
      Array.isArray(setting) ? ['warn', ...setting.slice(1)] : 'warn'
    ])
  );
}

function mergedRules(configs) {
  return Object.assign({}, ...configs.map((config) => config.rules ?? {}));
}

export default tseslint.config(
  { ignores: ['dist/**'] },
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: {
      import: importPlugin,
      'jsx-a11y': jsxA11y,
      'react-hooks': reactHooks
    },
    rules: {
      ...asWarnings(mergedRules(tseslint.configs.recommended)),
      ...asWarnings(importPlugin.flatConfigs.recommended.rules),
      ...asWarnings(jsxA11y.flatConfigs.recommended.rules),
      ...asWarnings(reactHooks.configs.flat['recommended-latest'].rules)
    }
  }
);
