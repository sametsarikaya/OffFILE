import { createEngineTool } from '../engine/engineTool';
import { packResult } from '../engine/engine';

/** Each image becomes a one-page PDF through the engine; the pages are then joined. */
export default createEngineTool({
  id: 'image-to-pdf',
  title: 'Image to PDF',
  description:
    'Combine your images (PNG, JPEG, WebP, HEIC, TIFF, AVIF and more) into a single PDF document.',
  icon: `<svg viewBox="0 0 24 24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <rect x="2" y="3" width="10" height="12" rx="1"/>
    <circle cx="5.5" cy="6.5" r="1.5"/>
    <path d="M2 15l3.5-3.5 3 3 3-3"/>
    <line x1="12" y1="9" x2="14" y2="9"/>
    <polyline points="13 7 15 9 13 11"/>
    <path d="M17 2h3a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1h-8a1 1 0 0 1-1-1V11"/>
  </svg>`,
  color: '#D84315',
  category: 'convert',
  inputs: ['image'],
  targets: [{ formats: ['pdf'] }],
  defaultTarget: 'pdf',
  async pack(out) {
    if (out.length === 1) return packResult(out);
    const { PDFDocument } = await import('pdf-lib');
    const merged = await PDFDocument.create();
    for (const f of out) {
      const doc = await PDFDocument.load(f.bytes);
      (await merged.copyPages(doc, doc.getPageIndices())).forEach((pg) => merged.addPage(pg));
    }
    const bytes = await merged.save();
    return {
      blob: new Blob([bytes as BlobPart], { type: 'application/pdf' }),
      filename: 'images.pdf',
    };
  },
});
