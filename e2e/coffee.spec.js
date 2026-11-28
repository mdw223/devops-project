const { test, expect } = require('@playwright/test');

test('home page shows the coffee order title', async ({ page }) => {
	await page.goto('/');
	await expect(page).toHaveTitle('Coffee Order');
	await expect(page.getByRole('heading', { name: 'Available Coffees' })).toBeVisible();
});

test('lists at least one coffee with an Order button', async ({ page }) => {
	await page.goto('/');
	await expect(page.getByRole('listitem').first()).toBeVisible();
	await expect(page.getByRole('button', { name: 'Order' }).first()).toBeVisible();
});

test('ordering a coffee shows the total alert', async ({ page }) => {
	await page.goto('/');
	const orderButton = page.getByRole('button', { name: 'Order' }).first();
	await expect(orderButton).toBeVisible();

	const dialogPromise = page.waitForEvent('dialog');
	await orderButton.click();
	const dialog = await dialogPromise;
	expect(dialog.message()).toMatch(/Ordered .+! Total: \$/);
	await dialog.accept();
});
