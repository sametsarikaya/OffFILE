import { PDFDocument, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import monoFontUrl from '../../assets/fonts/DejaVuSansMono-subset.ttf?url';
import * as pdfjsLib from 'pdfjs-dist';
import JSZip from 'jszip';
import { OffscreenCanvasFactory, loadBitmap, canvasToBlob, jpegOrientation } from '../utils';
import { generateQR } from './qr-generator';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).href;

type ProgressFn = (p: number) => void;
interface ProcessResult {
  buffer: ArrayBuffer;
  filename: string;
  mime: string;
}

export async function dispatch(
  toolId: string,
  buffers: ArrayBuffer[],
  fileNames: string[],
  fileMimes: string[],
  options: Record<string, unknown>,
  onProgress: ProgressFn
): Promise<ProcessResult> {
  switch (toolId) {
    case 'pdf-to-image':
      return pdfToImage(buffers, fileNames, options, onProgress);
    case 'pdf-to-text':
      return pdfToText(buffers, fileNames, options, onProgress);
    case 'image-to-pdf':
      return imageToPdf(buffers, fileNames, fileMimes, options, onProgress);
    case 'image-to-base64':
      return imageToBase64(buffers, fileNames, fileMimes, options, onProgress);
    case 'svg-to-png':
      return svgToPng(buffers, fileNames, fileMimes, options, onProgress);
    case 'create-zip':
      return createZip(buffers, fileNames, options, onProgress);
    case 'extract-zip':
      return extractZip(buffers, fileNames, onProgress);
    case 'qr-code':
      return qrCode(options, onProgress);
    case 'file-hash':
      return fileHash(buffers, fileNames, options, onProgress);
    case 'text-to-pdf':
      return textToPdf(buffers, fileNames, options, onProgress);
    case 'favicon-generator':
      return faviconGenerator(buffers, fileNames, fileMimes, options, onProgress);
    default:
      throw new Error(`Unknown convert tool: ${toolId}`);
  }
}

function parsePageRanges(input: string, total: number): number[] {
  const pages = new Set<number>();
  for (const part of String(input || '').split(',')) {
    const t = part.trim();
    const m = t.match(/^(\d+)\s*-\s*(\d+)$/);
    if (m) {
      const a = Math.max(1, parseInt(m[1]));
      const b = Math.min(total, parseInt(m[2]));
      for (let i = a; i <= b; i++) pages.add(i);
    } else {
      const n = parseInt(t);
      if (!isNaN(n) && n >= 1 && n <= total) pages.add(n);
    }
  }
  return [...pages].sort((a, b) => a - b);
}

/** Longest side, in pixels, a rendered PDF page may have. */
const MAX_RENDER_SIDE = 8000;

