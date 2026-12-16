import type { Tool, ToolResult } from '../../types';
import { loadCore, readBytes } from '../engine/engine';

const FORMATS = ['zip', 'tar', 'tgz', 'tbz2', 'txz', '7z'];

const createZip: Tool = {
  id: 'create-zip',
  title: 'Create Archive',
  description:
    'Bundle files into a ZIP, TAR, TAR.GZ, TAR.XZ or 7z archive. Everything is compressed locally.',
  icon: `<svg viewBox="0 0 24 24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
    <polyline points="17 8 12 3 7 8"/>
    <line x1="12" y1="3" x2="12" y2="15"/>
    <rect x="9" y="12" width="6" height="4" rx="1"/>
  </svg>`,
  color: '#FFA726',
  category: 'convert',
  acceptedTypes: '*',
  multiple: true,
  options: [
    {
      id: 'format',
      label: 'Archive format',
      type: 'select',
      options: FORMATS.map((f) => ({
        value: f,
        label:
          f === 'tgz'
            ? 'TAR.GZ'
            : f === 'tbz2'
              ? 'TAR.BZ2'
              : f === 'txz'
                ? 'TAR.XZ'
                : f.toUpperCase(),
      })),
      defaultValue: 'zip',
    },
  ],
  async process(files, options, onProgress): Promise<ToolResult> {
    const core = await loadCore();
    const entries = [];
    for (let i = 0; i < files.length; i++) {
      entries.push({ name: files[i].name, bytes: await readBytes(files[i]) });
      onProgress(Math.round(((i + 1) / files.length) * (files.length ? 40 : 1)));
    }
    const zipBytes = core.zipFiles(entries);
    const to = String(options.format ?? 'zip');
    if (to === 'zip') {
      return {
        blob: new Blob([zipBytes as BlobPart], { type: 'application/zip' }),
        filename: 'archive.zip',
      };
    }
    const route = core.targetsFor('zip').find((r) => r.to === to);
    if (!route) throw new Error(`Cannot create ${to} archives.`);
    const res = await core.convert(
      { name: 'archive.zip', bytes: zipBytes, format: 'zip' },
      route,
      {},
      { progress: (f) => onProgress(40 + Math.round((f ?? 0) * 60)) }
    );
    const f = res.files[0];
    return {
      blob: new Blob([f.bytes as BlobPart], {
        type: core.formats[f.format]?.mime ?? 'application/octet-stream',
      }),
      filename: f.name,
    };
  },
};

export default createZip;
