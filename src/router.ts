import { renderHome } from './pages/home';
import { renderToolPage } from './pages/toolPage';
import { renderUniversalPage } from './pages/universalPage';
import { releaseActiveSession } from './pages/toolSession';
import { focusHeading } from './utils/a11y';
import { getToolById } from './tools/registry';
import { applyMeta, pageMeta } from './seo';
import { ROUTE_CHANGE, homePath, legacyPath, navigate, parseRoute } from './utils/route';

const app = document.getElementById('app')!;

/** Matches the CSS route-exit transition; the new page renders once it is done. */
const ROUTE_TRANSITION_MS = 110;

let hasRenderedRoute = false;
let transitionTimer: number | undefined;
let address = '';

export function initRouter(): void {
  window.addEventListener(ROUTE_CHANGE, handleRoute);
  window.addEventListener('popstate', () => {
    // Also fires for in-page links such as the skip link; those stay on the same page.
    if (currentAddress() !== address) window.dispatchEvent(new Event(ROUTE_CHANGE));
  });
  window.addEventListener('hashchange', openLegacyLink);
  document.addEventListener('click', openLinkInApp);

  // Links from before the tools had their own addresses: #/tool/merge-pdf
  const moved = legacyPath(window.location.hash);
  if (moved) window.history.replaceState(null, '', moved);
  handleRoute();
}

const currentAddress = () => window.location.pathname + window.location.search;

function openLegacyLink(): void {
  const moved = legacyPath(window.location.hash);
  if (moved) navigate(moved, { replace: true });
}

/** Links between the app's own pages switch the page without a reload. */
function openLinkInApp(e: MouseEvent): void {
  if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) {
    return;
  }
  const link = (e.target as Element).closest<HTMLAnchorElement>('a[href]');
  if (!link || link.target || link.hasAttribute('download') || link.hash) return;
  if (link.origin !== window.location.origin || !isPage(link)) return;
  e.preventDefault();
  if (link.pathname + link.search !== currentAddress()) navigate(link.pathname + link.search);
}

function isPage(url: Pick<URL, 'pathname' | 'search'>): boolean {
  const route = parseRoute(url);
  return route.page !== 'tool' || getToolById(route.id) !== undefined;
}

function handleRoute(): void {
  // Blob URLs from a previous download would otherwise outlive their page.
  releaseActiveSession();

  if (!isPage(window.location)) window.history.replaceState(null, '', homePath());
  const isNewAddress = address !== '' && address !== currentAddress();
  address = currentAddress();
  if (isNewAddress) window.scrollTo({ top: 0, behavior: 'instant' });

  if (!hasRenderedRoute || prefersReducedMotion()) {
    app.classList.remove('route-exit');
    app.classList.add('route-enter');
    renderRoute();
    hasRenderedRoute = true;
    return;
  }

  if (transitionTimer) window.clearTimeout(transitionTimer);

  app.classList.remove('route-enter');
  app.classList.add('route-exit');

  transitionTimer = window.setTimeout(() => {
    renderRoute();
    app.classList.remove('route-exit');
    app.classList.add('route-enter');
  }, ROUTE_TRANSITION_MS);
}

function renderRoute(): void {
  const route = parseRoute(window.location);
  applyMeta(pageMeta(route));

  if (route.page === 'universal') renderUniversalPage(app);
  else if (route.page === 'tool') renderToolPage(app, route.id);
  else renderHome(app);

  // Only on a navigation. Focusing a heading on first paint would jump the
  // skip link, which must be the first thing Tab reaches.
  if (!hasRenderedRoute) return;
  if (route.page === 'home' && route.query) focusSearch();
  else focusHeading(app);
}

/** A search started on another page goes on in this page's box. */
function focusSearch(): void {
  const input = app.querySelector<HTMLInputElement>('#nav-search-input');
  input?.focus();
  input?.setSelectionRange(input.value.length, input.value.length);
}

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