async function pdfToImage(
  buffers: ArrayBuffer[],
  fileNames: string[],
  options: Record<string, unknown>,
  onProgress: ProgressFn
): Promise<ProcessResult> {
  const format = (options.format as string) || 'image/png';
  const ext = format === 'image/jpeg' ? 'jpg' : 'png';
  const quality = format === 'image/jpeg' ? 0.92 : 1;
  // pdf.js draws at 72 dpi when the scale is 1. The default used to be a fixed 1.5 (108 dpi).
  const dpi = Number(options.resolution) || 150;

  onProgress(5);
  const pdfDoc = await pdfjsLib.getDocument({
    data: buffers[0],
    CanvasFactory: OffscreenCanvasFactory,
  } as Parameters<typeof pdfjsLib.getDocument>[0]).promise;
  const totalPages = pdfDoc.numPages;
  const base = fileNames[0].replace(/\.pdf$/i, '');

  const rawPages = String(options.pages || '').trim();
  const pagesToRender = rawPages
    ? parsePageRanges(rawPages, totalPages)
    : Array.from({ length: totalPages }, (_, i) => i + 1);

  if (pagesToRender.length === 0) throw new Error('No pages selected.');

  const renderPage = async (pageNum: number) => {
    const page = await pdfDoc.getPage(pageNum);
    const natural = page.getViewport({ scale: 1 });
    // Browsers refuse canvases past ~16k pixels a side; a poster at 300 dpi would hit that.
    const scale = Math.min(dpi / 72, MAX_RENDER_SIDE / Math.max(natural.width, natural.height));
    const viewport = page.getViewport({ scale });
    const canvas = new OffscreenCanvas(Math.round(viewport.width), Math.round(viewport.height));
    const ctx = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx as unknown as CanvasRenderingContext2D, viewport })
      .promise;
    const blob = await canvas.convertToBlob({ type: format, quality });
    const buffer = await blob.arrayBuffer();
    const suffix = pagesToRender.length > 1 ? `_page${pageNum}` : '';
    return { buffer, filename: `${base}${suffix}.${ext}` };
  };

  if (pagesToRender.length === 1) {
    const result = await renderPage(pagesToRender[0]);
    onProgress(100);
    return { buffer: result.buffer, filename: result.filename, mime: format };
  }

  const zip = new JSZip();
  for (let i = 0; i < pagesToRender.length; i++) {
    const result = await renderPage(pagesToRender[i]);
    zip.file(result.filename, result.buffer);
    onProgress(5 + ((i + 1) / pagesToRender.length) * 90);
  }
  const zipBuffer = await zip.generateAsync({ type: 'arraybuffer' });
  onProgress(100);
  return { buffer: zipBuffer, filename: `${base}_pages.zip`, mime: 'application/zip' };
}

async function pdfToText(
  buffers: ArrayBuffer[],
  fileNames: string[],
  _options: Record<string, unknown>,
  onProgress: ProgressFn
): Promise<ProcessResult> {
  onProgress(10);
  const pdfDoc = await pdfjsLib.getDocument({
    data: buffers[0],
    CanvasFactory: OffscreenCanvasFactory,
  } as Parameters<typeof pdfjsLib.getDocument>[0]).promise;
  const totalPages = pdfDoc.numPages;
  const lines: string[] = [`PDF Text Extraction - ${fileNames[0]}`, ''];
  for (let i = 1; i <= totalPages; i++) {
    const page = await pdfDoc.getPage(i);
    const content = await page.getTextContent();
    const pageText = content.items
      .map((item) => ('str' in item ? (item as { str: string }).str : ''))
      .join(' ')
      .replace(/\s{2,}/g, ' ')
      .trim();
    lines.push(`--- Page ${i} ---`);
    if (pageText) lines.push(pageText);
    lines.push('');
    onProgress(10 + (i / totalPages) * 85);
  }
  const buffer = new TextEncoder().encode(lines.join('\n')).buffer as ArrayBuffer;
  onProgress(100);
  const base = fileNames[0].replace(/\.pdf$/i, '');
  return { buffer, filename: `${base}_text.txt`, mime: 'text/plain' };
}

/**
 * Puts an image into the PDF. JPEGs and PNGs go in as they are, so a 1.5 MB photo
 * stays about 1.5 MB (it used to be decoded and stored as a raw bitmap: 5x bigger).
 * Anything else, and a JPEG stored turned (EXIF orientation, i.e. most phone
 * photos), is drawn on a canvas first so it ends up the right way up.
 */
async function embedImage(doc: PDFDocument, buffer: ArrayBuffer, mime: string | undefined) {
  const head = new Uint8Array(buffer, 0, Math.min(4, buffer.byteLength));
  const isJpeg = head[0] === 0xff && head[1] === 0xd8;
  const isPng = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47;

  if (isJpeg && jpegOrientation(buffer) === 1) return doc.embedJpg(buffer);
  if (isPng) {
    try {
      return await doc.embedPng(buffer);
    } catch {
      // An unusual PNG variant pdf-lib cannot read: fall through to the canvas.
    }
  }

  const bitmap = await loadBitmap(buffer, mime || 'image/jpeg');
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0);
  bitmap.close();
  // Photos (JPEG, AVIF, HEIC) stay JPEG; formats that may carry transparency stay PNG.
  const photo = isJpeg || /avif|heic|heif/.test(mime ?? '');
  const blob = photo
    ? await canvasToBlob(canvas, 'image/jpeg', 0.92)
    : await canvas.convertToBlob({ type: 'image/png' });
  return photo ? doc.embedJpg(await blob.arrayBuffer()) : doc.embedPng(await blob.arrayBuffer());
}

