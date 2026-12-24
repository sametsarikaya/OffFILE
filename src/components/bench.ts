import type { BenchSpec } from '../types';
import { createDropZone, formatFileSize } from './dropZone';
import { renderPreview } from './preview';
import { escapeHtml } from '../utils/escapeHtml';
import { renderOptions } from '../tools/engine/optionsUi';
import {
  HEAVY,
  convertFiles,
  loadCore,
  mimeOf,
  packResult,
  readBytes,
  solo,
  type OutFile,
  type Route,
} from '../tools/engine/engine';

export interface BenchConfig {
  /** null = Universal: accept any file and offer every target the engines know. */
  spec: BenchSpec | null;
  color: string;
  /** Files to open right away. */
  files?: File[];
  onDone?: () => void;
}

/** Formats people usually want, in order. Everything else ranks after these. */
const WANT =
  'pdf jpg png docx xlsx csv mp4 mp3 zip webp txt md html json gif wav svg pptx glb stl webm m4a epub tiff ttf woff2 geojson ics vcf srt vtt yaml xml odt ods rtf'.split(
    ' '
  );
const DOCS = 'pdf html docx md epub txt png'.split(' ');
const FAM_COLOR: Record<string, string> = {
  image: '#f3a6c0',
  document: '#8fb8f0',
  sheet: '#7fd1ae',
  slides: '#f5b25c',
  data: '#c9a3e8',
  audio: '#f08aa8',
  video: '#7fd0cc',
  archive: '#d2b48c',
  model: '#a9b8c8',
  font: '#f2cf3b',
  geo: '#b5d88a',
  pim: '#8cc7ee',
  text: '#d5d9dc',
};
const MAX_AUTO = 8;
const AUTO_LIMIT = 25e6;

const isStop = (e: unknown) =>
  e instanceof Error && (e.name === 'AbortError' || /abort|cancel/i.test(e.message));
const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls = '',
  text = ''
): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

