// End-to-end tests on the demo person "Alex". Run: npm test
const { test, expect } = require('@playwright/test');

async function open(page, hash = 'today', query = '') {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(`/index.html${query}#${hash}`);
  await expect(page.locator('#view')).not.toContainText('Loading');
  return errors;
}
// Drag with the mouse: press, move a little to start the drag, then move to the target and release.
async function drag(page, from, to) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 10, from.y + 20, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 10 });
  await page.mouse.up();
}
const center = b => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
const timeOf = async (page, title) => (await page.locator('#tl .t', { hasText: title }).locator('small').first().innerText()).match(/\d{1,2}:\d{2}/)[0];

test('the app loads without errors', async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator('#tabs button')).toContainText(['Today', 'Week', 'Month', 'Year']);
  await expect(page.locator('#tl .t').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('drag a task from a list onto the timeline', async ({ page }) => {
  await open(page);
  const item = page.locator('.pool [data-drag]').first();
  const title = (await item.locator('.tx').innerText()).split('\n')[0].trim();
  const box = await item.locator('.tx').boundingBox();
  const tl = await page.locator('#tl').boundingBox();
  const h0 = Number(await page.locator('#tl').getAttribute('data-h0'));
  await drag(page, { x: box.x + 20, y: box.y + 10 }, { x: tl.x + 200, y: tl.y + (16 - h0) * 58 + 5 });
  await expect(page.locator('#tl .t', { hasText: title })).toBeVisible();
});

test('drop one task on another to swap them, then undo', async ({ page }) => {
  await open(page);
  const a = page.locator('#tl .t', { hasText: 'Lunch' }), b = page.locator('#tl .t', { hasText: 'Online course' });
  const [ta, tb] = [await timeOf(page, 'Lunch'), await timeOf(page, 'Online course')];
  await drag(page, center(await a.boundingBox()), center(await b.boundingBox()));
  await expect.poll(() => timeOf(page, 'Lunch')).toBe(tb);
  expect(await timeOf(page, 'Online course')).toBe(ta);
  await page.locator('#undoBtn').click();
  await expect.poll(() => timeOf(page, 'Lunch')).toBe(ta);
});

test('move a task to tomorrow from its menu', async ({ page }) => {
  await open(page);
  const t = page.locator('#tl .t', { hasText: 'Lunch' });
  await t.locator('[data-act=menu]').click();
  await expect(page.locator('.sheet .chips.days button')).toHaveCount(7);
  await expect(page.locator('.sheet .chips.days button').first()).toHaveText('Today');
  await page.locator('.sheet .chips.days button').nth(1).click();
  await expect(page.locator('#tl .t', { hasText: 'Lunch' })).toHaveCount(0);
});

test('move a task to a list from its menu', async ({ page }) => {
  await open(page);
  await page.locator('#tl .t', { hasText: 'Lunch' }).locator('[data-act=menu]').click();
  await page.locator('.sheet [data-m=nextweek]').click();
  await expect(page.locator('#toast')).toContainText('Moved');
  await expect(page.locator('#tl .t', { hasText: 'Lunch' })).toHaveCount(0);
});

test('adding a task asks for a title, then adds it', async ({ page }) => {
  await open(page);
  await page.locator('.card [data-act=add][data-date]').click();
  await page.locator('#tf button[type=submit]').click();
  await expect(page.locator('#f-err')).toBeVisible();
  await page.fill('#f-title', 'Test task');
  await page.fill('#f-start', '17:00');
  await page.locator('#tf button[type=submit]').click();
  await expect(page.locator('#tl .t', { hasText: 'Test task' })).toBeVisible();
});

test('end time and length stay in step when adding a task', async ({ page }) => {
  await open(page);
  await page.locator('.card [data-act=add][data-date]').click();
  await page.fill('#f-title', 'End time test');
  await page.fill('#f-start', '10:00');
  await expect(page.locator('#f-end')).toHaveValue('11:00');
  await page.fill('#f-min', '90');
  await expect(page.locator('#f-end')).toHaveValue('11:30');
  await page.fill('#f-end', '13:00');
  await expect(page.locator('#f-min')).toHaveValue('180');
  await page.locator('#tf button[type=submit]').click();
  await expect(page.locator('#tl .t', { hasText: 'End time test' }).locator('small').first()).toContainText('10:00–13:00');
});

test('an end time before the start is refused', async ({ page }) => {
  await open(page);
  await page.locator('.card [data-act=add][data-date]').click();
  await page.fill('#f-title', 'Bad end');
  await page.fill('#f-start', '14:00');
  await page.fill('#f-end', '13:00');
  await page.locator('#tf button[type=submit]').click();
  await expect(page.locator('#f-err')).toContainText('End');
});

test('the goal list shows priorities and only milestones due soon', async ({ page }) => {
  await open(page);
  await page.locator('.card [data-act=add][data-date]').click();
  const goal = page.locator('#f-goal');
  await expect(goal.locator('optgroup')).toHaveCount(3);
  await expect(goal.locator('option', { hasText: 'Thesis topic agreed' })).toHaveCount(1);
  await expect(goal.locator('option', { hasText: 'Full thesis draft' })).toHaveCount(0);
  await expect(goal.locator('option', { hasText: 'Portfolio site live' })).toHaveCount(0);
});

test('drag the bottom edge to make a task longer', async ({ page }) => {
  await open(page);
  const t = page.locator('#tl .t', { hasText: 'Online course' });
  const before = await t.locator('small').first().innerText();
  const h = await t.locator('.rs').boundingBox();
  await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
  await page.mouse.down();
  await page.mouse.move(h.x + h.width / 2, h.y + 60, { steps: 6 });
  await page.mouse.up();
  await expect(page.locator('#toast')).toContainText('Length: 120 min');
  await expect(t.locator('small').first()).not.toHaveText(before);
});

test('overlapping tasks sit side by side, none hidden', async ({ page }) => {
  await open(page);
  await page.locator('.card [data-act=add][data-date]').click();
  await page.fill('#f-title', 'Overlap test');
  await page.fill('#f-start', '12:00');
  await page.locator('#tf button[type=submit]').click();
  const a = page.locator('#tl .t', { hasText: 'Overlap test' }), b = page.locator('#tl .t', { hasText: 'Lunch' });
  await expect(a).toHaveClass(/ov/);
  await expect(b).toHaveClass(/ov/);
  const [ba, bb] = [await a.boundingBox(), await b.boundingBox()];
  expect(ba.x + ba.width <= bb.x + 1 || bb.x + bb.width <= ba.x + 1).toBe(true);
  await b.locator('[data-act=toggle]').click();
  await expect(b).toHaveClass(/done/);
});

test('the journal tab saves today and stays after leaving it', async ({ page }) => {
  await open(page, 'journal');
  await expect(page.locator('nav.tabs button', { hasText: 'Journal' })).toHaveAttribute('aria-current', 'page');
  await page.fill('#journal', 'Good focus in the morning.');
  await page.locator('#journal').blur();
  await page.locator('nav.tabs button', { hasText: 'Week' }).click();
  await page.locator('nav.tabs button', { hasText: 'Journal' }).click();
  await expect(page.locator('#journal')).toHaveValue('Good focus in the morning.');
});

test('the journal tab lists earlier days, and a tap opens one to edit', async ({ page }) => {
  await open(page, 'journal');
  const entries = page.locator('.jentry');
  await expect(entries).toHaveCount(3);
  const first = entries.first(), text = await first.locator('p').innerText();
  await first.locator('[data-act=jday]').click();
  await expect(page.locator('#journal')).toHaveValue(text);
  await page.fill('#journal', text + ' Edited.');
  await page.locator('#journal').blur();
  await page.locator('[data-act=jday][data-day=""]').click();
  await expect(page.locator('.jentry').first().locator('p')).toContainText('Edited.');
});

test('today has no journal card now', async ({ page }) => {
  await open(page);
  await expect(page.locator('#journal')).toHaveCount(0);
});

test('month shows open milestones before done ones', async ({ page }) => {
  await open(page, 'month');
  const done = await page.locator('.goal').evaluateAll(els => els.map(e => e.classList.contains('done')));
  expect(done.indexOf(true) === -1 || done.slice(done.indexOf(true)).every(Boolean)).toBe(true);
});

test('a new user can set up the planner with Claude', async ({ page }) => {
  await open(page, 'today', '?new');
  await expect(page.locator('.welcome')).toBeVisible();
  await page.locator('[data-id=setup]').click();
  const replies = page.locator('.msg.claude');
  for (const [i, answer] of ['A new job and more energy', 'Career and fitness'].entries()) {
    await expect(replies).toHaveCount(i + 1);
    await expect(replies.nth(i)).not.toHaveText('…');
    await page.fill('#aiIn', answer);
    await page.locator('#aiForm button').click();
  }
  await page.locator('#aiAccept').click();
  await expect(page.locator('#tabs button', { hasText: 'Career' })).toBeVisible();
  await page.locator('#tabs button', { hasText: 'Year' }).click();
  await expect(page.locator('#view')).toContainText('Get a new job I like');
});

test('settings stay simple, with everything under Advanced', async ({ page }) => {
  await open(page, 'settings');
  await expect(page.locator('h2', { hasText: 'Warnings' })).toHaveCount(0);
  await page.locator('[data-act=advanced]').first().click();
  await expect(page.locator('h2', { hasText: 'Warnings' })).toBeVisible();
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test('tabs sit in one row without overlapping', async ({ page }) => {
    await open(page);
    const boxes = await page.locator('#tabs button').evaluateAll(els => els.map(e => e.getBoundingClientRect()).map(r => [r.left, r.right, r.top]));
    for (let i = 1; i < boxes.length; i++) {
      expect(boxes[i][0]).toBeGreaterThanOrEqual(boxes[i - 1][1] - 1);
      expect(boxes[i][2]).toBe(boxes[0][2]);
    }
  });
});