async function imageToPdf(
  buffers: ArrayBuffer[],
  fileNames: string[],
  fileMimes: string[],
  options: Record<string, unknown>,
  onProgress: ProgressFn
): Promise<ProcessResult> {
  const pageSize = (options.pageSize as string) || 'a4';
  const pageSizes: Record<string, [number, number]> = {
    a4: [595.28, 841.89],
    letter: [612, 792],
  };
  const doc = await PDFDocument.create();
  for (let i = 0; i < buffers.length; i++) {
    const img = await embedImage(doc, buffers[i], fileMimes[i]);
    const { width: iw, height: ih } = img.size();
    let page;
    if (pageSize === 'fit') {
      page = doc.addPage([iw, ih]);
      page.drawImage(img, { x: 0, y: 0, width: iw, height: ih });
    } else {
      const [pw, ph] = pageSizes[pageSize] ?? pageSizes.a4;
      page = doc.addPage([pw, ph]);
      const margin = 28;
      const aw = pw - margin * 2,
        ah = ph - margin * 2;
      const ratio = iw / ih;
      let dw: number, dh: number;
      if (ratio > aw / ah) {
        dw = aw;
        dh = aw / ratio;
      } else {
        dh = ah;
        dw = ah * ratio;
      }
      page.drawImage(img, {
        x: margin + (aw - dw) / 2,
        y: margin + (ah - dh) / 2,
        width: dw,
        height: dh,
      });
    }
    onProgress(((i + 1) / buffers.length) * 95);
  }
  const bytes = await doc.save();
  onProgress(100);
  return { buffer: bytes.buffer as ArrayBuffer, filename: 'images.pdf', mime: 'application/pdf' };
}

async function imageToBase64(
  buffers: ArrayBuffer[],
  fileNames: string[],
  fileMimes: string[],
  options: Record<string, unknown>,
  onProgress: ProgressFn
): Promise<ProcessResult> {
  const format = (options.format as string) || 'dataurl';
  const mimeType = fileMimes[0] || 'image/png';
  onProgress(20);
  const uint8 = new Uint8Array(buffers[0]);
  let binary = '';
  const chunk = 8192;
  for (let i = 0; i < uint8.length; i += chunk)
    binary += String.fromCharCode(...uint8.subarray(i, i + chunk));
  const b64 = btoa(binary);
  onProgress(75);
  const output =
    format === 'css'
      ? `background-image: url("data:${mimeType};base64,${b64}");`
      : format === 'raw'
        ? b64
        : `data:${mimeType};base64,${b64}`;
  const buffer = new TextEncoder().encode(output).buffer as ArrayBuffer;
  onProgress(100);
  const base = fileNames[0].replace(/\.[^.]+$/, '');
  return { buffer, filename: `${base}_base64.txt`, mime: 'text/plain' };
}

async function svgToPng(
  buffers: ArrayBuffer[],
  fileNames: string[],
  _fileMimes: string[],
  options: Record<string, unknown>,
  onProgress: ProgressFn
): Promise<ProcessResult> {
  const format = (options.format as string) || 'image/png';
  const scale = Math.max(1, Math.min(4, Number(options.scale) || 2));
  onProgress(20);

  // The main thread already drew the SVG at `scale` (see svgRaster.ts); this is its PNG.
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(new Blob([buffers[0]], { type: 'image/png' }));
  } catch {
    throw new Error('Failed to load SVG. Make sure it is well-formed XML with an <svg> root.');
  }

  onProgress(50);
  const w = bitmap.width;
  const h = bitmap.height;
  const canvas = new OffscreenCanvas(w, h);
  const ctx = canvas.getContext('2d')!;

  if (format === 'image/jpeg') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
  }
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  onProgress(80);

  const quality = format === 'image/png' ? 1 : 0.92;
  const ext = format === 'image/jpeg' ? 'jpg' : 'png';
  const outBlob = await canvas.convertToBlob({ type: format, quality });
  const buffer = await outBlob.arrayBuffer();
  onProgress(100);

  const base = fileNames[0].replace(/\.[^.]+$/, '');
  return { buffer, filename: `${base}@${scale}x.${ext}`, mime: format };
}

