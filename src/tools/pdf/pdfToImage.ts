import { createEngineTool } from '../engine/engineTool';

export default createEngineTool({
  id: 'pdf-to-image',
  title: 'PDF to Image',
  description:
    'Render PDF pages to PNG, JPEG, WebP and other image formats. Pick resolution and pages.',
  icon: `<svg viewBox="0 0 24 24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <rect x="2" y="3" width="9" height="13" rx="1"/>
    <line x1="11" y1="9" x2="13" y2="9"/>
    <polyline points="12 7 14 9 12 11"/>
    <rect x="14" y="5" width="8" height="11" rx="1"/>
    <circle cx="17" cy="9" r="1"/>
    <path d="M14 16l2.5-3 2 2 2-2.5 1.5 3.5"/>
  </svg>`,
  color: '#6A1B9A',
  category: 'convert',
  inputs: [],
  extraInputExts: ['pdf'],
  targets: ['image'],
  defaultTarget: 'png',
});
