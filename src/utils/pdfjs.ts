import type * as Pdfjs from 'pdfjs-dist';

/** pdf.js is large, so it loads with the first PDF that needs a page preview. */
export async function loadPdfjs(): Promise<typeof Pdfjs> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url
  ).href;
  return pdfjs;
}