function saveBlob(blob: Blob, name: string): void {
  const a = el('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

interface Entry {
  file: File;
  bytes: Uint8Array;
  format: string | null;
  jobs: Map<string, Job>;
  ranked: Route[];
  skip: Set<string>;
}
interface Job {
  entry: Entry;
  route: Route;
  state: 'idle' | 'wait' | 'run' | 'done' | 'error';
  opts: Record<string, unknown>;
  ctl: AbortController | null;
  out: OutFile[] | null;
  card: HTMLElement;
  auto: boolean;
  start(front?: boolean): void;
  stop(): void;
}

/**
 * The shared converter page. Drop a file and the likeliest targets convert on their own as cards;
 * each card shows the real converted result, with Save, a closer look and options.
 * Returns a cleanup that frees blob URLs and stops running conversions.
 */
export function mountBench(host: HTMLElement, cfg: BenchConfig): () => void {
  const spec = cfg.spec;
  let entries: Entry[] = [];
  let cur: Entry | null = null;
  const frees: (() => void)[] = [];

  const cleanup = () => {
    entries.forEach((e) => e.jobs.forEach((j) => j.stop()));
    frees.splice(0).forEach((f) => f());
  };

  /* ---------- ranking ---------- */
  const rank = async (from: string): Promise<Route[]> => {
    const core = await loadCore();
    const fam = (id: string) => core.formats[id]?.family ?? 'text';
    const a = fam(from);
    const docish = ['document', 'text'].includes(a) || ['md', 'html', 'txt', 'docx'].includes(from);
    const seen = new Set<string>();
    const list = core.targetsFor(from).filter((r) => {
      if (seen.has(r.to) || r.to === from || (spec?.targets && !spec.targets.includes(r.to)))
        return false;
      seen.add(r.to);
      return true;
    });
    const score = (t: Route) => {
      if (t.to === spec?.defaultTarget) return -1000;
      let i = WANT.indexOf(t.to);
      i = i < 0 ? 60 : i;
      if (docish && DOCS.includes(t.to)) return DOCS.indexOf(t.to) - 60;
      return (
        i +
        (fam(t.to) === a ? -30 : 0) +
        (t.steps.length - 1) * 14 +
        (t.steps.length > 1 && fam(t.to) !== a ? 45 : 0)
      );
    };
    return list.sort((x, y) => score(x) - score(y));
  };

  const isLight = (r: Route) => !r.steps.some((s) => HEAVY.has(s.engine));

  /* ---------- drop ---------- */
  function showDrop(message = ''): void {
    cleanup();
    entries = [];
    cur = null;
    host.replaceChildren();
    if (message) {
      const note = el('p', 'bench__alert', message);
      note.setAttribute('role', 'alert');
      host.appendChild(note);
    }
    host.appendChild(
      createDropZone({
        acceptedTypes: spec?.inputs ? spec.inputs.map((e) => `.${e}`).join(',') : '*/*',
        multiple: true,
        color: cfg.color,
        maxWarnBytes: 500 * 1024 * 1024,
        onFiles: (f) => {
          void add(f);
        },
      })
    );
  }

  async function add(list: File[]): Promise<void> {
    if (!entries.length) host.innerHTML = '<p class="bench__loading">Reading file…</p>';
    try {
      const core = await loadCore();
      for (const file of list) {
        const bytes = await readBytes(file);
        if (!bytes.length) continue;
        const { format } = core.detect(bytes, file.name);
        entries.push({ file, bytes, format, jobs: new Map(), ranked: [], skip: new Set() });
      }
      if (!entries.length) return showDrop('That file is empty.');
      cur ??= entries[0];
      await draw();
    } catch (e) {
      showDrop(e instanceof Error ? e.message : 'Could not read the file.');
    }
  }

  /* ---------- jobs ---------- */
  function makeJob(entry: Entry, route: Route): Job {
    const core = loadCore();
    const card = el('article', 'card');
    const paper = el('div', 'card__paper');
    const word = el('div', 'card__word', route.to.toUpperCase());
    const zoom = el('button', 'card__zoom');
    zoom.type = 'button';
    zoom.hidden = true;
    zoom.setAttribute('aria-label', `Look closer at the ${route.to.toUpperCase()} version`);
    zoom.innerHTML =
      '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16" y2="16"/></svg>';
    const thumb = el('div', 'card__thumb');
    thumb.append(word, paper, zoom);
    const meta = el('small');
    const btn = el('button', 'card__btn');
    btn.type = 'button';
    const cap = el('div', 'card__cap');
    const title = el('b');
    cap.append(el('div', '', ''), btn);
    cap.firstElementChild!.append(title, meta);
    card.append(thumb, cap);
    void core.then((c) => {
      card.style.setProperty('--c', FAM_COLOR[c.formats[route.to]?.family ?? 'text'] ?? '#d5d9dc');
      title.textContent = c.formats[route.to]?.name ?? route.to.toUpperCase();
    });

    const j: Job = {
      entry,
      route,
      state: 'idle',
      opts: {},
      ctl: null,
      out: null,
      card,
      auto: false,
      start(front) {
        void front;
        j.state = 'wait';
        paint();
        void run();
      },
      stop() {
        j.ctl?.abort();
        if (j.state !== 'done') {
          j.state = 'idle';
          paint();
        }
      },
    };

    const say = (head: string, sub = '', progress = false) => {
      zoom.hidden = true;
      paper.replaceChildren();
      const box = el('div', 'say');
      box.append(el('b', '', head));
      if (sub) box.append(el('span', '', sub));
      if (progress) {
        const bar = el('div', 'say__bar');
        bar.append(el('i'));
        box.append(bar);
      }
      paper.appendChild(box);
    };
    const paint = () => {
      btn.disabled = false;
      if (j.state === 'idle') {
        say('Not converted yet', 'Press Convert to see it.');
        meta.textContent = route.to.toUpperCase();
        btn.textContent = 'Convert';
      }
      if (j.state === 'wait' || j.state === 'run') {
        say('Converting', '', true);
        meta.textContent = '';
        btn.textContent = 'Stop';
      }
      if (j.state === 'error') btn.textContent = 'Try again';
    };
    const fileName = () => entry.file.name.replace(/\.[^.]+$/, '');

    btn.addEventListener('click', () => {
      if (j.state === 'done' && j.out) void save(j.out, `${fileName()}-${route.to}`);
      else if (j.state === 'wait' || j.state === 'run') j.stop();
      else {
        j.auto = false;
        j.start(true);
      }
    });
    zoom.addEventListener('click', () => closer(j, fileName()));

    async function run(): Promise<void> {
      const ctl = (j.ctl = new AbortController());
      try {
        const c = await core;
        const res = await solo(async () => {
          j.state = 'run';
          return c.convert(
            { name: entry.file.name, bytes: entry.bytes, format: entry.format! },
            route,
            j.opts,
            {
              progress: (p) => {
                if (p != null) paper.style.setProperty('--p', `${Math.round(p * 100)}%`);
              },
              asset: (p, total) => {
                const s = paper.querySelector('.say span');
                if (s)
                  s.textContent = `Getting the converter, ${formatFileSize(Math.round(p * total))} of ${formatFileSize(total)}`;
              },
            },
            ctl.signal
          );
        }, ctl.signal);
        if (j.ctl !== ctl || ctl.signal.aborted) return;
        j.out = res.files;
        j.state = 'done';
        const total = res.files.reduce((n, f) => n + f.bytes.length, 0);
        meta.textContent = `${res.files.length > 1 ? `${res.files.length} files in a zip, ` : ''}${formatFileSize(total)}`;
        btn.textContent = 'Save';
        paper.replaceChildren();
        await showResult(j, paper);
        zoom.hidden = !!paper.querySelector('audio,video');
        cfg.onDone?.();
      } catch (e) {
        if (j.ctl !== ctl || ctl.signal.aborted || isStop(e)) return;
        if (j.auto) {
          swap(j);
          return;
        }
        j.state = 'error';
        say('This one did not convert', e instanceof Error ? e.message : String(e));
        meta.textContent = '';
        paint();
      }
    }
    paint();
    return j;
  }

  /** An automatic suggestion that cannot work for this file gives its place to the next one. */
  function swap(j: Job): void {
    const e = j.entry;
    e.skip.add(j.route.to);
    e.jobs.delete(j.route.to);
    const next = e.ranked.find((r) => !e.jobs.has(r.to) && !e.skip.has(r.to) && isLight(r));
    if (next) {
      const n = makeJob(e, next);
      e.jobs.set(next.to, n);
      n.auto = true;
      n.start();
    }
    if (e === cur) void draw();
  }

  async function showResult(j: Job, host2: HTMLElement): Promise<void> {
    const core = await loadCore();
    const r = j.out![0];
    const blob = new Blob([r.bytes as BlobPart], { type: mimeOf(core, r.format) });
    frees.push(renderPreview(host2, blob, r.name));
  }

  async function save(out: OutFile[], base: string): Promise<void> {
    const res = await packResult(out, `${base}.zip`);
    saveBlob(res.blob, res.filename);
  }

  function closer(j: Job, base: string): void {
    const d = el('dialog', 'bench-dialog');
    d.setAttribute('aria-label', 'Result');
    const head = el('div', 'bench-dialog__head');
    head.append(el('h2', '', j.out && j.out.length > 1 ? `${j.out.length} files` : j.out![0].name));
    const saveBtn = el('button', 'bench__btn', 'Save');
    saveBtn.type = 'button';
    saveBtn.addEventListener('click', () => void save(j.out!, `${base}-${j.route.to}`));
    const x = el('button', 'bench__btn', '×');
    x.type = 'button';
    x.setAttribute('aria-label', 'Close');
    x.addEventListener('click', () => d.close());
    head.append(saveBtn, x);
    const full = el('div', 'bench-dialog__full');
    const body = el('div', 'bench-dialog__body');
    body.appendChild(full);
    void loadCore().then((core) => {
      const opts = core.optionsFor(j.route);
      if (opts.length) {
        const v = { ...j.opts };
        const box = el('div', 'options-panel');
        renderOptions(box, opts, j.route.to, v);
        const again = el('button', 'bench__go', 'Convert again');
        again.type = 'button';
        again.addEventListener('click', () => {
          j.opts = v;
          d.close();
          j.stop();
          j.state = 'idle';
          j.start(true);
        });
        body.append(box, again);
      }
      if (j.out && j.out.length > 1) {
        const ul = el('ul', 'bench-dialog__notes');
        j.out
          .slice(0, 200)
          .forEach((f) => ul.append(el('li', '', `${f.name}, ${formatFileSize(f.bytes.length)}`)));
        body.appendChild(ul);
      }
    });
    d.append(head, body);
    d.addEventListener('click', (e) => {
      if (e.target === d) d.close();
    });
    d.addEventListener('close', () => d.remove());
    document.body.appendChild(d);
    d.showModal();
    void showResult(j, full);
  }

  /* ---------- page ---------- */
  async function draw(): Promise<void> {
    const core = await loadCore();
    host.replaceChildren();
    if (!cur) return showDrop();
    const e = cur;
    host.appendChild(fileBar(core.formats));

    if (!e.format || !core.targetsFor(e.format).length) {
      host.appendChild(
        el(
          'p',
          'bench__alert',
          `${e.file.name}: this file type cannot be converted${spec ? ' here. Try Universal mode.' : '.'}`
        )
      );
      return;
    }
    const all = await rank(e.format);
    e.ranked = all;
    if (!all.length) {
      host.appendChild(
        el(
          'p',
          'bench__alert',
          `${core.formats[e.format]?.name ?? e.format} has no targets here.${spec ? ' Try Universal mode.' : ''}`
        )
      );
      return;
    }
    // Skipped targets were tried and failed; starting them again would never end.
    if (!e.jobs.size && !e.skip.size) {
      for (const r of all.slice(0, MAX_AUTO)) {
        const j = makeJob(e, r);
        e.jobs.set(r.to, j);
        if (e.bytes.length < AUTO_LIMIT && isLight(r)) {
          j.auto = true;
          j.start();
        }
      }
    }

    if (!e.jobs.size) {
      const note = el(
        'p',
        'bench__alert',
        `${e.file.name} could not be converted. The file may be damaged.`
      );
      note.setAttribute('role', 'alert');
      host.appendChild(note);
    }

    const top = el('div', 'bench__top');
    top.append(el('h2', '', 'Convert to'));
    host.appendChild(top);
    const cards = el('div', 'cards');
    cards.appendChild(originalCard(e, core.formats[e.format]?.name ?? e.format));
    e.jobs.forEach((j) => cards.appendChild(j.card));
    host.appendChild(cards);

    const batch = batchBar(core.formats);
    if (batch) host.insertBefore(batch, top);

    const rest = all.filter((r) => !e.jobs.has(r.to));
    if (rest.length) host.appendChild(moreSection(rest, core.formats));
  }

  function fileBar(fmts: Record<string, { name: string }>): HTMLElement {
    const bar = el('div', 'bench__files');
    entries.forEach((e) => {
      const b = el('button', 'bench__file');
      b.type = 'button';
      b.setAttribute('aria-pressed', String(e === cur));
      b.innerHTML = `<b>${escapeHtml(e.file.name)}</b><small>${escapeHtml(e.format ? (fmts[e.format]?.name ?? e.format) : 'Unrecognised')}, ${formatFileSize(e.bytes.length)}</small>`;
      b.addEventListener('click', () => {
        cur = e;
        void draw();
      });
      const rm = el('button', 'bench__x', '×');
      rm.type = 'button';
      rm.setAttribute('aria-label', `Remove ${e.file.name}`);
      rm.addEventListener('click', () => {
        e.jobs.forEach((j) => j.stop());
        entries = entries.filter((x) => x !== e);
        if (cur === e) cur = entries[entries.length - 1] ?? null;
        if (!entries.length) showDrop();
        else void draw();
      });
      const wrap = el('div', 'bench__fileWrap');
      wrap.append(b, rm);
      bar.appendChild(wrap);
    });
    const more = el('label', 'bench__btn bench__add', 'Add files');
    const inp = el('input');
    inp.type = 'file';
    inp.multiple = true;
    inp.setAttribute('aria-label', 'Add more files');
    inp.addEventListener('change', () => {
      if (inp.files?.length) void add([...inp.files]);
    });
    more.appendChild(inp);
    bar.appendChild(more);
    return bar;
  }

  function originalCard(e: Entry, name: string): HTMLElement {
    const card = el('article', 'card card--original');
    card.style.setProperty('--c', '#ffe600');
    const paper = el('div', 'card__paper');
    const thumb = el('div', 'card__thumb');
    thumb.append(el('div', 'card__word', 'YOURS'), paper);
    const cap = el('div', 'card__cap');
    const info = el('div');
    info.append(
      el('b', '', e.file.name),
      el('small', '', `${name}, ${formatFileSize(e.bytes.length)}`)
    );
    cap.appendChild(info);
    card.append(thumb, cap);
    frees.push(renderPreview(paper, e.file, e.file.name));
    return card;
  }

  function batchBar(fmts: Record<string, { name: string }>): HTMLElement | null {
    const many = entries.filter((e) => e.format);
    if (many.length < 2) return null;
    void fmts;
    const bar = el('div', 'bench__batch');
    bar.append(`All ${many.length} to `);
    const sel = el('select');
    sel.setAttribute('aria-label', 'Format for all files');
    const go = el('button', 'bench__btn', 'Convert');
    go.type = 'button';
    let out: Blob | null = null;
    let outName = '';
    void loadCore().then((core) => {
      let both = new Set<string>();
      let first = true;
      for (const f of many) {
        const s = new Set(
          core
            .targetsFor(f.format!)
            .map((t) => t.to)
            .filter((t) => !spec?.targets || spec.targets.includes(t))
        );
        both = first ? s : new Set([...both].filter((x) => s.has(x)));
        first = false;
      }
      const picks = [...both].sort(
        (a, b) =>
          (WANT.indexOf(a) < 0 ? 99 : WANT.indexOf(a)) -
          (WANT.indexOf(b) < 0 ? 99 : WANT.indexOf(b))
      );
      if (!picks.length) {
        bar.hidden = true;
        return;
      }
      picks.forEach((t) => {
        const o = el('option', '', t.toUpperCase());
        o.value = t;
        sel.appendChild(o);
      });
      if (spec?.defaultTarget && picks.includes(spec.defaultTarget)) sel.value = spec.defaultTarget;
    });
    sel.addEventListener('change', () => {
      out = null;
      go.textContent = 'Convert';
    });
    go.addEventListener('click', async () => {
      if (out) return saveBlob(out, outName);
      go.disabled = sel.disabled = true;
      try {
        const files = await convertFiles(
          many.map((m) => m.file),
          sel.value,
          {},
          (p) => {
            go.textContent = `${p}%`;
          }
        );
        const res = spec?.pack
          ? await spec.pack(files, {})
          : await packResult(files, 'converted-files.zip');
        out = res.blob;
        outName = res.filename;
        go.textContent = 'Save them all';
        cfg.onDone?.();
      } catch (err) {
        go.textContent = 'Convert';
        if (!isStop(err))
          bar.append(el('span', 'bench__bad', err instanceof Error ? err.message : 'Failed'));
      } finally {
        go.disabled = sel.disabled = false;
      }
    });
    bar.append(sel, go);
    return bar;
  }

  function moreSection(
    rest: Route[],
    fmts: Record<string, { name: string; family: string }>
  ): HTMLElement {
    const sec = el('section', 'bench__more');
    const top = el('div', 'bench__top');
    top.append(el('h2', '', `${rest.length} more format${rest.length === 1 ? '' : 's'}`));
    const q = el('input', 'bench__filter');
    q.type = 'search';
    q.placeholder = 'Find a format';
    q.setAttribute('aria-label', 'Find a format');
    if (rest.length > 12) top.appendChild(q);
    const list = el('div');
    const fill = () => {
      const s = q.value.trim().toLowerCase().replace(/^\./, '');
      const groups = new Map<string, Route[]>();
      rest
        .filter(
          (r) =>
            !cur!.jobs.has(r.to) &&
            (!s || r.to.includes(s) || (fmts[r.to]?.name ?? '').toLowerCase().includes(s))
        )
        .forEach((r) => {
          const f = fmts[r.to]?.family ?? 'other';
          (groups.get(f) ?? groups.set(f, []).get(f)!).push(r);
        });
      list.replaceChildren();
      if (!groups.size) list.appendChild(el('p', 'bench__empty', `No format matches "${s}".`));
      groups.forEach((rs, fam) => {
        const g = el('div', 'bench__group');
        g.appendChild(el('div', 'bench__group-title', fam));
        const chips = el('div', 'bench__chips');
        rs.forEach((r) => {
          const b = el('button', 'bench__chip', r.to.toUpperCase());
          b.type = 'button';
          b.title = fmts[r.to]?.name ?? r.to;
          b.addEventListener('click', () => {
            const e = cur!;
            const j = makeJob(e, r);
            e.jobs = new Map([[r.to, j], ...e.jobs]);
            j.start(true);
            void draw().then(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
          });
          chips.appendChild(b);
        });
        g.appendChild(chips);
        list.appendChild(g);
      });
    };
    q.addEventListener('input', fill);
    fill();
    sec.append(top, list);
    return sec;
  }

  showDrop();
  if (cfg.files?.length) void add(cfg.files);
  return cleanup;
}
