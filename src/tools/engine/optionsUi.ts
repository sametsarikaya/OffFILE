import { escapeHtml } from '../../utils/escapeHtml';
import type { EngineOption } from './engine';

export function renderOptions(
  host: HTMLElement,
  opts: EngineOption[],
  target: string,
  options: Record<string, unknown>
): void {
  host.replaceChildren();
  for (const o of opts) {
    if (o.when && !o.when.includes(target)) continue;
    if (options[o.id] === undefined) options[o.id] = o.default;
    const group = document.createElement('div');
    group.className = 'option-group';
    const id = `opt-${escapeHtml(o.id)}`;
    const label = `<label class="option-group__label" for="${id}">${escapeHtml(o.label)}</label>`;
    const cur = options[o.id];
    if (o.type === 'select') {
      group.innerHTML = `${label}<select class="option-group__select" id="${id}">${(o.choices ?? [])
        .map(
          ([v, l]) =>
            `<option value="${escapeHtml(v)}" ${v === String(cur) ? 'selected' : ''}>${escapeHtml(l)}</option>`
        )
        .join('')}</select>`;
      group.querySelector('select')!.addEventListener('change', (e) => {
        options[o.id] = (e.target as HTMLSelectElement).value;
      });
    } else if (o.type === 'range') {
      group.innerHTML = `${label}<input type="range" class="option-group__range" id="${id}" min="${Number(o.min ?? 0)}" max="${Number(o.max ?? 100)}" value="${Number(cur)}" /><span class="option-group__value">${Number(cur)}</span>`;
      const input = group.querySelector('input')!;
      input.addEventListener('input', () => {
        options[o.id] = Number(input.value);
        group.querySelector('.option-group__value')!.textContent = input.value;
      });
    } else if (o.type === 'toggle') {
      group.innerHTML = `<label class="option-group__checkbox"><input type="checkbox" id="${id}" ${cur ? 'checked' : ''} /> ${escapeHtml(o.label)}</label>`;
      group.querySelector('input')!.addEventListener('change', (e) => {
        options[o.id] = (e.target as HTMLInputElement).checked;
      });
    } else {
      group.innerHTML = `${label}<input type="text" class="option-group__input" id="${id}" value="${escapeHtml(String(cur ?? ''))}" />`;
      group.querySelector('input')!.addEventListener('input', (e) => {
        options[o.id] = (e.target as HTMLInputElement).value;
      });
    }
    host.appendChild(group);
  }
}
