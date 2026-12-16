import type { Tool, ToolResult } from '../../types';
import { GROUP_EXTS, GROUP_FORMATS, type FormatGroup } from './groups';
import type { OutFile } from './engine';

export interface EngineToolSpec {
  id: string;
  title: string;
  description: string;
  icon: string;
  color: string;
  category?: Tool['category'];
  /** Groups whose file types this tool accepts. */
  inputs: FormatGroup[];
  /** Groups the user may convert to (or explicit format ids). */
  targets: (FormatGroup | { formats: string[] })[];
  extraInputExts?: string[];
  defaultTarget?: string;
  /** Turn the produced files into the final result (default: file, or zip when several). */
  pack?: (out: OutFile[], options: Record<string, unknown>) => Promise<ToolResult>;
}

export const svg = (body: string) =>
  `<svg viewBox="0 0 24 24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

/** Declarative tool: the page itself is the shared converter bench (see components/bench.ts). */
export function createEngineTool(spec: EngineToolSpec): Tool {
  const inputs = [
    ...new Set([...spec.inputs.flatMap((g) => GROUP_EXTS[g]), ...(spec.extraInputExts ?? [])]),
  ];
  const targets = [
    ...new Set(spec.targets.flatMap((t) => (typeof t === 'string' ? GROUP_FORMATS[t] : t.formats))),
  ];
  return {
    id: spec.id,
    title: spec.title,
    description: spec.description,
    icon: spec.icon,
    color: spec.color,
    category: spec.category ?? 'convert',
    acceptedTypes: inputs.map((e) => `.${e}`).join(','),
    multiple: true,
    maxWarnBytes: 500 * 1024 * 1024,
    bench: { inputs, targets, defaultTarget: spec.defaultTarget, pack: spec.pack },
  };
}
