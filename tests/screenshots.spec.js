// Makes the README screenshots from the demo person. Run: npm run screenshots
const { test, expect } = require('@playwright/test');
const out = name => `docs/screenshots/${name}.png`;
async function shot(page, hash, name, query = '') {
  await page.goto(`/index.html${query}#${hash}`);
  await expect(page.locator('#view')).not.toContainText('Loading');
  await page.waitForTimeout(400);
  await page.screenshot({ path: out(name) });
}

test('desktop', async ({ page }) => {
  for (const [hash, name] of [['today', 'today'], ['week', 'week'], ['month', 'month'], ['year', 'year'], ['area-a3', 'area'], ['settings', 'settings']]) await shot(page, hash, name);
  await shot(page, 'today', 'welcome', '?new');
  await page.locator('[data-id=setup]').click();
  const replies = page.locator('.msg.claude');
  for (const [i, answer] of ['A new job and more energy', 'Career and fitness'].entries()) {
    await expect(replies).toHaveCount(i + 1); await expect(replies.nth(i)).not.toHaveText('…');
    await page.fill('#aiIn', answer); await page.locator('#aiForm button').click();
  }
  await expect(page.locator('#aiAccept')).toBeVisible();
  await page.screenshot({ path: out('setup') });
});

test.describe('dark', () => {
  test.use({ colorScheme: 'dark' });
  test('today in dark mode', async ({ page }) => { await shot(page, 'today', 'today-dark'); });
});

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  test('today on a phone', async ({ page }) => { await shot(page, 'today', 'phone'); });
});