async function createZip(
  buffers: ArrayBuffer[],
  fileNames: string[],
  options: Record<string, unknown>,
  onProgress: ProgressFn
): Promise<ProcessResult> {
  const compression = Math.max(0, Math.min(9, Number(options.compression ?? 6)));
  const zip = new JSZip();

  for (let i = 0; i < buffers.length; i++) {
    zip.file(fileNames[i], buffers[i], {
      compression: compression > 0 ? 'DEFLATE' : 'STORE',
      compressionOptions: { level: compression },
    });
    onProgress(((i + 1) / buffers.length) * 70);
  }

  const zipBuffer = await zip.generateAsync({ type: 'arraybuffer' }, (meta) => {
    onProgress(70 + meta.percent * 0.3);
  });
  onProgress(100);
  return { buffer: zipBuffer, filename: 'archive.zip', mime: 'application/zip' };
}

async function extractZip(
  buffers: ArrayBuffer[],
  fileNames: string[],
  onProgress: ProgressFn
): Promise<ProcessResult> {
  onProgress(10);
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffers[0]);
  } catch {
    throw new Error('Not a valid ZIP file.');
  }
  onProgress(30);

  const entries = Object.entries(zip.files).filter(([, e]) => !e.dir);
  if (entries.length === 0) throw new Error('ZIP archive is empty.');

  // Single file → return directly; multiple → re-zip for individual download buttons in UI
  if (entries.length === 1) {
    const [name, entry] = entries[0];
    const buffer = await entry.async('arraybuffer');
    onProgress(100);
    return { buffer, filename: name, mime: 'application/octet-stream' };
  }

  // Return the original ZIP — the router's extractZipEntries will show individual download buttons
  onProgress(100);
  return { buffer: buffers[0], filename: fileNames[0], mime: 'application/zip' };
}

async function qrCode(
  options: Record<string, unknown>,
  onProgress: ProgressFn
): Promise<ProcessResult> {
  const text = String(options.text ?? '').trim();
  const outputSize = Math.max(128, Math.min(2048, Number(options.size) || 512));
  const ecLevel = (options.errorLevel as 'L' | 'M' | 'Q' | 'H') || 'M';
  const darkColor = String(options.darkColor || '#000000');
  const lightColor = String(options.lightColor || '#ffffff');

  if (!text) throw new Error('Enter text or a URL to generate a QR code.');
  onProgress(10);

  const matrix = generateQR(text, ecLevel);
  const modules = matrix.length;
  onProgress(40);

  // Draw QR on OffscreenCanvas with quiet zone (4 modules on each side)
  const quiet = 4;
  const totalMod = modules + quiet * 2;
  // The image is exactly outputSize square. Module edges are rounded to whole pixels, so
  // modules differ by at most one pixel (it used to round the module size down: 492px for 512).
  const canvasSize = outputSize;
  const edge = (i: number) => Math.round((i * canvasSize) / totalMod);

  const canvas = new OffscreenCanvas(canvasSize, canvasSize);
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = lightColor;
  ctx.fillRect(0, 0, canvasSize, canvasSize);
  ctx.fillStyle = darkColor;

  for (let r = 0; r < modules; r++) {
    for (let c = 0; c < modules; c++) {
      if (matrix[r][c]) {
        const x = edge(quiet + c);
        const y = edge(quiet + r);
        ctx.fillRect(x, y, edge(quiet + c + 1) - x, edge(quiet + r + 1) - y);
      }
    }
  }
  onProgress(80);

  const blob = await canvas.convertToBlob({ type: 'image/png' });
  const buffer = await blob.arrayBuffer();
  onProgress(100);

  const safeName = text.slice(0, 40).replace(/[^a-zA-Z0-9_-]/g, '_');
  return { buffer, filename: `qr_${safeName}.png`, mime: 'image/png' };
}

