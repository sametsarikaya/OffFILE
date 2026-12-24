import { createNavbar } from '../components/navbar';
import { mountBench } from '../components/bench';
import { getAllTools } from '../tools/registry';
import { searchFromPage } from '../utils/route';
import { clearElement } from '../utils/dom';
import { setPageCleanup } from './toolSession';
import { takeWaitingFiles } from './openFiles';

/** Universal mode: one page that accepts any file and offers every target the engines know. */
export function renderUniversalPage(app: HTMLElement): void {
  clearElement(app);
  app.appendChild(
    createNavbar({
      searchPlaceholder: `Search in ${getAllTools().length} tools...`,
      onSearchInput: searchFromPage,
    })
  );

  const main = document.createElement('main');
  main.className = 'main-content';
  main.id = 'main-content';
  main.tabIndex = -1;

  const container = document.createElement('div');
  container.className = 'container';

  const page = document.createElement('div');
  page.className = 'tool-page';
  page.innerHTML = `
    <div class="tool-header">
      <div class="tool-header__info">
        <h1 class="tool-header__title">Drop anything.</h1>
        <p class="tool-header__desc">One screen for every file. We detect the format, you pick the target, you see the result before you download.</p>
      </div>
    </div>`;

  const workArea = document.createElement('div');
  workArea.id = 'work-area';
  page.appendChild(workArea);
  container.appendChild(page);
  main.appendChild(container);
  app.appendChild(main);

  setPageCleanup(mountBench(workArea, { spec: null, color: '#04b8ff', files: takeWaitingFiles() }));
}
