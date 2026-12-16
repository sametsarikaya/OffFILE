import JSZip from 'jszip';
import { generateQR } from './qr-generator';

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
    case 'image-to-base64':
      return imageToBase64(buffers, fileNames, fileMimes, options, onProgress);
    case 'qr-code':
      return qrCode(options, onProgress);
    case 'file-hash':
      return fileHash(buffers, fileNames, options, onProgress);
    case 'favicon-generator':
      return faviconGenerator(buffers, fileNames, fileMimes, options, onProgress);
    default:
      throw new Error(`Unknown convert tool: ${toolId}`);
  }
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
