const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
	testDir: 'e2e',
	retries: process.env.CI ? 1 : 0,
	reporter: process.env.CI
		? [['list'], ['html', { open: 'never' }], ['junit', { outputFile: 'playwright-results.xml' }]]
		: 'list',
	use: {
		baseURL: process.env.BASE_URL || 'http://127.0.0.1:3000',
		browserName: 'chromium',
	},
});
