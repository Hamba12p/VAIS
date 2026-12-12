import { test, expect, type Page } from '@playwright/test';
import { build } from 'esbuild';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

let script: string;
let css: string;
let fontClasses: string;
test.beforeAll(async ({request}) => {
  const html = await (await request.get('/superior/login')).text();
  fontClasses = html.match(/<html[^>]*class="([^"]+)"/)?.[1] ?? '';
  expect(fontClasses).not.toBe('');
  const result = await build({ entryPoints: ['tests/superior/browser/workspace-ui.fixture.tsx'], bundle: true, write: false, platform: 'browser', format: 'iife', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, plugins: [{ name: 'isolated-framework-boundaries', setup(builder) {
    builder.onResolve({ filter: /^next\/navigation$/ }, () => ({ path: 'navigation', namespace: 'fixture' }));
    builder.onResolve({ filter: /superior\/actions$/ }, () => ({ path: 'actions', namespace: 'fixture' }));
    builder.onLoad({ filter: /.*/, namespace: 'fixture' }, args => ({ contents: args.path === 'navigation' ? 'const router={refresh(){window.__refreshes=(window.__refreshes||0)+1}}; export const useRouter=()=>router; export const usePathname=()=>"/superior/review";' : 'export async function moveItem(){}', loader: 'js' }));
  } }] });
  script = result.outputFiles[0].text;
  const files = (await readdir('.next/static', { recursive: true })).filter(file => file.endsWith('.css'));
  css = (await Promise.all(files.map(file => readFile(path.join('.next/static', file), 'utf8')))).join('\n');
});

async function mount(page: Page) {
  await page.route('**/superior-ui-fixture', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><html lang="en" class="' + fontClasses + '"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Superior UI verification</title><link rel="stylesheet" href="/fixture.css"><body><div id="root"></div><script src="/fixture.js"></script></body></html>' }));
  await page.route('**/fixture.js', route => route.fulfill({ contentType: 'application/javascript', body: script }));
  await page.route('**/fixture.css', route => route.fulfill({ contentType: 'text/css', body: css }));
  await page.route('**/api/superior/agents', route => route.fulfill({ json: { agents: [] } }));
  await page.goto('/superior-ui-fixture');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

test('insight tabs support arrows, Home and End and expose real record destinations', async ({ page }) => {
  await mount(page);
  const actions = page.getByRole('tab', { name: /Next actions/ });
  await actions.focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: /Risks and signals/ })).toBeFocused();
  await expect(page.getByRole('tabpanel')).toContainText('1 open risk');
  await expect(page.getByRole('link', { name: 'Review risks' })).toHaveAttribute('href', '/superior/projects/fixture?kind=risk&filter=unverified');
  await page.keyboard.press('End');
  await expect(page.getByRole('tabpanel')).toContainText('0% verified delivery');
  await page.keyboard.press('Home');
  await expect(actions).toBeFocused();
  await expect(actions).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('link', { name: 'Open blocked items' })).toHaveAttribute('href', '/superior/projects/fixture?filter=blocked');
});

test('personalisation is opt-in, persists fixed destinations and resets completely', async ({ page }) => {
  await mount(page);
  expect(await page.evaluate(() => localStorage.getItem('superior.navigation.v1'))).toBeNull();
  await page.getByText('Personalise navigation', { exact: true }).click();
  await page.getByLabel('Remember my shortcuts and usage').check();
  await page.getByRole('button', { name: 'Review inbox', exact: true }).click();
  await expect(page.getByRole('navigation', { name: 'Your shortcuts' })).toContainText('Review inbox');
  await page.reload();
  await expect(page.getByRole('navigation', { name: 'Your shortcuts' })).toContainText('Review inbox');
  await page.getByText('Personalise navigation', { exact: true }).click();
  await page.getByRole('button', { name: 'Reset personalisation' }).click();
  await expect(page.getByRole('navigation', { name: 'Your shortcuts' })).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('superior.navigation.v1'))).toBeNull();
  await expect(page.getByRole('navigation', { name: 'Workspace', exact: true }).getByRole('link', { name: /Review inbox/ })).toHaveAttribute('aria-current', 'page');
});

test('agent refresh reports failure honestly and retains the last snapshot', async ({ page }) => {
  await mount(page);
  await page.route('**/api/superior/agents', route => route.fulfill({ status: 503, json: { error: 'Unavailable' } }));
  await page.getByRole('button', { name: 'Refresh agents', exact: true }).click();
  await expect(page.getByRole('complementary', { name: 'Active agents' })).toContainText('Refresh unavailable');
  await expect(page.getByRole('complementary', { name: 'Active agents' })).toContainText('codex');
  await page.route('**/api/superior/agents', route => route.fulfill({ json: { agents: [] } }));
  await page.getByRole('button', { name: 'Refresh agents', exact: true }).click();
  await expect(page.getByRole('complementary', { name: 'Active agents' })).toContainText('No recent active sessions');
  await page.getByRole('button', { name: 'Refresh data', exact: true }).click();
  expect(await page.evaluate(() => (window as unknown as { __refreshes: number }).__refreshes)).toBe(1);
  await expect(page.getByLabel('Auto-refresh every minute')).not.toBeChecked();
});

test('workspace controls reflow in both themes, enlarged text and reduced motion', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await mount(page);
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    for (const width of [320, 768, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), colorScheme + ' at ' + width).toBe(true);
      await page.screenshot({ path: '.tmp/superior-browser/workspace-' + colorScheme + '-' + width + '.png', fullPage: true });
    }
  }
  await page.setViewportSize({ width: 320, height: 1000 });
  await page.addStyleTag({ content: 'html {font-size: 200% !important;}' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const refresh = page.getByRole('button', { name: 'Refresh data', exact: true });
  await refresh.focus();
  expect(await refresh.evaluate(el => getComputedStyle(el).outlineStyle)).not.toBe('none');
  await page.emulateMedia({ forcedColors: 'active' });
  await expect(refresh).toBeVisible();
  expect(errors).toEqual([]);
});

test('automatic refresh runs after opt-in and pauses during editing', async ({ page }) => {
  await page.clock.install();
  await mount(page);
  await page.getByLabel('Auto-refresh every minute').check();
  await page.clock.runFor(61000);
  expect(await page.evaluate(() => (window as unknown as { __refreshes: number }).__refreshes)).toBe(1);
  await page.getByRole('region', { name: 'Task cards' }).getByLabel('Move to').first().focus();
  await page.clock.runFor(61000);
  expect(await page.evaluate(() => (window as unknown as { __refreshes: number }).__refreshes)).toBe(1);
});
