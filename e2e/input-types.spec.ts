import { test, expect, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import { pngFile } from './fixtures';

/**
 * Tools that could not be given a file at all: the drop zone's type filter had
 * no MIME mapping for .txt, .zip or "any file", and the worker cannot decode an
 * SVG, so every SVG input failed. Each test feeds the tool a real file and
 * checks the output is real.
 */

type Upload = { name: string; mimeType: string; buffer: Buffer };

const SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80" viewBox="0 0 120 80"><rect width="120" height="80" fill="#09f"/><circle cx="60" cy="40" r="25" fill="#fc0"/></svg>`;
const svgFile = (): Upload => ({
  name: 'logo.svg',
  mimeType: 'image/svg+xml',
  buffer: Buffer.from(SVG),
});
const textFile = (name = 'notes.txt', body = 'Hello OffFile.\nSecond line.\n'): Upload => ({
  name,
  mimeType: 'text/plain',
  buffer: Buffer.from(body),
});

async function run(page: Page, tool: string, files: Upload[]): Promise<Buffer> {
  await page.goto(`/#/tool/${tool}`);
  await page.locator('#dz-file-input').first().setInputFiles(files);
  await expect(page.locator('#process-btn.process-btn--ready')).toBeVisible();
  await page.locator('#process-btn').click();
  await expect(page.locator('#download-btn')).toBeVisible({ timeout: 30_000 });
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#download-btn').click(),
  ]);
  return readFile(await download.path());
}

const isPng = (b: Buffer) => b.subarray(1, 4).toString() === 'PNG';
const pngSize = (b: Buffer) => ({ width: b.readUInt32BE(16), height: b.readUInt32BE(20) });

test.describe('files the drop zone used to reject', () => {
  test('text-to-pdf takes a .txt file', async ({ page }) => {
    const pdf = await PDFDocument.load(await run(page, 'text-to-pdf', [textFile()]));
    expect(pdf.getPageCount()).toBeGreaterThanOrEqual(1);
  });

  test('create-zip takes files of any type', async ({ page }) => {
    const zip = await JSZip.loadAsync(
      await run(page, 'create-zip', [textFile(), pngFile('a.png')])
    );
    expect(Object.keys(zip.files).sort()).toEqual(['a.png', 'notes.txt']);
  });

  test('extract-zip takes a .zip file', async ({ page }) => {
    const source = new JSZip().file('one.txt', 'one').file('two.txt', 'two');
    const buffer = await source.generateAsync({ type: 'nodebuffer' });
    await page.goto('/#/tool/extract-zip');
    await page
      .locator('#dz-file-input')
      .first()
      .setInputFiles({ name: 'bundle.zip', mimeType: 'application/zip', buffer });
    await page.locator('#process-btn.process-btn--ready').click();
    await expect(page.locator('#download-state')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.download-area__list-link')).toHaveCount(2);
  });

  test('file-hash takes any file and returns the right SHA-256', async ({ page }) => {
    const file = textFile('data.txt', 'checksum me');
    const out = (await run(page, 'file-hash', [file])).toString('utf8').toLowerCase();
    expect(out).toContain(createHash('sha256').update(file.buffer).digest('hex'));
  });
});

test.describe('SVG input', () => {
  test('svg-to-png renders the SVG at the chosen scale', async ({ page }) => {
    const png = await run(page, 'svg-to-png', [svgFile()]);
    expect(isPng(png)).toBe(true);
    expect(pngSize(png)).toEqual({ width: 240, height: 160 }); // 120x80 at the default 2x
  });

  test('image-convert converts an SVG at its own size', async ({ page }) => {
    await page.goto('/#/tool/image-convert');
    await page.locator('#dz-file-input').first().setInputFiles([svgFile()]);
    await page.selectOption('#opt-format', 'image/png');
    await page.locator('#process-btn.process-btn--ready').click();
    await expect(page.locator('#download-btn')).toBeVisible({ timeout: 30_000 });
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('#download-btn').click(),
    ]);
    const png = await readFile(await download.path());
    expect(isPng(png)).toBe(true);
    expect(pngSize(png)).toEqual({ width: 120, height: 80 });
  });

  test('favicon-generator builds the full set from an SVG', async ({ page }) => {
    const zip = await JSZip.loadAsync(await run(page, 'favicon-generator', [svgFile()]));
    const names = Object.keys(zip.files);
    expect(names).toContain('favicon-16x16.png');
    expect(names).toContain('favicon-512x512.png');
  });

  test('a broken SVG fails with a readable message, not a crash', async ({ page }) => {
    await page.goto('/#/tool/svg-to-png');
    await page
      .locator('#dz-file-input')
      .first()
      .setInputFiles({ name: 'bad.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg') });
    await page.locator('#process-btn.process-btn--ready').click();
    await expect(page.locator('#error-state')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.error-area__details')).toContainText('SVG');
  });
});
