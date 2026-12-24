import type { Tool } from '../types';
import { GROUP_FORMATS, type FormatGroup } from '../tools/engine/groups';

const IGNORED = new Set('a an the to into from and of in as my file files online free'.split(' '));

/** What people type, and the words the tools use for it. */
const SYNONYMS: Record<string, string[]> = {
  word: ['docx', 'document'],
  excel: ['xlsx', 'spreadsheet'],
  powerpoint: ['pptx', 'slides'],
  photo: ['image'],
  photos: ['image'],
  picture: ['image'],
  pictures: ['image'],
  pic: ['image'],
  music: ['audio'],
  song: ['audio'],
  movie: ['video'],
  ebook: ['epub'],
  shrink: ['compress'],
  reduce: ['compress'],
  smaller: ['compress'],
  optimize: ['compress'],
  join: ['merge'],
  combine: ['merge'],
  unzip: ['extract archive'],
  delete: ['remove'],
  cut: ['crop', 'split'],
  trim: ['crop'],
  password: ['unlock'],
  exif: ['metadata'],
  checksum: ['hash'],
};

/** The word each group's tools have in their texts. */
const GROUP_WORD: Record<FormatGroup, string> = {
  image: 'image',
  audio: 'audio',
  video: 'video',
  document: 'document',
  font: 'font',
  model: '3d',
  data: 'data',
  geo: 'map',
  subs: 'subtitle',
  archive: 'archive',
};

function alternatives(word: string): string[] {
  const id = word === 'jpeg' ? 'jpg' : word;
  // A PDF is its own subject here, not one more document.
  const groups = (Object.keys(GROUP_FORMATS) as FormatGroup[]).filter(
    (group) => id !== 'pdf' && GROUP_FORMATS[group].includes(id)
  );
  return [...(SYNONYMS[word] ?? []), ...groups.map((group) => GROUP_WORD[group])];
}

/** One or two letters match only the start of a word: "ai" is not in "contain". */
function has(text: string, word: string): boolean {
  return word.length > 2 ? text.includes(word) : ` ${text}`.includes(` ${word}`);
}

function wordScore(tool: Tool, word: string): number {
  const title = tool.title.toLowerCase();
  const description = tool.description.toLowerCase();
  const others = alternatives(word);

  if (has(title, word)) return 4;
  if (others.some((other) => has(title, other))) return 3;
  if (has(description, word) || others.some((other) => has(description, other))) return 2;

  const formats = [
    ...tool.acceptedTypes.toLowerCase().split(/[.,\s]+/),
    ...(tool.bench?.targets ?? []),
  ];
  return formats.includes(word) ? 1 : 0;
}

function accepts(tool: Tool, from: string): boolean {
  const ids = [from, ...alternatives(from)];
  const isFormat = Object.values(GROUP_FORMATS).some((list) => ids.some((id) => list.includes(id)));
  if (!isFormat) return true;
  const inputs = tool.acceptedTypes.toLowerCase().split(/[.,\s]+/);
  return ids.some((id) => inputs.includes(id));
}

/** "Image to PDF" ends in PDF. */
function endsIn(tool: Tool, to: string): boolean {
  const words = tool.title
    .toLowerCase()
    .split(' to ')
    .pop()!
    .split(/[\s/]+/);
  return [to, ...alternatives(to)].some((word) => words.includes(word));
}

function ranked(tools: Tool[], words: string[], bonus: (tool: Tool) => number = () => 0): Tool[] {
  return tools
    .map((tool) => ({ tool, scores: words.map((word) => wordScore(tool, word)) }))
    .filter(({ scores }) => !scores.includes(0))
    .map(({ tool, scores }) => ({ tool, score: scores.reduce((a, b) => a + b, bonus(tool)) }))
    .sort((a, b) => b.score - a.score)
    .map(({ tool }) => tool);
}

/** Tools that match every word of the query, best match first. */
export function searchTools(tools: Tool[], query: string): Tool[] {
  const all = query
    .toLowerCase()
    .split(/[\s,]+/)
    .filter(Boolean);
  const wanted = all.filter((word) => !IGNORED.has(word));
  const words = wanted.length > 0 ? wanted : all;
  if (words.length === 0) return [];

  // "jpg to pdf" asks for a converter, and its last word is the format to end up with.
  const conversion = all.length === 3 && words.length === 2 && ['to', 'into'].includes(all[1]);
  if (conversion) {
    const [from, to] = words;
    const converters = tools.filter((tool) => /convert|-to-/.test(tool.id) && accepts(tool, from));
    const found = ranked(converters, words, (tool) => (endsIn(tool, to) ? 3 : 0));
    if (found.length > 0) return found;
  }
  return ranked(tools, words);
}
