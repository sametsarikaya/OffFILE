import { getToolById } from './tools/registry';
import type { Route } from './utils/route';

export const ORIGIN = 'https://offfile.sametsarikaya.com';

export interface PageMeta {
  title: string;
  description: string;
  /** Path on the live site, without a trailing slash. */
  path: string;
}

/** Head texts of one page. Used in the app and, at build time, for the HTML file of every address. */
export function pageMeta(route: Route): PageMeta {
  if (route.page === 'universal') {
    return {
      title: 'Convert Any File - OffFile',
      description:
        'Open any file and convert it to the formats it supports. See the result before you save it. Files stay in your browser.',
      path: '/universal',
    };
  }

  const tool = route.page === 'tool' ? getToolById(route.id) : undefined;
  if (!tool) {
    return {
      title: 'OffFile - PDF, Image and File Converter Tools',
      description:
        'Merge PDFs, edit images and convert audio, video and documents in your browser. No uploads, no accounts, no tracking.',
      path: '/',
    };
  }

  const name =
    tool.category === 'pdf' && !tool.title.includes('PDF') ? `${tool.title} (PDF)` : tool.title;
  return {
    title: `${name} - OffFile`,
    description: `${tool.description} Files stay in your browser.`,
    path: `/${tool.id}`,
  };
}

/** Puts the page's texts into index.html, which holds the home page's. */
export function htmlWithMeta(html: string, meta: PageMeta): string {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const url = ORIGIN + meta.path;
  const set = (source: string, pattern: RegExp, value: string) => {
    if (!pattern.test(source)) throw new Error(`index.html has no match for ${pattern}`);
    return source.replace(pattern, (_all, before: string, after: string) => before + value + after);
  };

  let out = set(html, /(<title>)[^<]*(<\/title>)/, esc(meta.title));
  out = set(out, /(<meta\s+name="description"\s+content=")[^"]*(")/, esc(meta.description));
  out = set(out, /(<link rel="canonical" href=")[^"]*(")/, url);
  out = set(out, /(<meta\s+property="og:title"\s+content=")[^"]*(")/, esc(meta.title));
  out = set(out, /(<meta\s+property="og:description"\s+content=")[^"]*(")/, esc(meta.description));
  return set(out, /(<meta\s+property="og:url"\s+content=")[^"]*(")/, url);
}

export function applyMeta(meta: PageMeta): void {
  document.title = meta.title;
  document.querySelector('meta[name="description"]')?.setAttribute('content', meta.description);
  document.querySelector('link[rel="canonical"]')?.setAttribute('href', ORIGIN + meta.path);
}
