import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';
import { PDFDocument, PDFRawStream, StandardFonts, degrees } from 'pdf-lib';
import { PNG_SIGNATURE, chunk, convert } from './fixtures';
import { randomBytes } from 'node:crypto';
import { deflateSync } from 'node:zlib';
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
  await page.goto('/'); // a second run in one test must start from the home page, not the finished tool
  await page.goto(`/${tool}`);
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
    const pdf = await convert(
      page,
      'text-to-pdf',
      { name: 'tr.txt', mimeType: 'text/plain', buffer: Buffer.from(body) },
      'PDF'
    );
    const text = await pdfText(pdf);
    // Kerning splits a word into several text runs; only the letters matter here.
    expect(text.replace(/ /g, '')).toContain('ğüşiöçĞÜŞİÖÇıİ');
    expect(text).toContain('€');
    expect(text).toContain('Ω Ж');
  });

  test('handles Windows line endings, tabs and unsupported scripts without failing', async ({
    page,
  }) => {
    const body = 'one\r\ntwo\tcolumn\r\n中文 and emoji 😀 stay as ?\r\n';
    const pdf = await convert(
      page,
      'text-to-pdf',
      { name: 'win.txt', mimeType: 'text/plain', buffer: Buffer.from(body) },
      'PDF'
    );
    const text = await pdfText(pdf);
    expect(text).toContain('one');
    expect(text).toContain('two');
    expect(text).toContain('?? and emoji ? stay as ?');
    expect((await PDFDocument.load(pdf)).getPageCount()).toBe(1);
  });

  test('works offline once its converter has been used', async ({ page, context }) => {
    await page.goto('/');
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await page.reload();
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    const tr = {
      name: 'tr.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('Çalışıyor: şğı'),
    };
    await convert(page, 'text-to-pdf', tr, 'PDF');
    await context.setOffline(true);
    const pdf = await convert(page, 'text-to-pdf', tr, 'PDF');
    expect((await pdfText(pdf)).replace(/ /g, '')).toContain('Çalışıyor:şğı');
  });
});

/** A PDF whose pages carry real text, so tools that flatten it to pictures are caught. */
async function textPdf(pages = 2, rotate = 0): Promise<Buffer> {
  const doc = await PDFDocument.create();
  doc.setTitle('Quality Doc');
  doc.setAuthor('QA Author');
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pages; i++) {
    const page = doc.addPage([595, 842]);
    page.drawText(`Chapter ${i}`, { x: 60, y: 760, size: 28, font });
    for (let l = 0; l < 20; l++)
      page.drawText(`Line ${l + 1} of page ${i}: the quick brown fox.`, {
        x: 60,
        y: 700 - l * 18,
        size: 11,
        font,
      });
    if (rotate) page.setRotation(degrees(rotate));
  }
  return Buffer.from(await doc.save());
}

/** A scanned-looking PDF: one big incompressible picture on a US Letter page. */
async function scanPdf(): Promise<Buffer> {
  const width = 900;
  const height = 700;
  const raw = Buffer.alloc(height * (width * 3 + 1));
  for (let y = 0; y < height; y++) randomBytes(width * 3).copy(raw, y * (width * 3 + 1) + 1);
  // Hand-built PNG (RGB, filter 0): random noise stands in for a photo.
  const png = rgbPng(width, height, raw);
  const doc = await PDFDocument.create();
  doc.setTitle('Scanned Doc');
  const img = await doc.embedPng(png);
  doc.addPage([612, 792]).drawImage(img, { x: 0, y: 0, width: 612, height: 792 });
  return Buffer.from(await doc.save());
}

