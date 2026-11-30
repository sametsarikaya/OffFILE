import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

/**
 * Output-quality checks: each test runs a tool on a real file and inspects what
 * came out, not just that something did. Files are generated here so the repo
 * carries no binary fixtures.
 */

export type Upload = { name: string; mimeType: string; buffer: Buffer };

export async function runTool(
  page: Page,
  tool: string,
  files: Upload[],
  set?: () => Promise<void>
) {
  await page.goto(`/#/tool/${tool}`);
  if (files.length) await page.locator('#dz-file-input').first().setInputFiles(files);
  await expect(page.locator('#process-btn.process-btn--ready')).toBeVisible();
  if (set) await set();
  await page.locator('#process-btn').click();
  await expect(page.locator('#download-btn')).toBeVisible({ timeout: 60_000 });
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#download-btn').click(),
  ]);
  return readFile(await download.path());
}

export async function pdfText(buffer: Buffer): Promise<string> {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buffer) }).promise;
  let text = '';
  for (let i = 1; i <= doc.numPages; i++) {
    const content = await (await doc.getPage(i)).getTextContent();
    text += content.items.map((item) => ('str' in item ? item.str : '')).join(' ') + '\n';
  }
  return text.replace(/\s+/g, ' ').trim(); // pdf.js pads monospaced text with extra spaces
}

test.describe('Text to PDF', () => {
  test('prints Turkish letters instead of failing on them', async ({ page }) => {
    const body = 'Türkçe karakterler: ğüşiöç ĞÜŞİÖÇ ı İ\nEuro € and “quotes” — Ω Ж';
    const pdf = await runTool(page, 'text-to-pdf', [
      { name: 'tr.txt', mimeType: 'text/plain', buffer: Buffer.from(body) },
    ]);
    const text = await pdfText(pdf);
    expect(text).toContain('ğüşiöç ĞÜŞİÖÇ ı İ');
    expect(text).toContain('€');
    expect(text).toContain('Ω Ж');
  });

  test('handles Windows line endings, tabs and unsupported scripts without failing', async ({
    page,
  }) => {
    const body = 'one\r\ntwo\tcolumn\r\n中文 and emoji 😀 stay as ?\r\n';
    const pdf = await runTool(page, 'text-to-pdf', [
      { name: 'win.txt', mimeType: 'text/plain', buffer: Buffer.from(body) },
    ]);
    const text = await pdfText(pdf);
    expect(text).toContain('one');
    expect(text).toContain('two');
    expect(text).toContain('?? and emoji ? stay as ?');
    expect((await PDFDocument.load(pdf)).getPageCount()).toBe(1);
  });

  test('still works offline (the font ships with the app)', async ({ page, context }) => {
    await page.goto('/');
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await page.reload();
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    await context.setOffline(true);
    const pdf = await runTool(page, 'text-to-pdf', [
      { name: 'tr.txt', mimeType: 'text/plain', buffer: Buffer.from('Çalışıyor: şğı') },
    ]);
    expect(await pdfText(pdf)).toContain('Çalışıyor: şğı');
  });
});
