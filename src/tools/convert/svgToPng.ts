import { createEngineTool } from '../engine/engineTool';

export default createEngineTool({
  id: 'svg-to-png',
  title: 'SVG to PNG/JPG',
  description: 'Render SVG vector files to PNG, JPEG, WebP, PDF and other formats.',
  icon: `<svg viewBox="0 0 24 24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="12" cy="12" r="10"/>
    <path d="M8 12h8M12 8l4 4-4 4"/>
  </svg>`,
  color: '#FF7043',
  category: 'convert',
  inputs: [],
  extraInputExts: ['svg', 'svgz'],
  targets: ['image', { formats: ['pdf'] }],
  defaultTarget: 'png',
});
