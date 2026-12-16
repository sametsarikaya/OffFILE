import type { Tool, ToolResult } from '../../types';
import { GROUP_EXTS } from '../engine/groups';
import { convertFiles, readBytes } from '../engine/engine';

/** Any archive becomes a ZIP of its contents; the results view then lists each file for download. */
const extractZip: Tool = {
  id: 'extract-zip',
  title: 'Extract Archive',
  description: 'Open ZIP, TAR, 7z, ISO and other archives and download individual files from them.',
  icon: `<svg viewBox="0 0 24 24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
    <polyline points="7 10 12 15 17 10"/>
    <line x1="12" y1="15" x2="12" y2="3"/>
    <rect x="9" y="3" width="6" height="4" rx="1"/>
  </svg>`,
  color: '#66BB6A',
  category: 'convert',
  acceptedTypes: GROUP_EXTS.archive.map((e) => `.${e}`).join(','),
  multiple: false,
  async process(files, _options, onProgress): Promise<ToolResult> {
    const file = files[0];
    const head = await readBytes(file);
    if (head[0] === 0x50 && head[1] === 0x4b) {
      return {
        blob: new Blob([head as BlobPart], { type: 'application/zip' }),
        filename: file.name,
      };
    }
    const [zip] = await convertFiles([file], 'zip', {}, onProgress);
    return {
      blob: new Blob([zip.bytes as BlobPart], { type: 'application/zip' }),
      filename: zip.name,
    };
  },
};

export default extractZip;