function rgbPng(width: number, height: number, raw: Buffer): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2; // RGB
  return Buffer.concat([
    PNG_SIGNATURE,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const pdfUpload = (name: string, buffer: Buffer): Upload => ({
  name,
  mimeType: 'application/pdf',
  buffer,
});

test.describe('Resize Pages', () => {
  test('keeps text selectable and the file small', async ({ page }) => {
    const source = await textPdf(3);
    const out = await runTool(page, 'pdf-resize-page', [pdfUpload('doc.pdf', source)], async () => {
      await page.selectOption('#opt-size', 'letter');
    });
    const doc = await PDFDocument.load(out);
    expect(doc.getPageCount()).toBe(3);
    expect(doc.getPage(0).getSize()).toEqual({ width: 612, height: 792 });
    const text = await pdfText(out);
    expect(text).toContain('Chapter 1');
    expect(text).toContain('Chapter 3');
    expect(out.length).toBeLessThan(source.length * 3); // was ~150x: every page became a picture
    expect(doc.getTitle()).toBe('Quality Doc');
    expect(doc.getAuthor()).toBe('QA Author');
  });

  test('turns a page that was stored rotated the right way up', async ({ page }) => {
    const out = await runTool(page, 'pdf-resize-page', [
      pdfUpload('rot.pdf', await textPdf(1, 90)),
    ]);
    const pdf = await pdfjs.getDocument({ data: new Uint8Array(out) }).promise;
    const pg = await pdf.getPage(1);
    expect(pg.rotate).toBe(0);
    // On a /Rotate 90 page, text reads top to bottom. With the rotation baked in, the text
    // matrix itself must now point down the page: a ~ 0 and b < 0.
    const items = (await pg.getTextContent()).items.filter((i) => 'str' in i && i.str.trim());
    const [a, b, , , e, f] = (items[0] as { transform: number[] }).transform;
    expect(Math.abs(a)).toBeLessThan(0.01);
    expect(b).toBeLessThan(0);
    // ...and it must land on the page, not off its edge.
    expect(e).toBeGreaterThan(0);
    expect(e).toBeLessThan(595.28);
    expect(f).toBeGreaterThan(0);
    expect(f).toBeLessThan(841.89);
  });
});

test.describe('Compress PDF (rasterise)', () => {
  test('keeps the page size and the title while shrinking a scan', async ({ page }) => {
    const source = await scanPdf();
    const out = await runTool(page, 'compress-pdf', [pdfUpload('scan.pdf', source)], async () => {
      await page.selectOption('#opt-mode', 'raster');
      await page.selectOption('#opt-quality', 'low');
    });
    const doc = await PDFDocument.load(out);
    const { width, height } = doc.getPage(0).getSize();
    // The page used to come back at 0.6x (low) or 1.35x (high) of its size.
    expect(width).toBeCloseTo(612, 0);
    expect(height).toBeCloseTo(792, 0);
    expect(out.length).toBeLessThan(source.length / 2);
    expect(doc.getTitle()).toBe('Scanned Doc');
  });
});

/** Builds an image in the browser (the repo carries no binary fixtures). */
async function makeImage(
  page: Page,
  kind: 'transparent-png' | 'noise-jpeg' | 'bands-png',
  name: string
): Promise<Upload> {
  await page.goto('/');
  const b64 = await page.evaluate(async (k) => {
    const c = document.createElement('canvas');
    c.width = 400;
    c.height = 300;
    const ctx = c.getContext('2d')!;
    if (k === 'bands-png') {
      ['#ff0000', '#00ff00', '#0000ff', '#ffff00'].forEach((colour, i) => {
        ctx.fillStyle = colour;
        ctx.fillRect(i * 100, 0, 100, 300);
      });
    } else if (k === 'transparent-png') {
      ctx.fillStyle = '#ff5000';
      ctx.beginPath();
      ctx.arc(200, 150, 100, 0, Math.PI * 2);
      ctx.fill(); // corners stay fully transparent
    } else {
      const img = ctx.createImageData(400, 300);
      for (let i = 0; i < img.data.length; i += 4) {
        img.data[i] = Math.random() * 255;
        img.data[i + 1] = Math.random() * 255;
        img.data[i + 2] = Math.random() * 255;
        img.data[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
    }
    const blob: Blob = await new Promise((r) =>
      c.toBlob((b) => r(b!), k === 'noise-jpeg' ? 'image/jpeg' : 'image/png', 0.9)
    );
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let s = '';
    for (const b of bytes) s += String.fromCharCode(b);
    return btoa(s);
  }, kind);
  return {
    name,
    mimeType: kind === 'noise-jpeg' ? 'image/jpeg' : 'image/png',
    buffer: Buffer.from(b64, 'base64'),
  };
}

/** Decodes an image in the browser and returns the RGBA of one pixel. */
async function pixelAt(page: Page, image: Buffer, mime: string, x: number, y: number) {
  return page.evaluate(
    async ({ b64, mime, x, y }) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const bmp = await createImageBitmap(new Blob([bytes], { type: mime }));
      const c = document.createElement('canvas');
      c.width = bmp.width;
      c.height = bmp.height;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(bmp, 0, 0);
      return Array.from(ctx.getImageData(x, y, 1, 1).data);
    },
    { b64: image.toString('base64'), mime, x, y }
  );
}

test.describe('transparency and size', () => {
  test('a transparent PNG converted to JPEG gets a white background, not black', async ({
    page,
  }) => {
    const source = await makeImage(page, 'transparent-png', 'cutout.png');
    const out = await convert(page, 'image-convert', source, 'JPG');
    const [r, g, b] = await pixelAt(page, out, 'image/jpeg', 3, 3);
    expect(Math.min(r, g, b)).toBeGreaterThan(240); // used to be (0, 0, 0)
    const [cr, cg, cb] = await pixelAt(page, out, 'image/jpeg', 200, 150);
    expect(cr).toBeGreaterThan(200); // the artwork itself is untouched
    expect(cb).toBeLessThan(80);
    void cg;
  });

  test('Image Compress never returns a bigger file than it was given', async ({ page }) => {
    const source = await makeImage(page, 'noise-jpeg', 'noise.jpg');
    // Lossless PNG of noise is several times the size of the JPEG it came from.
    const out = await runTool(page, 'image-compress', [source], async () => {
      await page.selectOption('#opt-format', 'image/png');
    });
    expect(out.length).toBeLessThanOrEqual(source.buffer.length);
    expect(out.subarray(0, 2).toString('hex')).toBe('ffd8'); // original JPEG kept, not a PNG
  });
});

test.describe('Favicon Generator', () => {
  const WIDE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="120" viewBox="0 0 200 120"><rect width="200" height="120" fill="#0a84ff"/><circle cx="100" cy="60" r="40" fill="#ffd60a"/></svg>`;
  const wide = (): Upload => ({
    name: 'wide.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from(WIDE_SVG),
  });

  async function icon512(page: Page, fit: 'contain' | 'cover') {
    const zip = await JSZip.loadAsync(
      await runTool(page, 'favicon-generator', [wide()], async () => {
        await page.selectOption('#opt-fit', fit);
      })
    );
    return zip.file('favicon-512x512.png')!.async('nodebuffer');
  }

  test('keeps proportions: a wide logo is padded, not stretched into an oval', async ({ page }) => {
    const png = await icon512(page, 'contain');
    // 200x120 fills the width, so the top ~100px of the 512 square is empty padding...
    expect((await pixelAt(page, png, 'image/png', 256, 20))[3]).toBe(0);
    // ...and the circle (r=40 of a 120 high logo => radius 102px at this size) is still round.
    // Stretched into a square it became 171px tall, so the column above/below it would be yellow.
    const probe = (dy: number) => pixelAt(page, png, 'image/png', 256, 256 + dy);
    expect((await probe(-90))[0]).toBeGreaterThan(200); // inside the circle: yellow
    expect((await probe(90))[0]).toBeGreaterThan(200);
    expect((await probe(-115))[0]).toBeLessThan(80); // just outside it: blue
    expect((await probe(115))[0]).toBeLessThan(80);
  });

  test('"fill" crops to a full square instead', async ({ page }) => {
    const png = await icon512(page, 'cover');
    expect((await pixelAt(page, png, 'image/png', 256, 20))[3]).toBe(255);
  });
});

test.describe('Color Palette', () => {
  test('finds the four real colours of a four-band image, once each', async ({ page }) => {
    const source = await makeImage(page, 'bands-png', 'bands.png');
    await page.goto('/color-palette');
    await page.locator('#dz-file-input').first().setInputFiles([source]);
    await expect(page.locator('#process-btn.process-btn--ready')).toBeVisible();
    await page.locator('#process-btn').click();
    await expect(page.locator('.palette-swatch').first()).toBeVisible({ timeout: 30_000 });
    const labels = await page
      .locator('.palette-swatch')
      .evaluateAll((els) =>
        els.map(
          (el) =>
            (el.getAttribute('aria-label') ?? el.textContent ?? '').match(/#[0-9A-F]{6}/i)?.[0]
        )
      );
    // Used to be #0707F5, #0000FF, #0000FF, #02FD01, #FD7F01: blue twice, no red, an orange blend.
    expect([...labels].sort()).toEqual(['#0000FF', '#00FF00', '#FF0000', '#FFFF00']);
  });
});

/** Inserts an EXIF orientation tag right after the JPEG start marker. */
function withExifOrientation(jpeg: Buffer, orientation: number): Buffer {
  const tiff = Buffer.from([
    0x4d,
    0x4d,
    0x00,
    0x2a,
    0x00,
    0x00,
    0x00,
    0x08, // big-endian TIFF header, IFD at 8
    0x00,
    0x01, // one entry
    0x01,
    0x12,
    0x00,
    0x03,
    0x00,
    0x00,
    0x00,
    0x01,
    0x00,
    orientation,
    0x00,
    0x00, // Orientation
    0x00,
    0x00,
    0x00,
    0x00, // no next IFD
  ]);
  const body = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff]);
  const segment = Buffer.concat([Buffer.from([0xff, 0xe1, 0x00, body.length + 2]), body]);
  return Buffer.concat([jpeg.subarray(0, 2), segment, jpeg.subarray(2)]);
}

test.describe('Image to PDF', () => {
  test('stores a JPEG as is instead of inflating it into a raw bitmap', async ({ page }) => {
    const source = await makeImage(page, 'noise-jpeg', 'photo.jpg');
    const out = await convert(page, 'image-to-pdf', source, 'PDF');
    // It used to be a flate-compressed RGB bitmap: about five times the JPEG.
    expect(out.length).toBeLessThan(source.buffer.length * 1.2);
    expect(out.includes(Buffer.from('/DCTDecode'))).toBe(true);
    const doc = await PDFDocument.load(out);
    // 96 px to the inch: 400 x 300 px.
    expect(doc.getPage(0).getSize()).toEqual({ width: 300, height: 225 });
  });

  test('stands a phone photo (EXIF orientation 6) upright', async ({ page }) => {
    const source = await makeImage(page, 'noise-jpeg', 'phone.jpg');
    const turned = { ...source, buffer: withExifOrientation(source.buffer, 6) };
    const out = await convert(page, 'image-to-pdf', turned, 'PDF');
    // Stored 400x300 but meant to be shown rotated: 300 px wide, 400 px tall.
    expect((await PDFDocument.load(out)).getPage(0).getSize()).toEqual({ width: 225, height: 300 });
  });

  test('fills the transparency of a PNG with white, not black', async ({ page }) => {
    const source = await makeImage(page, 'transparent-png', 'logo.png');
    const out = await convert(page, 'image-to-pdf', source, 'PDF');
    const doc = await PDFDocument.load(out);
    const image = doc.context
      .enumerateIndirectObjects()
      .map(([, object]) => object)
      .find((object) => object instanceof PDFRawStream && String(object.dict).includes('/Image'));
    const jpeg = Buffer.from((image as PDFRawStream).contents);
    expect(Math.min(...(await pixelAt(page, jpeg, 'image/jpeg', 3, 3)))).toBeGreaterThan(240);
  });
});

const pngSize = (png: Buffer) => ({ width: png.readUInt32BE(16), height: png.readUInt32BE(20) });

test.describe('PDF to Image', () => {
  test('renders at 150 dpi by default and honours the resolution setting', async ({ page }) => {
    const source = pdfUpload('a4.pdf', await textPdf(1));
    const normal = await convert(page, 'pdf-to-image', source, 'PNG');
    // A4 is 595 x 842 pt: 150 dpi => 1240 x 1754 (it was fixed at 108 dpi, 893 x 1263).
    expect(pngSize(normal)).toEqual({ width: 1240, height: 1754 });

    const card = page.locator('.card', { has: page.getByText('PNG', { exact: true }) });
    await card.locator('.card__zoom').click();
    await page.selectOption('#opt-dpi', '300');
    await page.getByRole('button', { name: 'Convert again' }).click();
    await expect(card.locator('.card__btn')).toHaveText('Save', { timeout: 30_000 });
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      card.locator('.card__btn').click(),
    ]);
    const print = await readFile(await download.path());
    expect(pngSize(print)).toEqual({ width: 2479, height: 3508 });
  });
});

test.describe('QR Code', () => {
  for (const size of ['256', '512', '1024']) {
    test(`the ${size}px option makes a ${size}px image`, async ({ page }) => {
      const png = await runTool(page, 'qr-code', [], async () => {
        await page.locator('#opt-text').fill('https://example.com/some/long/path?with=query');
        await page.selectOption('#opt-size', size);
      });
      expect(pngSize(png)).toEqual({ width: Number(size), height: Number(size) });
    });
  }
});
