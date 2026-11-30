/**
 * SVG decoding for the image tools.
 *
 * createImageBitmap() cannot decode an SVG in a worker (Chrome throws "source
 * image could not be decoded"), and a worker has no <img> either. So the main
 * thread draws the SVG once, hands the worker a PNG, and everything after that
 * is the same code path as any other raster image.
 */

/** Tools that decode their input into a bitmap, and so cannot take an SVG as is. */
const SVG_RASTER_TOOLS = new Set(['svg-to-png', 'image-convert', 'favicon-generator']);

/** Longest side, in pixels, of an SVG handed to the favicon generator (its biggest icon is 512). */
const FAVICON_SOURCE_SIDE = 1024;

/** Browsers refuse canvases past this; stay well under it. */
const MAX_SIDE = 8192;

export function isSvgFile(file: File): boolean {
  return file.type === 'image/svg+xml' || /\.svg$/i.test(file.name);
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(new Error('Failed to load SVG. Make sure it is well-formed XML with an <svg> root.'));
    img.src = url;
  });
}

/**
 * Draws an SVG to a PNG File named like the original, minus the extension swap.
 * `scale` multiplies the SVG's own size; `longSide` instead fits its longest
 * side to that many pixels (used when only the aspect ratio matters).
 */
export async function rasterizeSvg(
  file: File,
  { scale = 1, longSide }: { scale?: number; longSide?: number } = {}
): Promise<File> {
  // A blob URL of type image/svg+xml keeps scripts inert: <img> never runs them.
  const url = URL.createObjectURL(new Blob([await file.arrayBuffer()], { type: 'image/svg+xml' }));
  try {
    const img = await loadImage(url);
    if (!img.naturalWidth || !img.naturalHeight) {
      throw new Error(
        'SVG has no intrinsic dimensions. Add width and height (or a viewBox) to the <svg> root element.'
      );
    }
    const factor = longSide ? longSide / Math.max(img.naturalWidth, img.naturalHeight) : scale;
    const width = Math.min(MAX_SIDE, Math.max(1, Math.round(img.naturalWidth * factor)));
    const height = Math.min(MAX_SIDE, Math.max(1, Math.round(img.naturalHeight * factor)));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d')!.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('Could not render the SVG.');
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.png', { type: 'image/png' });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Swaps every SVG in `files` for a PNG when the tool cannot decode SVG itself. */
export function prepareFiles(
  toolId: string,
  files: File[],
  options: Record<string, unknown>
): Promise<File[]> {
  if (!SVG_RASTER_TOOLS.has(toolId)) return Promise.resolve(files);

  const rasterOptions =
    toolId === 'svg-to-png'
      ? { scale: Math.max(1, Math.min(4, Number(options.scale) || 2)) }
      : toolId === 'favicon-generator'
        ? { longSide: FAVICON_SOURCE_SIDE }
        : {};

  return Promise.all(files.map((f) => (isSvgFile(f) ? rasterizeSvg(f, rasterOptions) : f)));
}
