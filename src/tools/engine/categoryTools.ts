import { createEngineTool, svg } from './engineTool';

export const audioConvert = createEngineTool({
  id: 'audio-convert',
  title: 'Convert Audio',
  description:
    'Convert audio between MP3, WAV, FLAC, OGG, Opus, AAC, M4A and 50 more formats. Extract audio from video too.',
  icon: svg(
    '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>'
  ),
  color: '#E91E63',
  inputs: ['audio', 'video'],
  targets: ['audio'],
  defaultTarget: 'mp3',
});

export const videoConvert = createEngineTool({
  id: 'video-convert',
  title: 'Convert Video',
  description:
    'Convert video between MP4, WebM, MKV, MOV, AVI and more. Make GIFs or pull out audio.',
  icon: svg(
    '<rect x="2" y="5" width="14" height="14" rx="2"/><polygon points="22 7 16 12 22 17 22 7"/>'
  ),
  color: '#7C4DFF',
  inputs: ['video'],
  targets: ['video', 'audio', { formats: ['gif'] }],
  defaultTarget: 'mp4',
});

export const documentConvert = createEngineTool({
  id: 'document-convert',
  title: 'Convert Document',
  description:
    'Convert documents, spreadsheets and slides between DOCX, ODT, PDF, HTML, Markdown, EPUB, XLSX, CSV, PPTX and more.',
  icon: svg(
    '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="14" y2="17"/>'
  ),
  color: '#1E88E5',
  inputs: ['document'],
  targets: ['document'],
  defaultTarget: 'pdf',
});

export const fontConvert = createEngineTool({
  id: 'font-convert',
  title: 'Convert Font',
  description: 'Convert fonts between TTF, OTF, WOFF and WOFF2 for desktop and web use.',
  icon: svg(
    '<polyline points="4 7 4 4 20 4 20 7"/><line x1="9" y1="20" x2="15" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/>'
  ),
  color: '#00897B',
  inputs: ['font'],
  targets: ['font'],
  defaultTarget: 'woff2',
});

export const modelConvert = createEngineTool({
  id: 'model-convert',
  title: 'Convert 3D / CAD',
  description:
    'Convert 3D models and CAD files between GLB, glTF, OBJ, STL, PLY, STEP, IGES and more.',
  icon: svg(
    '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/>'
  ),
  color: '#F4511E',
  inputs: ['model'],
  targets: ['model'],
  defaultTarget: 'glb',
});

export const dataConvert = createEngineTool({
  id: 'data-convert',
  title: 'Convert Data',
  description:
    'Convert data files between JSON, YAML, XML, TOML, INI, MessagePack, CBOR, BSON and more.',
  icon: svg(
    '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/>'
  ),
  color: '#3949AB',
  inputs: ['data'],
  targets: ['data'],
  defaultTarget: 'json',
});

export const subtitleConvert = createEngineTool({
  id: 'subtitle-convert',
  title: 'Convert Subtitles',
  description: 'Convert subtitles between SRT, WebVTT, ASS, SSA, SBV, TTML, LRC and more.',
  icon: svg(
    '<rect x="2" y="4" width="20" height="16" rx="2"/><line x1="6" y1="12" x2="10" y2="12"/><line x1="13" y1="12" x2="18" y2="12"/><line x1="6" y1="16" x2="14" y2="16"/>'
  ),
  color: '#8E24AA',
  inputs: ['subs'],
  targets: ['subs'],
  defaultTarget: 'srt',
});

export const geoConvert = createEngineTool({
  id: 'geo-convert',
  title: 'Convert Map Data',
  description:
    'Convert map and GPS data between GeoJSON, KML, KMZ, GPX, Shapefile, GeoPackage and more.',
  icon: svg(
    '<polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/><line x1="8" y1="2" x2="8" y2="18"/><line x1="16" y1="6" x2="16" y2="22"/>'
  ),
  color: '#43A047',
  inputs: ['geo'],
  targets: ['geo'],
  defaultTarget: 'geojson',
});
