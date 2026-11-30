export class OffscreenCanvasFactory {
  constructor(_opts?: unknown) {}
  create(width: number, height: number) {
    const canvas = new OffscreenCanvas(Math.max(1, width), Math.max(1, height));
    const context = canvas.getContext('2d')!;
    return {
      canvas: canvas as unknown as HTMLCanvasElement,
      context: context as unknown as CanvasRenderingContext2D,
    };
  }
  reset(cc: { canvas: unknown }, width: number, height: number) {
    const c = cc.canvas as OffscreenCanvas;
    c.width = Math.max(1, width);
    c.height = Math.max(1, height);
  }
  destroy(cc: { canvas: unknown }) {
    const c = cc.canvas as OffscreenCanvas;
    c.width = 0;
    c.height = 0;
  }
}

export async function loadBitmap(buffer: ArrayBuffer, mime: string): Promise<ImageBitmap> {
  const blob = new Blob([buffer], { type: mime || 'image/png' });
  return createImageBitmap(blob);
}

/**
 * Encodes a canvas. JPEG has no alpha channel, so a transparent pixel is stored
 * as black unless something is painted under it first: a logo or cut-out would
 * come out on a black background. Flatten onto white for JPEG, as every image
 * editor does; PNG and WebP keep their transparency.
 */
export async function canvasToBlob(
  canvas: OffscreenCanvas,
  mime: string,
  quality?: number
): Promise<Blob> {
  if (mime !== 'image/jpeg') return canvas.convertToBlob({ type: mime, quality });

  const flat = new OffscreenCanvas(canvas.width, canvas.height);
  const ctx = flat.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, flat.width, flat.height);
  ctx.drawImage(canvas, 0, 0);
  return flat.convertToBlob({ type: mime, quality });
}

export async function bitmapToBuffer(
  bitmap: ImageBitmap,
  mime: string,
  quality = 0.92
): Promise<ArrayBuffer> {
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(bitmap, 0, 0);
  const blob = await canvasToBlob(canvas, mime, quality);
  return blob.arrayBuffer();
}

export function outMime(fileMime: string, forced?: string): string {
  if (forced) return forced;
  return fileMime === 'image/png' ? 'image/png' : 'image/jpeg';
}

export function outExt(mime: string): string {
  return mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
}

/**
 * Reads the EXIF orientation (1-8) of a JPEG; 1 when there is none or it is not a JPEG.
 * Anything other than 1 means the pixels are stored turned and a viewer is meant to turn
 * them back, which a PDF image object never does.
 */
export function jpegOrientation(buffer: ArrayBuffer): number {
  const view = new DataView(buffer);
  if (view.byteLength < 4 || view.getUint16(0) !== 0xffd8) return 1;

  let pos = 2;
  while (pos + 4 <= view.byteLength) {
    if (view.getUint8(pos) !== 0xff) return 1;
    const marker = view.getUint8(pos + 1);
    if (marker === 0xda || marker === 0xd9) return 1; // image data reached, no EXIF seen
    const length = view.getUint16(pos + 2);
    if (marker === 0xe1 && pos + 10 <= view.byteLength && view.getUint32(pos + 4) === 0x45786966) {
      return tiffOrientation(view, pos + 10, Math.min(view.byteLength, pos + 2 + length));
    }
    pos += 2 + length;
  }
  return 1;
}

function tiffOrientation(view: DataView, start: number, end: number): number {
  if (start + 8 > end) return 1;
  const order = view.getUint16(start);
  const little = order === 0x4949;
  if (!little && order !== 0x4d4d) return 1;

  const ifd = start + view.getUint32(start + 4, little);
  if (ifd + 2 > end) return 1;
  const entries = view.getUint16(ifd, little);
  for (let i = 0; i < entries; i++) {
    const entry = ifd + 2 + i * 12;
    if (entry + 12 > end) return 1;
    if (view.getUint16(entry, little) === 0x0112) {
      const value = view.getUint16(entry + 8, little);
      return value >= 1 && value <= 8 ? value : 1;
    }
  }
  return 1;
}
