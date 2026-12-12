import { test, expect } from '@playwright/test';

test('anonymous pages redirect, APIs deny access and private responses are not cached', async ({ request }) => {
  const workspace = await request.get('/superior', { maxRedirects: 0 });
  expect(workspace.status()).toBe(307);
  expect(workspace.headers()['location']).toContain('/superior/login');
  expect(workspace.headers()['cache-control']).toContain('no-store');
  expect(workspace.headers()['x-robots-tag']).toContain('noindex');
  const api = await request.get('/api/superior/projects');
  expect(api.status()).toBe(401);
  expect(await api.json()).toEqual({ error: 'Unauthorised' });
});

test('sign-in form reflows, has labels and keyboard focus in both themes', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto('/superior/login');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sign in to Superior');
    await expect(page.getByLabel('Email', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Password', { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
    await page.getByLabel('Email', { exact: true }).focus();
    expect(await page.getByLabel('Email', { exact: true }).evaluate(el => getComputedStyle(el).outlineStyle)).not.toBe('none');
    await page.screenshot({ path: `.tmp/superior-browser/login-${colorScheme}.png`, fullPage: true });
    expect(await page.locator('canvas').count()).toBe(0);
  }
  expect(errors).toEqual([]);
});

test('sign-in remains usable without JavaScript and marketing routes survive grouping', async ({ browser, request }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('http://127.0.0.1:3217/superior/login');
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
  await context.close();
  for (const route of ['/', '/about', '/work', '/contact', '/work/apex-nexus', '/sandbox/apex-nexus']) expect((await request.get(route)).status()).toBe(200);
  const robots = await (await request.get('/robots.txt')).text();
  expect(robots).toContain('Disallow: /superior');
  const sitemap = await (await request.get('/sitemap.xml')).text();
  expect(sitemap).not.toContain('/superior');
});
