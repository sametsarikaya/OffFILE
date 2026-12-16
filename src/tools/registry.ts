import type { Tool } from '../types';

// PDF Tools
import mergePdf        from './pdf/mergePdf';
import splitPdf        from './pdf/splitPdf';
import extractPagesPdf from './pdf/extractPagesPdf';
import removePdfPages  from './pdf/removePdfPages';
import rotatePdf       from './pdf/rotatePdf';
import watermarkPdf    from './pdf/watermarkPdf';
import pageNumbersPdf  from './pdf/pageNumbersPdf';
import compressPdf     from './pdf/compressPdf';
import pdfMetadata     from './pdf/pdfMetadata';
import pdfReorderPages from './pdf/pdfReorderPages';
import pdfAddBlank     from './pdf/pdfAddBlank';
import pdfResizePage   from './pdf/pdfResizePage';
import pdfUnlock       from './pdf/pdfUnlock';

// Image Tools
import imageConvert   from './image/imageConvert';
import imageCompress  from './image/imageCompress';
import imageResize    from './image/imageResize';
import imageRotate    from './image/imageRotate';
import imageFlip      from './image/imageFlip';
import imageWatermark from './image/imageWatermark';
import imageFilters   from './image/imageFilters';
import imageGrayscale from './image/imageGrayscale';
import imageAddBg     from './image/imageAddBg';
import imageMerge     from './image/imageMerge';
import stripMetadata  from './image/stripMetadata';
import colorPalette   from './image/colorPalette';
import imageCrop      from './image/imageCrop';
import imageCollage   from './image/imageCollage';

// Convert Tools
import pdfToImage    from './pdf/pdfToImage';
import pdfToText     from './pdf/pdfToText';
import imageToPdf    from './image/imageToPdf';
import imageToBase64 from './image/imageToBase64';
import svgToPng      from './convert/svgToPng';
import createZip     from './convert/createZip';
import extractZip    from './convert/extractZip';
import qrCode        from './convert/qrCode';
import fileHash      from './convert/fileHash';
import textToPdf     from './convert/textToPdf';
import faviconGenerator from './convert/faviconGenerator';
import { audioConvert, videoConvert, documentConvert, fontConvert, modelConvert, dataConvert, subtitleConvert, geoConvert } from './engine/categoryTools';

const tools: Tool[] = [
  // PDF
  mergePdf,
  splitPdf,
  extractPagesPdf,
  removePdfPages,
  rotatePdf,
  watermarkPdf,
  pageNumbersPdf,
  compressPdf,
  pdfMetadata,
  pdfReorderPages,
  pdfAddBlank,
  pdfResizePage,
  pdfUnlock,
  // Image
  imageConvert,
  imageCompress,
  imageResize,
  imageRotate,
  imageFlip,
  imageWatermark,
  imageFilters,
  imageGrayscale,
  imageAddBg,
  imageMerge,
  stripMetadata,
  colorPalette,
  imageCrop,
  imageCollage,
  // Convert
  pdfToImage,
  pdfToText,
  imageToPdf,
  imageToBase64,
  svgToPng,
  createZip,
  extractZip,
  qrCode,
  fileHash,
  textToPdf,
  faviconGenerator,
  audioConvert,
  videoConvert,
  documentConvert,
  fontConvert,
  modelConvert,
  dataConvert,
  subtitleConvert,
  geoConvert,
];

export function getAllTools(): Tool[] { return tools; }

export function getToolById(id: string): Tool | undefined {
  return tools.find((t) => t.id === id);
}

export function getToolsByCategory(category: Tool['category']): Tool[] {
  return tools.filter((t) => t.category === category);
}

export const categories: { id: Tool['category']; label: string; short: string }[] = [
  { id: 'pdf',     label: 'PDF Tools',     short: 'PDF'     },
  { id: 'image',   label: 'Image Tools',   short: 'IMAGE'   },
  { id: 'convert', label: 'Convert Tools', short: 'CONVERT' },
];
