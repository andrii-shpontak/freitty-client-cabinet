import { expect, type Page, type ConsoleMessage } from '@playwright/test';

export const API_URL = process.env.E2E_API_URL ?? 'http://localhost:3001/api/v1';

// The demo signs in through POST /auth/dev-login (AUTH_DEV_LOGIN_ENABLED). Driving
// the real login page keeps the auth context, the refresh cookie and the redirect
// in the test path — seeding localStorage directly would skip exactly the wiring
// most likely to be broken.
export const ADMIN_EMAIL = 'user1@freitty.demo';
export const DISPATCHER_EMAIL = 'user2@freitty.demo';

export type PageErrors = { console: string[]; pageErrors: string[]; failedRequests: string[] };

/**
 * A blank screen from a runtime error still reports HTTP 200, so every spec
 * collects browser-side failures and asserts on them explicitly.
 */
export function watchForErrors(page: Page): PageErrors {
  const errors: PageErrors = { console: [], pageErrors: [], failedRequests: [] };
  page.on('console', (msg: ConsoleMessage) => {
    if (msg.type() === 'error') errors.console.push(msg.text());
  });
  page.on('pageerror', (err) => errors.pageErrors.push(err.message));
  page.on('response', (res) => {
    if (res.status() >= 400) errors.failedRequests.push(`${res.status()} ${res.url()}`);
  });
  return errors;
}

// On a cold load the app asks /auth/refresh whether the httpOnly cookie is still
// good; with no cookie that is a 401 by design, and the browser logs it before the
// app can handle it. Treat only the auth-bootstrap 401s as expected noise — a 401
// from any other endpoint is a real regression and must still fail.
const EXPECTED_NOISE = [/status of 401/, /\/auth\/(refresh|dev-login|google)\b/, /401 .*\/users\/me\b/];

export function expectClean(errors: PageErrors, allow: RegExp[] = []): void {
  const permitted = (s: string) => [...EXPECTED_NOISE, ...allow].some((re) => re.test(s));
  expect(errors.pageErrors.filter((e) => !permitted(e)), 'uncaught page errors').toEqual([]);
  expect(errors.console.filter((e) => !permitted(e)), 'console errors').toEqual([]);
  expect(errors.failedRequests.filter((e) => !permitted(e)), 'failed requests').toEqual([]);
}

export async function signIn(page: Page, email = ADMIN_EMAIL): Promise<void> {
  await page.goto('/login');
  await page.locator('#dev-email').fill(email);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 15_000 });
}

// Cap so one runaway list cannot produce a 20k-pixel deliverable.
const MAX_SHOT_HEIGHT = 4000;

/**
 * Whole-screen screenshot. `fullPage` alone stopped being enough once AppShell became
 * `h-screen overflow-hidden` with the page scrolling inside an inner container: the
 * document itself never grows, so Playwright captured the viewport and quietly cropped
 * everything below the fold — the activity charts included.
 */
export async function shot(page: Page, name: string): Promise<void> {
  const viewport = page.viewportSize();
  const hidden = await page.evaluate(() => {
    let max = 0;
    for (const el of document.querySelectorAll('*')) {
      max = Math.max(max, el.scrollHeight - el.clientHeight);
    }
    return max;
  });

  const grown = viewport && hidden > 0;
  if (grown) {
    await page.setViewportSize({
      width: viewport.width,
      height: Math.min(viewport.height + hidden, MAX_SHOT_HEIGHT),
    });
  }

  await page.screenshot({ path: `screenshots/${name}.png`, fullPage: true });

  if (grown) await page.setViewportSize(viewport);
}
