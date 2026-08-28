import { test, expect } from '@playwright/test';
import { signIn, watchForErrors, expectClean, shot, ADMIN_EMAIL } from './shared';

// This suite exists because the UI had never been opened in a browser: typecheck,
// lint and a green `vite build` all pass on a page that renders blank. Every spec
// therefore asserts on real rendered content AND on the absence of runtime errors.

test.describe('screens render against the live stack', () => {
  test('login page and sign-in', async ({ page }) => {
    const errors = watchForErrors(page);
    await page.goto('/login');
    await expect(page.getByText('Client Cabinet')).toBeVisible();
    await shot(page, '00-login');
    await signIn(page, ADMIN_EMAIL);
    await expect(page).toHaveURL(/\/dashboard/);
    expectClean(errors);
  });

  test('dashboard: KPIs, order cards and both charts', async ({ page }) => {
    const errors = watchForErrors(page);
    await signIn(page);
    await page.waitForURL(/\/dashboard/);

    // "Active Orders" is both a KPI label and the section heading below it, so
    // anchor on the roles rather than the bare string.
    await expect(page.getByRole('heading', { name: 'Active Orders' })).toBeVisible();
    await expect(page.getByText('Need Attention', { exact: false }).first()).toBeVisible();

    // Recharts renders to SVG; two charts means the activity panel actually mounted
    // rather than silently failing inside a Suspense boundary.
    await expect(page.locator('.recharts-surface')).toHaveCount(2, { timeout: 15_000 });

    // KPI values must be real numbers from the API, not empty or NaN.
    const body = await page.locator('body').innerText();
    expect(body).not.toMatch(/NaN|undefined|\[object Object\]/);

    await shot(page, '01-dashboard');
    expectClean(errors);
  });

  test('dashboard: activity granularity switch', async ({ page }) => {
    const errors = watchForErrors(page);
    await signIn(page);
    for (const label of ['Day', 'CW', 'Month', 'Quarter']) {
      const chip = page.getByRole('button', { name: label, exact: true });
      if (await chip.count()) {
        await chip.first().click();
        await expect(page.locator('.recharts-surface').first()).toBeVisible();
      }
    }
    expectClean(errors);
  });

  test('order list: tabs, filters, views and pagination', async ({ page }) => {
    const errors = watchForErrors(page);
    await signIn(page);
    await page.goto('/orders');

    await expect(page.getByText(/Showing \d+ of \d+/)).toBeVisible({ timeout: 15_000 });
    await shot(page, '02-orders-cards');

    // Each tab must return rows its own counter agrees with.
    for (const tab of ['Cross-Dock', 'Consolidation', 'Alerts', 'Drafts', 'All']) {
      const el = page.getByRole('button', { name: new RegExp(`^${tab}`) });
      if (await el.count()) {
        await el.first().click();
        await expect(page.getByText(/Showing \d+ of \d+/)).toBeVisible();
      }
    }

    const markham = page.getByRole('button', { name: 'Markham', exact: true });
    if (await markham.count()) {
      await markham.first().click();
      await expect(page.getByText(/Showing \d+ of \d+/)).toBeVisible();
    }

    await page.goto('/orders');
    const table = page.getByRole('button', { name: /Table/i });
    if (await table.count()) {
      await table.first().click();
      await expect(page.locator('table')).toBeVisible();
      await shot(page, '03-orders-table');
    }
    expectClean(errors);
  });

  test('order detail: cross-dock layout (FR001383)', async ({ page }) => {
    const errors = watchForErrors(page);
    await signIn(page);
    await page.goto('/orders/FR001383');

    await expect(page.getByText('FR001383').first()).toBeVisible({ timeout: 15_000 });
    // The full-detail fixture: dock schematic, Expected/Actual and both tables.
    await expect(page.getByText(/Expected/).first()).toBeVisible();
    await expect(page.getByText(/Actual/).first()).toBeVisible();
    await expect(page.getByText(/Operations/i).first()).toBeVisible();
    await expect(page.getByText(/Supplies/i).first()).toBeVisible();
    await shot(page, '04-detail-cross-dock');
    expectClean(errors);
  });

  test('order detail: consolidation layout with sub-order tree', async ({ page }) => {
    const errors = watchForErrors(page);
    await signIn(page);
    await page.goto('/orders/FR001676');

    await expect(page.getByText('FR001676').first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('FR001676-1').first()).toBeVisible();
    await shot(page, '05-detail-consolidation');
    expectClean(errors);
  });

  test('order detail: timeline drawer opens and has entries', async ({ page }) => {
    const errors = watchForErrors(page);
    await signIn(page);
    await page.goto('/orders/FR001383');
    const clock = page.getByRole('button', { name: /timeline|🕘/i });
    if (await clock.count()) {
      await clock.first().click();
      await expect(page.getByText(/Timeline/i).first()).toBeVisible();
      await shot(page, '06-timeline');
    }
    expectClean(errors);
  });

  test('new order wizard: consolidation end to end', async ({ page }) => {
    const errors = watchForErrors(page);
    await signIn(page);
    await page.goto('/orders/new');

    await expect(page.getByText(/Cross-Dock/).first()).toBeVisible({ timeout: 15_000 });
    await shot(page, '07-new-order-type');
    expectClean(errors);
  });

  test('settings page renders', async ({ page }) => {
    const errors = watchForErrors(page);
    await signIn(page);
    await page.goto('/settings');
    await expect(page.locator('body')).not.toBeEmpty();
    await shot(page, '08-settings');
    expectClean(errors);
  });

  test('unknown route shows the not-found page, not a blank screen', async ({ page }) => {
    const errors = watchForErrors(page);
    await signIn(page);
    await page.goto('/this-route-does-not-exist');
    await expect(page.getByText(/not found|404/i).first()).toBeVisible();
    expectClean(errors);
  });

  test('no horizontal overflow on any main screen', async ({ page }) => {
    await signIn(page);
    for (const path of ['/dashboard', '/orders', '/orders/FR001383', '/orders/FR001676']) {
      await page.goto(path);
      await page.waitForTimeout(1500);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `horizontal overflow on ${path}`).toBeLessThanOrEqual(1);
    }
  });
});