/* ============================================================
   File Hash Calculator
   Uses WebCrypto for SHA-1/SHA-256/SHA-512, pure-JS MD5.
   ============================================================ */

function md5(buf: ArrayBuffer): string {
  // Pure-JS MD5 (RFC 1321)
  const data = new Uint8Array(buf);
  const len = data.length;
  const bitLen = len * 8;
  // Padding
  const padLen = len % 64 < 56 ? 56 - (len % 64) : 120 - (len % 64);
  const msg = new Uint8Array(len + padLen + 8);
  msg.set(data);
  msg[len] = 0x80;
  // Append length as 64-bit LE
  const view = new DataView(msg.buffer);
  view.setUint32(len + padLen, bitLen & 0xffffffff, true);
  view.setUint32(len + padLen + 4, Math.floor(bitLen / 0x100000000), true);

  const K = Uint32Array.from(
    { length: 64 },
    (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0
  );
  const S = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9,
    14, 20, 5, 9, 14, 20, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 6, 10, 15, 21,
    6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
  ];

  let a0 = 0x67452301,
    b0 = 0xefcdab89,
    c0 = 0x98badcfe,
    d0 = 0x10325476;
  const msgView = new DataView(msg.buffer);

  for (let i = 0; i < msg.length; i += 64) {
    const M = Array.from({ length: 16 }, (_, j) => msgView.getUint32(i + j * 4, true));
    let A = a0,
      B = b0,
      C = c0,
      D = d0;
    for (let j = 0; j < 64; j++) {
      let F: number, g: number;
      if (j < 16) {
        F = (B & C) | (~B & D);
        g = j;
      } else if (j < 32) {
        F = (D & B) | (~D & C);
        g = (5 * j + 1) % 16;
      } else if (j < 48) {
        F = B ^ C ^ D;
        g = (3 * j + 5) % 16;
      } else {
        F = C ^ (B | ~D);
        g = (7 * j) % 16;
      }
      F = (F + A + K[j] + M[g]) >>> 0;
      A = D;
      D = C;
      C = B;
      const s = S[j];
      B = (B + ((F << s) | (F >>> (32 - s)))) >>> 0;
    }
    a0 = (a0 + A) >>> 0;
    b0 = (b0 + B) >>> 0;
    c0 = (c0 + C) >>> 0;
    d0 = (d0 + D) >>> 0;
  }

  const toLE = (n: number) => {
    const b = [];
    for (let i = 0; i < 4; i++) {
      b.push((n >>> (i * 8)) & 0xff);
    }
    return b;
  };
  return [...toLE(a0), ...toLE(b0), ...toLE(c0), ...toLE(d0)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function sha(algo: AlgorithmIdentifier, buf: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest(algo, buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function fileHash(
  buffers: ArrayBuffer[],
  fileNames: string[],
  options: Record<string, unknown>,
  onProgress: ProgressFn
): Promise<ProcessResult> {
  const algo = String(options.algorithm || 'SHA-256');
  const lines: string[] = [];

  const step = 100 / buffers.length;
  for (let i = 0; i < buffers.length; i++) {
    const buf = buffers[i];
    const name = fileNames[i];
    lines.push(`File: ${name}`);

    if (algo === 'ALL') {
      lines.push(`  MD5:     ${md5(buf)}`);
      lines.push(`  SHA-1:   ${await sha('SHA-1', buf)}`);
      lines.push(`  SHA-256: ${await sha('SHA-256', buf)}`);
      lines.push(`  SHA-512: ${await sha('SHA-512', buf)}`);
    } else if (algo === 'MD5') {
      lines.push(`  MD5: ${md5(buf)}`);
    } else {
      lines.push(`  ${algo}: ${await sha(algo as AlgorithmIdentifier, buf)}`);
    }
    lines.push('');
    onProgress((i + 1) * step);
  }

  const text = lines.join('\n').trim();
  const encoder = new TextEncoder();
  const buffer = encoder.encode(text).buffer as ArrayBuffer;
  const outName = buffers.length === 1 ? `${fileNames[0]}.hash.txt` : 'file_hashes.txt';
  return { buffer, filename: outName, mime: 'text/plain' };
}

/* ============================================================
   Text to PDF
   Renders plain text files as PDF pages using pdf-lib.
   Word-wraps lines and handles page breaks.
   ============================================================ */

const PAGE_SIZES: Record<string, [number, number]> = {
  a4: [595.28, 841.89],
  letter: [612, 792],
  a3: [841.89, 1190.55],
};

/** Replaces each tab with spaces up to the next multiple of four columns. */
function expandTabs(line: string): string {
  let out = '';
  for (const ch of line) out += ch === '\t' ? ' '.repeat(4 - (out.length % 4)) : ch;
  return out;
}

async function textToPdf(
  buffers: ArrayBuffer[],
  fileNames: string[],
  options: Record<string, unknown>,
  onProgress: ProgressFn
): Promise<ProcessResult> {
  const pageSizeKey = String(options.pageSize || 'a4');
  const [pageW, pageH] = PAGE_SIZES[pageSizeKey] ?? PAGE_SIZES.a4;
  const fontSize = Math.max(6, Math.min(36, Number(options.fontSize) || 11));
  const marginMm = Math.max(5, Math.min(50, Number(options.marginMm) || 20));
  const lineHeightMul = Math.max(1, Number(options.lineHeight) || 1.5);

  const MM_TO_PT = 2.8346;
  const margin = marginMm * MM_TO_PT;
  const lineH = fontSize * lineHeightMul;
  const usableW = pageW - margin * 2;

  // Read source text. Windows line endings and tabs would otherwise reach the
  // font as characters it has no glyph for.
  const decoder = new TextDecoder('utf-8', { fatal: false });
  const rawText = decoder.decode(buffers[0]).replace(/\r\n?/g, '\n');

  onProgress(10);

  // The standard PDF fonts only cover Latin-1 and throw on anything else (ş, ğ, Ω, Ж), so
  // embed a monospaced Unicode font: a 108 KB subset with Latin and Latin Extended (Turkish,
  // Polish, Czech...), Greek, Cyrillic, currency, arrows, maths and box drawing. It is a plain
  // TTF because fontkit's subsetter fails on WOFF2.
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const fontBytes = await (await fetch(monoFontUrl)).arrayBuffer();
  const font = await doc.embedFont(fontBytes, { subset: true });
  const supported = new Set(font.getCharacterSet());

  // Characters the font has no glyph for (CJK, emoji) print as "?" rather than failing the file.
  const printable = (line: string) =>
    Array.from(expandTabs(line), (ch) => (supported.has(ch.codePointAt(0)!) ? ch : '?')).join('');

  // Measure character width at given size (monospace: all chars same width)
  const charW = font.widthOfTextAtSize('M', fontSize);
  const charsPerLine = Math.max(1, Math.floor(usableW / charW));

  // Word-wrap: split long lines, keep short ones
  const wrappedLines: string[] = [];
  for (const rawLine of rawText.split('\n').map(printable)) {
    if (rawLine.length === 0) {
      wrappedLines.push('');
      continue;
    }
    let remaining = rawLine;
    while (remaining.length > charsPerLine) {
      // Try to break at last space within limit
      const chunk = remaining.slice(0, charsPerLine);
      const lastSpace = chunk.lastIndexOf(' ');
      const breakAt = lastSpace > 0 ? lastSpace + 1 : charsPerLine;
      wrappedLines.push(remaining.slice(0, breakAt));
      remaining = remaining.slice(breakAt);
    }
    wrappedLines.push(remaining);
  }

  onProgress(40);

  // Layout lines onto pages
  let page = doc.addPage([pageW, pageH]);
  let y = pageH - margin - fontSize;

  for (const line of wrappedLines) {
    if (y < margin) {
      page = doc.addPage([pageW, pageH]);
      y = pageH - margin - fontSize;
    }
    if (line.length > 0) {
      page.drawText(line, {
        x: margin,
        y,
        size: fontSize,
        font,
        color: rgb(0, 0, 0),
      });
    }
    y -= lineH;
  }

  onProgress(85);

  const pdfBytes = await doc.save();
  const baseName = fileNames[0].replace(/\.[^.]+$/, '');
  return {
    buffer: pdfBytes.buffer as ArrayBuffer,
    filename: `${baseName}.pdf`,
    mime: 'application/pdf',
  };
}

/* ============================================================
   Favicon Generator
   Resizes a source image to multiple standard sizes using
   OffscreenCanvas. Outputs a ZIP with all PNGs/WebPs plus
   a minimal HTML <link> snippet.
   ============================================================ */

const SIZE_SETS: Record<string, number[]> = {
  standard: [16, 32, 48, 64, 128, 180, 192, 512],
  minimal: [16, 32, 192, 512],
  apple: [57, 60, 72, 76, 114, 120, 144, 152, 180],
};

async function faviconGenerator(
  buffers: ArrayBuffer[],
  fileNames: string[],
  fileMimes: string[],
  options: Record<string, unknown>,
  onProgress: ProgressFn
): Promise<ProcessResult> {
  const fmt = String(options.format || 'png') === 'webp' ? 'image/webp' : 'image/png';
  const ext = fmt === 'image/webp' ? 'webp' : 'png';
  const sizeSet = String(options.includeSizes || 'standard');
  const sizes = SIZE_SETS[sizeSet] ?? SIZE_SETS.standard;
  // 'contain' pads a non-square source with transparency; 'cover' crops it to fill the square.
  // Either way the picture keeps its proportions: it used to be stretched to a square.
  const cover = String(options.fit || 'contain') === 'cover';

  // Load source image as ImageBitmap
  const mime = fileMimes[0] || 'image/png';
  const srcBlob = new Blob([buffers[0]], { type: mime });
  const bitmap = await createImageBitmap(srcBlob);
  onProgress(15);

  const zip = new JSZip();
  const linkTags: string[] = [];
  const step = 70 / sizes.length;

  for (let i = 0; i < sizes.length; i++) {
    const size = sizes[i];
    const canvas = new OffscreenCanvas(size, size);
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    const ratio = cover
      ? Math.max(size / bitmap.width, size / bitmap.height)
      : Math.min(size / bitmap.width, size / bitmap.height);
    const dw = bitmap.width * ratio;
    const dh = bitmap.height * ratio;
    ctx.drawImage(bitmap, (size - dw) / 2, (size - dh) / 2, dw, dh);
    const blob = await canvas.convertToBlob({ type: fmt, quality: 0.95 });
    const buf = await blob.arrayBuffer();

    const fileName = `favicon-${size}x${size}.${ext}`;
    zip.file(fileName, buf);

    // Generate appropriate <link> tags
    if (size === 16 || size === 32 || size === 48) {
      linkTags.push(
        `<link rel="icon" type="image/${ext}" sizes="${size}x${size}" href="${fileName}">`
      );
    } else if (size === 180) {
      linkTags.push(`<link rel="apple-touch-icon" sizes="${size}x${size}" href="${fileName}">`);
    } else if (size === 192 || size === 512) {
      linkTags.push(`<!-- PWA manifest icon: ${size}x${size} → add to manifest.json -->`);
    } else {
      linkTags.push(`<link rel="apple-touch-icon" sizes="${size}x${size}" href="${fileName}">`);
    }

    onProgress(15 + (i + 1) * step);
  }

  bitmap.close();

  // Add a README with the HTML snippet
  const baseName = fileNames[0].replace(/\.[^.]+$/, '');
  const readme = [
    `# Favicon Set — generated from ${fileNames[0]}`,
    '',
    'Add these tags to your <head>:',
    '',
    ...linkTags,
    '',
    'For PWA support, also add the 192×192 and 512×512 icons to your manifest.json.',
  ].join('\n');
  zip.file('README.md', readme);

  onProgress(95);
  const zipBuf = await zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' });
  return { buffer: zipBuf, filename: `${baseName}_favicons.zip`, mime: 'application/zip' };
}
