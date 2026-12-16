import { escapeHtml } from '../utils/escapeHtml';
import { HEAVY, loadCore, readBytes, solo } from '../tools/engine/engine';

const TEXT_EXTS = new Set([
  'txt',
  'md',
  'markdown',
  'html',
  'htm',
  'csv',
  'tsv',
  'json',
  'json5',
  'ndjson',
  'yaml',
  'yml',
  'xml',
  'toml',
  'ini',
  'env',
  'properties',
  'srt',
  'vtt',
  'ass',
  'ssa',
  'sbv',
  'lrc',
  'smi',
  'ttml',
  'sub',
  'geojson',
  'kml',
  'gpx',
  'wkt',
  'gml',
  'svg',
  'css',
  'js',
  'ts',
  'log',
  'tex',
  'rst',
  'org',
  'adoc',
  'ics',
  'vcf',
  'eml',
  'obj',
  'stl',
  'ply',
  'dae',
  'gltf',
  'sql',
  'opml',
]);
const IMAGE_EXTS = new Set([
  'png',
  'jpg',
  'jpeg',
  'webp',
  'gif',
  'bmp',
  'avif',
  'ico',
  'svg',
  'apng',
]);
const FONT_EXTS = new Set(['ttf', 'otf', 'woff', 'woff2']);

const extOf = (name: string) => (name.split('.').pop() ?? '').toLowerCase();

function note(host: HTMLElement, ext: string, text: string): void {
  host.innerHTML = `<div class="preview-generic"><span class="preview-generic__ext">${escapeHtml(ext.toUpperCase() || 'FILE')}</span><p>${escapeHtml(text)}</p></div>`;
}

/** Formats the browser cannot draw: let an engine turn page 1 into a picture (or the text into HTML). */
async function viaEngine(host: HTMLElement, blob: Blob, name: string): Promise<boolean> {
  if (blob.size > 4e7) return false;
  try {
    const core = await loadCore();
    const bytes = await readBytes(new File([blob], name));
    const { format } = core.detect(bytes, name);
    if (!format) return false;
    const all = core.targetsFor(format);
    const to =
      all.find((x) => x.to === 'png' && x.steps.length === 1) ??
      all.find((x) => x.to === 'html' && x.steps.length === 1) ??
      all.find((x) => x.to === 'png' && !x.steps.some((s) => HEAVY.has(s.engine)));
    if (!to) return false;
    const r = await solo(() =>
      core.convert({ name, bytes, format }, to, { maxSide: '1280', pages: '1', scale: 1 }, {})
    );
    const o = r.files[0];
    if (to.to === 'html') {
      const f = document.createElement('iframe');
      f.className = 'preview-frame';
      f.title = `Preview of ${name}`;
      f.setAttribute('sandbox', '');
      f.srcdoc = new TextDecoder().decode(o.bytes.subarray(0, 3e6));
      host.replaceChildren(f);
    } else {
      const img = document.createElement('img');
      img.className = 'preview-media';
      img.alt = `Preview of ${name}`;
      const u = URL.createObjectURL(new Blob([o.bytes as BlobPart], { type: 'image/png' }));
      img.onload = () => URL.revokeObjectURL(u);
      img.src = u;
      host.replaceChildren(img);
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Show a real preview of a file in `host`: picture, audio, video, PDF, font
 * sample or the start of a text file. Returns a cleanup that frees the blob URL.
 */
export function renderPreview(host: HTMLElement, blob: Blob, name: string): () => void {
  const ext = extOf(name);
  host.replaceChildren();
  let url = '';
  const make = () => (url ||= URL.createObjectURL(blob));
  const cleanup = () => {
    if (url) URL.revokeObjectURL(url);
    url = '';
  };

  if (blob.type.startsWith('image/') || IMAGE_EXTS.has(ext)) {
    const img = document.createElement('img');
    img.className = 'preview-media';
    img.alt = `Preview of ${name}`;
    img.onerror = () => {
      void viaEngine(host, blob, name).then((ok) => {
        if (!ok) note(host, ext, 'This image cannot be shown in the browser.');
      });
    };
    img.src = make();
    host.appendChild(img);
  } else if (
    blob.type.startsWith('audio/') ||
    ['mp3', 'wav', 'ogg', 'opus', 'flac', 'm4a', 'aac', 'weba'].includes(ext)
  ) {
    const a = document.createElement('audio');
    a.className = 'preview-audio';
    a.controls = true;
    a.src = make();
    host.appendChild(a);
  } else if (blob.type.startsWith('video/') || ['mp4', 'webm', 'mov', 'mkv', 'ogv'].includes(ext)) {
    const v = document.createElement('video');
    v.className = 'preview-media';
    v.controls = true;
    v.src = make();
    v.onerror = () =>
      note(
        host,
        ext,
        'This video codec cannot be played in the browser. The engine can still convert it.'
      );
    host.appendChild(v);
  } else if (FONT_EXTS.has(ext)) {
    const family = `pv${Date.now()}${Math.floor(Math.random() * 1e4)}`;
    void blob.arrayBuffer().then(async (buf) => {
      try {
        const face = new FontFace(family, buf);
        await face.load();
        document.fonts.add(face);
        host.innerHTML = `<div class="preview-font" style="font-family:'${family}'"><div class="preview-font__big">Aa Bb Cc 123</div><div>The quick brown fox jumps over the lazy dog.</div></div>`;
      } catch {
        note(host, ext, 'This font cannot be shown in the browser.');
      }
    });
  } else if (
    TEXT_EXTS.has(ext) ||
    blob.type.startsWith('text/') ||
    blob.type.includes('json') ||
    /(^|\/)xml$|\+xml$/.test(blob.type)
  ) {
    void blob
      .slice(0, 24000)
      .text()
      .then((t) => {
        const pre = document.createElement('pre');
        pre.className = 'preview-text';
        pre.textContent = t + (blob.size > 24000 ? '\n…' : '');
        host.replaceChildren(pre);
      });
  } else {
    host.innerHTML = '<div class="preview-generic"><p>Preparing preview…</p></div>';
    void viaEngine(host, blob, name).then((ok) => {
      if (!ok) note(host, ext, 'No inline preview for this file type.');
    });
  }
  return cleanup;
}
