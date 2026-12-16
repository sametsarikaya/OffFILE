import type { ToolResult } from '../../types';

/**
 * Bridge to the conversion engines in public/engines.
 * Each engine runs in its own worker and fetches its wasm on first use, so the
 * engines are driven from the main thread rather than the shared tool worker.
 */

export interface EngineOption {
  id: string;
  label: string;
  type: 'select' | 'range' | 'toggle' | 'text';
  default: string | number | boolean;
  choices?: [string, string][];
  min?: number;
  max?: number;
  when?: string[];
}

export interface Route {
  to: string;
  steps: { engine: string; from: string; to: string }[];
  cost: number;
}

export interface OutFile {
  name: string;
  bytes: Uint8Array;
  format: string;
}

interface Core {
  detect(bytes: Uint8Array, name: string): { format: string | null };
  targetsFor(format: string): Route[];
  optionsFor(route: Route): EngineOption[];
  convert(
    input: { name: string; bytes: Uint8Array; format: string },
    route: Route,
    options: Record<string, unknown>,
    hooks: {
      progress?: (f: number | null) => void;
      asset?: (loaded: number, total: number) => void;
    },
    signal?: AbortSignal
  ): Promise<{ files: OutFile[]; notes: string[] }>;
  formats: Record<string, { name: string; family: string; mime: string; ext: string[] }>;
  zipFiles(files: { name: string; bytes: Uint8Array }[]): Uint8Array;
  unzipSync(bytes: Uint8Array): Record<string, Uint8Array>;
}

let corePromise: Promise<Core> | null = null;
export function loadCore(): Promise<Core> {
  corePromise ??= import(
    /* @vite-ignore */ new URL(`${import.meta.env.BASE_URL}engines/core.js`, document.baseURI).href
  )
    .then((m) => m.default as Core)
    .catch((e) => {
      corePromise = null;
      throw e;
    });
  return corePromise;
}

let controller: AbortController | null = null;
export function cancelEngine(): void {
  controller?.abort();
  controller = null;
}

/** One conversion at a time: stopping one shuts its converter down, which would strand another one using it. */
let line: Promise<unknown> = Promise.resolve();
export function solo<T>(fn: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  const r = line.then(() => {
    if (signal?.aborted) throw new Error('Cancelled');
    return fn();
  });
  line = r.catch(() => undefined);
  return r;
}

export const HEAVY = new Set(['ffmpeg', 'magick']);

export const readBytes = async (f: File): Promise<Uint8Array> =>
  new Uint8Array(await f.arrayBuffer());

export const mimeOf = (core: Core, format: string): string =>
  core.formats[format]?.mime ?? 'application/octet-stream';

/** Convert every file to `to`; returns all produced files. */
export async function convertFiles(
  files: File[],
  to: string,
  options: Record<string, unknown>,
  onProgress: (percent: number) => void
): Promise<OutFile[]> {
  const core = await loadCore();
  controller = new AbortController();
  const { signal } = controller;
  const out: OutFile[] = [];

  for (let i = 0; i < files.length; i++) {
    const bytes = await readBytes(files[i]);
    const { format } = core.detect(bytes, files[i].name);
    if (!format) throw new Error(`Unrecognised file type: ${files[i].name}`);
    const route = core.targetsFor(format).find((r) => r.to === to);
    if (!route) {
      throw new Error(
        `${files[i].name}: cannot convert ${core.formats[format]?.name ?? format} to ${to.toUpperCase()}.`
      );
    }
    const res = await solo(
      () =>
        core.convert(
          { name: files[i].name, bytes, format },
          route,
          options,
          { progress: (f) => onProgress(Math.round(((i + (f ?? 0)) / files.length) * 100)) },
          signal
        ),
      signal
    );
    out.push(...res.files);
  }
  return out;
}

/** One file stays a file; several become a zip. */
export async function packResult(out: OutFile[], zipName = 'converted.zip'): Promise<ToolResult> {
  const core = await loadCore();
  if (out.length === 1) {
    const f = out[0];
    return {
      blob: new Blob([f.bytes as BlobPart], { type: mimeOf(core, f.format) }),
      filename: f.name,
    };
  }
  const seen = new Set<string>();
  const unique = out.map((f) => {
    let name = f.name;
    for (let n = 2; seen.has(name.toLowerCase()); n++)
      name = f.name.replace(/(\.[^.]+)?$/, `-${n}$1`);
    seen.add(name.toLowerCase());
    return { name, bytes: f.bytes };
  });
  return {
    blob: new Blob([core.zipFiles(unique) as BlobPart], { type: 'application/zip' }),
    filename: zipName,
  };
}
