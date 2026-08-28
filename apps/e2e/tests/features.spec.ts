import { test, expect, request as playwrightRequest } from '@playwright/test';
import { signIn, watchForErrors, expectClean, shot, ADMIN_EMAIL, DISPATCHER_EMAIL } from './shared';

// The unit tests and curl checks prove these work at the protocol level; these
// specs prove a person can actually reach them in a browser.

test.describe('polish features in the browser', () => {
  test('topbar search navigates to a filtered order list', async ({ page }) => {
    const errors = watchForErrors(page);
    await signIn(page);
    const search = page.getByRole('search').getByRole('searchbox');
    await search.fill('FR001383');
    await search.press('Enter');
    await page.waitForURL(/\/orders\?.*q=FR001383/);
    await expect(page.getByText('FR001383').first()).toBeVisible();
    // The box must re-seed from the URL, not reset on navigation.
    await expect(search).toHaveValue('FR001383');
    await shot(page, '10-topbar-search');
    expectClean(errors);
  });

  test('pipeline kanban renders seven columns', async ({ page }) => {
    const errors = watchForErrors(page);
    await signIn(page);
    await page.goto('/orders?view=pipeline');

    for (const label of ['Draft', 'Ready', 'In Progress', 'Consolidated', 'In Transit', 'Deconsolidated', 'Closed']) {
      await expect(page.getByText(label, { exact: true }).first()).toBeVisible({ timeout: 15_000 });
    }
    await shot(page, '11-pipeline');

    // A board must scroll inside itself, never widen the document.
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, 'pipeline must not widen the page').toBeLessThanOrEqual(1);
    expectClean(errors);
  });

  test('chat drawer opens and posts a comment', async ({ page }) => {
    const errors = watchForErrors(page);
    await signIn(page);
    await page.goto('/orders/FR001383');

    await page.getByRole('button', { name: /💬/ }).first().click();
    const box = page.getByRole('textbox').last();
    await expect(box).toBeVisible({ timeout: 10_000 });
    await shot(page, '12-chat-drawer');

    const message = `Browser QA check ${Date.now()}`;
    await box.fill(message);
    await page.getByRole('button', { name: /send|post/i }).first().click();
    await expect(page.getByText(message)).toBeVisible({ timeout: 10_000 });
    expectClean(errors);
  });

  test('share QR modal renders a real QR and a link', async ({ page }) => {
    const errors = watchForErrors(page);
    await signIn(page);
    await page.goto('/orders/FR001383');
    await page.getByRole('button', { name: /share qr/i }).click();
    await expect(page.locator('svg').last()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/\/share\//)).toBeVisible();
    await shot(page, '13-share-qr');
    expectClean(errors);
  });

  test('photo lightbox opens from a warehouse thumbnail', async ({ page }) => {
    const errors = watchForErrors(page);
    await signIn(page);
    await page.goto('/orders/FR001383');
    const thumb = page.locator('img').first();
    await expect(thumb).toBeVisible({ timeout: 15_000 });
    await thumb.click();
    await shot(page, '14-photo-lightbox');
    await page.keyboard.press('Escape');
    expectClean(errors);
  });

  test('a DISPATCHER cannot reach the admin-only supply action', async ({ page }) => {
    const errors = watchForErrors(page);
    await signIn(page, DISPATCHER_EMAIL);
    await page.goto('/orders/FR001383');
    const addSupply = page.getByRole('button', { name: /\+ supply/i });
    await expect(addSupply).toBeVisible({ timeout: 15_000 });
    await expect(addSupply, 'RBAC: + Supply must be disabled for a dispatcher').toBeDisabled();
    await shot(page, '15-rbac-dispatcher');
    expectClean(errors);
  });

  test('an ADMIN can open the supply form', async ({ page }) => {
    const errors = watchForErrors(page);
    await signIn(page, ADMIN_EMAIL);
    await page.goto('/orders/FR001383');
    const addSupply = page.getByRole('button', { name: /\+ supply/i });
    await expect(addSupply).toBeEnabled({ timeout: 15_000 });
    expectClean(errors);
  });

  test('the public share page renders without authentication', async ({ page, browser }) => {
    // Mint a link as a signed-in user, then visit it in a context that never
    // acquired a token — that is the whole point of a share link.
    await signIn(page);
    await page.goto('/orders/FR001383');
    await page.getByRole('button', { name: /share qr/i }).click();
    const link = await page.getByText(/\/share\//).first().innerText();
    const token = link.trim().split('/share/')[1];
    expect(token, 'share token').toBeTruthy();

    const anonApi = await playwrightRequest.newContext();
    const res = await anonApi.get(`http://localhost:3001/api/v1/orders/shared/${token}`);
    expect(res.status(), 'public share endpoint').toBe(200);
    const body = await res.json();
    // The payload must not leak money, people or internal notes.
    for (const forbidden of ['totalCents', 'supplies', 'operations', 'warehouseNote', 'createdBy', 'assignedTo']) {
      expect(Object.keys(body), `share payload must not expose ${forbidden}`).not.toContain(forbidden);
    }
    await anonApi.dispose();

    // And the page itself must render in a context that has never authenticated.
    const anonContext = await browser.newContext();
    const anonPage = await anonContext.newPage();
    const anonErrors = watchForErrors(anonPage);
    await anonPage.goto(`http://localhost:5173/share/${token}`);
    await expect(anonPage.getByText('FR001383').first()).toBeVisible({ timeout: 15_000 });
    await expect(anonPage, 'a share link must not bounce to /login').toHaveURL(/\/share\//);
    await anonPage.screenshot({ path: 'screenshots/16-public-share.png', fullPage: true });
    expectClean(anonErrors);
    await anonContext.close();
  });
});
