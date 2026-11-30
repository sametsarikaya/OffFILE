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
