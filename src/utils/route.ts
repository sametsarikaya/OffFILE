/** Addresses of the app: `/` (with `?q=` for search), `/universal` and `/<tool-id>`. */

export type Route =
  { page: 'home'; query: string } | { page: 'universal' } | { page: 'tool'; id: string };

/** Fired on every page change, before the new page renders. */
export const ROUTE_CHANGE = 'routechange';

const BASE = import.meta.env.BASE_URL;

export const UNIVERSAL_PATH = `${BASE}universal`;

export function toolPath(id: string): string {
  return BASE + id;
}

export function homePath(query = ''): string {
  const trimmed = query.trim();
  return trimmed ? `${BASE}?q=${encodeURIComponent(trimmed)}` : BASE;
}

export function parseRoute(url: Pick<URL, 'pathname' | 'search'>): Route {
  const name = url.pathname.slice(BASE.length).replace(/\/$/, '');
  if (!name)
    return { page: 'home', query: (new URLSearchParams(url.search).get('q') ?? '').trim() };
  return name === 'universal' ? { page: 'universal' } : { page: 'tool', id: name };
}

/** The address that replaced an old `#/tool/<id>` link, or null when the hash is not one of ours. */
export function legacyPath(hash: string): string | null {
  if (!hash.startsWith('#/')) return null;
  const { pathname, search } = new URL(hash.slice(1), 'http://localhost');
  if (pathname === '/') return homePath(new URLSearchParams(search).get('q') ?? '');
  return BASE + pathname.replace(/^\/(tool\/)?/, '');
}

export function navigate(path: string, { replace = false } = {}): void {
  if (path !== window.location.pathname + window.location.search) {
    window.history[replace ? 'replaceState' : 'pushState'](null, '', path);
  }
  window.dispatchEvent(new Event(ROUTE_CHANGE));
}

/** Typing in the navbar search away from the home page: one history entry, however many keys. */
export function searchFromPage(query: string): void {
  navigate(homePath(query), { replace: parseRoute(window.location).page === 'home' });
}
