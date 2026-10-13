import shared from '@lemons_dev/eslint-config-obsidian/prettier';
export default { ...shared, ...{ printWidth: 180, useTabs: true, semi: true, singleQuote: true, arrowParens: 'avoid' } };
