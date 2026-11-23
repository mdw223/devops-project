module.exports = {
	root: true,
	env: {
		node: true,
		es2021: true,
	},
	extends: [
		'eslint:recommended',
		'plugin:security/recommended',
		'plugin:sonarjs/recommended',
	],
	plugins: ['security', 'sonarjs', 'no-unsanitized', 'xss'],
	parserOptions: {
		ecmaVersion: 2021,
	},
	ignorePatterns: ['coverage/', 'node_modules/', 'pipeline-diagram.svg', 'playwright-report/', 'test-results/'],
	rules: {
		'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
		'security/detect-object-injection': 'off',
		'xss/no-mixed-html': 'error',
		'xss/no-location-href-assign': 'error',
	},
	overrides: [
		{
			files: ['public/**/*.js'],
			env: {
				browser: true,
				node: false,
			},
			globals: {
				axios: 'readonly',
			},
			extends: ['plugin:no-unsanitized/recommended-legacy'],
		},
		{
			files: ['test/**/*.js', '**/*.test.js'],
			env: {
				jest: true,
				mocha: true,
			},
		},
		{
			files: ['e2e/**/*.js', 'playwright.config.js'],
			env: {
				node: true,
			},
		},
	],
};
