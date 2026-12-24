import { test, expect, type Page } from '@playwright/test';
import { pngFile } from './fixtures';

const drop = (page: Page, type: 'drop' | 'paste') =>
  page.evaluate((eventType) => {
    const data = new DataTransfer();
    data.items.add(new File(['# Hello'], 'note.md', { type: 'text/markdown' }));
    document.dispatchEvent(
      eventType === 'drop'
        ? new DragEvent('drop', { dataTransfer: data, bubbles: true, cancelable: true })
        : new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })
    );
  }, type);

test.describe('addresses', () => {
  test('sends each tool page with its own head, before any script runs', async ({ request }) => {
    const html = await (await request.get('/merge-pdf')).text();
    expect(html).toContain('<title>Merge PDF - OffFile</title>');
    expect(html).toContain('href="https://offfile.sametsarikaya.com/merge-pdf"');
  });

  test('lists every page in the sitemap', async ({ request }) => {
    const xml = await (await request.get('/sitemap.xml')).text();
    expect(xml.match(/<loc>/g)?.length).toBeGreaterThanOrEqual(48);
    expect(xml).toContain('https://offfile.sametsarikaya.com/universal<');
  });

  for (const [old, now] of [
    ['/#/tool/merge-pdf', '/merge-pdf'],
    ['/#/universal', '/universal'],
    ['/#/?q=merge', '/?q=merge'],
  ]) {
    test(`opens the old link ${old}`, async ({ page }) => {
      await page.goto(old);
      await expect(page).toHaveURL(now);
    });
  }

  test('switches pages without a reload and follows Back and Forward', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => Object.assign(window, { sameDocument: true }));
    await page.locator('#tool-card-merge-pdf a').click();
    await expect(page).toHaveURL('/merge-pdf');
    await expect(page).toHaveTitle('Merge PDF - OffFile');
    await expect(page.locator('.tool-header__title')).toHaveText('Merge PDF');

    await page.goBack();
    await expect(page.locator('.hero__title')).toBeVisible();
    await page.goForward();
    await expect(page.locator('.tool-header__title')).toHaveText('Merge PDF');
    expect(await page.evaluate(() => 'sameDocument' in window)).toBe(true);
  });

  test('keeps the page when the skip link is used', async ({ page }) => {
    await page.goto('/merge-pdf');
    await page.locator('.skip-link').focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL('/merge-pdf#main-content');
    await expect(page.locator('.tool-header__title')).toBeVisible();
  });

  test('shows only the results on a search address', async ({ page }) => {
    await page.goto('/?q=grayscale');
    await expect(page.locator('#search-results')).toBeVisible();
    await expect(page.locator('#category-pdf')).toHaveCount(0);
  });

  test('takes a search typed on a tool page to the results', async ({ page }) => {
    await page.goto('/merge-pdf');
    await page.locator('#nav-search-input').pressSequentially('jpg to pdf', { delay: 60 });
    await expect(page).toHaveURL('/?q=jpg%20to%20pdf');
    await expect(page.locator('.tool-card').first()).toHaveId('tool-card-image-to-pdf');
    await page.goBack();
    await expect(page).toHaveURL('/merge-pdf');
  });
});

test.describe('opening files', () => {
  test('converts a file dropped on the home page', async ({ page }) => {
    await page.goto('/');
    await drop(page, 'drop');
    await expect(page).toHaveURL('/universal');
    await expect(page.locator('.bench__file')).toHaveText(/note\.md/);
    await expect(page.locator('.card__btn', { hasText: 'Save' }).first()).toBeVisible({
      timeout: 30_000,
    });
  });

  test('takes a pasted file', async ({ page }) => {
    await page.goto('/universal');
    await drop(page, 'paste');
    await expect(page.locator('.bench__file')).toHaveText(/note\.md/);
  });

  test('adds a dropped file once, also after an earlier choice', async ({ page }) => {
    await page.goto('/image-grayscale');
    await page.locator('#dz-file-input').setInputFiles([pngFile('first.png')]);
    await expect(page.locator('#process-btn')).toBeEnabled();
    await page.evaluate(() => {
      const data = new DataTransfer();
      data.items.add(new File(['x'], 'second.png', { type: 'image/png' }));
      document.dispatchEvent(new DragEvent('drop', { dataTransfer: data, cancelable: true }));
    });
    await expect(page.locator('#process-btn')).toContainText('2 Files');
  });
});

test('fits the tool list on a phone in compact rows', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThan(6000);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});
