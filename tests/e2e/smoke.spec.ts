import { expect, test, type Page } from '@playwright/test';

/** Starts the app with the fake engine in a given state. */
async function open(page: Page, state: { onboarded?: boolean; hasTaste?: boolean; big?: number } = {}, route = '#/home') {
  await page.addInitScript(
    (s) => {
      (window as unknown as { __MOCK_STATE__: unknown }).__MOCK_STATE__ = s;
    },
    { onboarded: true, hasTaste: true, ...state },
  );
  await page.goto(`/${route}`);
}

test('first run: onboarding leads to a personalised home feed', async ({ page }) => {
  await open(page, { onboarded: false, hasTaste: false });
  await expect(page.getByRole('heading', { name: 'Welcome to Marquee' })).toBeVisible();
  await page.getByRole('button', { name: 'Get started' }).click();

  // Connect: Last.fm only needs a username.
  await expect(page.getByRole('heading', { name: 'Connect what you already use' })).toBeVisible();
  await page.getByRole('listitem').filter({ hasText: 'Last.fm' }).getByRole('button', { name: 'Connect' }).click();
  await page.getByLabel('Last.fm username').fill('tester');
  await page.getByRole('dialog').getByRole('button', { name: 'Connect', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Last.fm' }).getByText('Connected', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();

  // Import is skippable.
  await expect(page.getByRole('heading', { name: 'Bring in the rest' })).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();

  // Pick things you love.
  await expect(page.getByRole('heading', { name: 'Pick 10 things you love' })).toBeVisible();
  for (const title of ['Signal From Europa', 'Hollow Lanterns', 'Neon Rain']) await page.getByRole('checkbox', { name: new RegExp(title) }).click();
  await expect(page.getByText('3 picked')).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();

  // Region and services.
  await page.getByRole('checkbox', { name: 'Test+' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();

  // Theme.
  await page.getByRole('radio', { name: /Midnight/ }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'midnight');
  await page.getByRole('button', { name: 'Build my feed' }).click();

  // The sync runs for real and then hands over.
  await expect(page.getByRole('heading', { name: "You're all set" })).toBeVisible();
  await page.getByRole('button', { name: 'Open Marquee' }).click();
  await expect(page.getByRole('region', { name: 'Out This Week' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
});

test('search, open a title, add it to a list', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Search movies, shows, games and music' }).click();
  await page.getByRole('combobox').fill('lantern');
  await expect(page.getByRole('option', { name: /Hollow Lanterns/ })).toBeVisible();
  await page.keyboard.press('Enter');

  const detail = page.getByRole('dialog', { name: 'Hollow Lanterns' });
  await expect(detail.getByRole('heading', { name: 'Hollow Lanterns', level: 1 })).toBeVisible();
  await expect(detail.getByRole('region', { name: "Why you'd like it" })).toContainText('Because you');
  await detail.getByRole('button', { name: /Add to/ }).click();
  await page.getByRole('menuitem', { name: 'Play Later' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Added Hollow Lanterns to Play Later' })).toBeVisible();
  await expect(detail.getByRole('button', { name: /Saved/ })).toBeVisible();

  // It shows up in the list.
  await page.keyboard.press('Escape');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Lists', exact: true }).click();
  await page.getByRole('button', { name: /Play Later/ }).click();
  await expect(page.getByRole('button', { name: 'Open Hollow Lanterns' })).toBeVisible();
});

test('switching theme restyles the app at once', async ({ page }) => {
  await open(page, {}, '#/settings/appearance');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'marquee');
  await page.getByRole('radio', { name: /Pure Light/ }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'pure-light');
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'light');
  const background = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--bg').trim());
  expect(background.toUpperCase()).toBe('#FFFFFF');

  // Motion can be turned off from the same screen.
  await page.getByRole('radiogroup', { name: 'Motion' }).getByRole('radio', { name: 'Off' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'off');
});

test('the command palette jumps between screens', async ({ page }) => {
  await open(page);
  await page.keyboard.press('Control+K');
  const palette = page.getByRole('dialog', { name: 'Command palette' });
  await expect(palette).toBeVisible();
  await palette.getByRole('combobox').fill('calendar');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Release Calendar', level: 1 })).toBeVisible();
});

test('long pages: keyboard paging from the sidebar, back to top, and Back returns to the same place', async ({ page }) => {
  await open(page, { big: 1600 }, '#/movies');
  const main = page.locator('#main');
  const top = () => main.evaluate((el) => el.scrollTop);
  await expect(page.getByRole('heading', { name: 'Movies', level: 1 })).toBeVisible();

  // Focus sits on the sidebar after clicking it; Page Down still scrolls the page.
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Movies', exact: true }).focus();
  await page.keyboard.press('PageDown');
  await expect.poll(top).toBeGreaterThan(300);

  // More titles load on their own near the end of the grid.
  const before = await page.locator('[data-card]').count();
  await main.evaluate((el) => el.scrollTo({ top: el.scrollHeight }));
  await expect.poll(() => page.locator('[data-card]').count()).toBeGreaterThan(before);

  // Back returns to where the page was.
  await main.evaluate((el) => el.scrollTo({ top: 2400 }));
  await page.waitForTimeout(200);
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'TV', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'TV', level: 1 })).toBeVisible();
  await expect.poll(top).toBe(0);
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Movies', level: 1 })).toBeVisible();
  await expect.poll(top).toBeGreaterThan(2300);

  // And the floating button takes you back up.
  await page.getByRole('button', { name: 'Back to top' }).click();
  await expect.poll(top).toBe(0);
});

test('discover: browse a mood, then open a person from a title page', async ({ page }) => {
  await open(page, {}, '#/discover');
  await expect(page.getByRole('listbox', { name: 'Top picks' })).toBeVisible();
  await page
    .getByRole('region', { name: 'Browse by mood' })
    .getByRole('button', { name: /cozy vibes/ })
    .click();
  await expect(page.getByRole('heading', { name: 'cozy vibes', level: 1 })).toBeVisible();

  await page.locator('[data-card] button').first().click();
  const detail = page.getByRole('dialog');
  await detail.getByRole('button', { name: 'Test Director' }).click();
  await expect(page.getByRole('heading', { name: 'Test Director', level: 1 })).toBeVisible();
  await expect(page.getByText(/You rate them 4.5★ on average/)).toBeVisible();
});

test("a title's page scrolls on its own, under the title bar, without moving the page behind it", async ({ page }) => {
  await open(page, { big: 120 }, '#/movies');
  const main = page.locator('#main');
  await main.evaluate((el) => el.scrollTo({ top: 600 }));
  await page.locator('[data-card]').nth(6).locator('button').first().click();
  const detail = page.locator('[data-detail]');
  await expect(detail).toBeVisible();
  // The app's title bar (search, window buttons) stays above it.
  expect(await detail.evaluate((el) => el.getBoundingClientRect().top)).toBeGreaterThanOrEqual(52);
  const mainTop = await main.evaluate((el) => el.scrollTop);
  await page.mouse.move(700, 500);
  for (let i = 0; i < 4; i++) await page.mouse.wheel(0, 200);
  await expect.poll(() => detail.locator('.detail-scroller').evaluate((el) => el.scrollTop)).toBeGreaterThan(400);
  expect(await main.evaluate((el) => el.scrollTop)).toBe(mainTop);
  await page.keyboard.press('Escape');
  await expect(detail).toHaveCount(0);
  expect(await main.evaluate((el) => el.scrollTop)).toBe(mainTop);
});

test('pick for me: spins to a pick, narrows by length, and picks songs', async ({ page }) => {
  await open(page, {}, '#/pick/movie');
  await expect(page.getByRole('button', { name: 'Open' })).toBeVisible({ timeout: 5000 });
  await page.getByRole('button', { name: 'Under 1h40' }).click();
  await expect(page.getByRole('button', { name: 'Open' })).toBeVisible({ timeout: 5000 });
  await page.getByRole('radio', { name: 'Song' }).click();
  await expect(page.getByRole('button', { name: 'Play on Spotify' })).toBeVisible({ timeout: 5000 });
  await page.keyboard.press('r');
  await expect(page.getByRole('heading', { name: 'Earlier picks' })).toBeVisible({ timeout: 5000 });
});
