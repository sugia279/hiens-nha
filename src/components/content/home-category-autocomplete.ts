import { categoryCatalogue } from '../../lib/category-catalogue';
import type { BackendRuntime } from '../../lib/auth/runtime';

const searchText = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('vi').replace(/đ/g, 'd');

export function mountHomeCategoryAutocomplete(input: HTMLInputElement, runtime: Pick<BackendRuntime, 'api' | 'current'>, signal: AbortSignal) {
  const container = input.closest('.category-picker')?.querySelector<HTMLElement>('[data-home-category-suggestions]');
  if (!container) return () => {};
  const list: HTMLElement = container;
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', list.dataset.suggestionLabel ?? input.labels?.[0]?.textContent?.trim() ?? 'Category'); // Interactive list is mounted only when autocomplete is active.
  const catalogue = categoryCatalogue(runtime);
  let selected = -1, query = '', open = false;
  const choices = () => Array.from(list.querySelectorAll<HTMLElement>('[role="option"]'));
  function close() {
    open = false; selected = -1; list.hidden = true;
    input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant');
  }
  function highlight(index: number) {
    const options = choices();
    selected = index;
    options.forEach((option, i) => option.setAttribute('aria-selected', String(i === index)));
    if (options[index]) {
      input.setAttribute('aria-activedescendant', options[index].id);
      options[index].scrollIntoView({block: 'nearest'});
    } else input.removeAttribute('aria-activedescendant');
  }
  function draw() {
    if (!open || signal.aborted) return;
    const options = catalogue.activeHomePosts().filter(c => c.label.length <= 40 && searchText(c.label).includes(searchText(query)));
    list.replaceChildren(...options.map((category, i) => {
      const option = document.createElement('div');
      option.id = input.id + '-choice-' + i; option.setAttribute('role', 'option');
      option.setAttribute('aria-selected', 'false'); option.textContent = category.label;
      option.addEventListener('pointerdown', event => event.preventDefault());
      option.addEventListener('click', () => choose(category.label));
      return option;
    }));
    selected = -1; input.removeAttribute('aria-activedescendant');
    list.hidden = !options.length; input.setAttribute('aria-expanded', String(options.length > 0));
  }
  function choose(label: string) {
    input.value = label;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    close();
  }
  function showAll() { open = true; query = ''; draw(); }
  input.addEventListener('focus', showAll, { signal });
  input.addEventListener('click', () => { if (!open) showAll(); }, { signal });
  input.addEventListener('input', () => { if (document.activeElement === input) { open = true; query = input.value; draw(); } }, { signal });
  input.addEventListener('blur', close, { signal });
  input.addEventListener('keydown', event => {
    if (event.isComposing) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!open) showAll();
      const options = choices();
      if (!list.hidden && options.length) {
        event.preventDefault();
        highlight(selected < 0 ? (event.key === 'ArrowDown' ? 0 : options.length - 1)
          : (selected + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length);
      }
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (!list.hidden && selected >= 0) choose(choices()[selected].textContent ?? '');
      else close();
    } else if (event.key === 'Escape' && open) {
      event.preventDefault(); event.stopPropagation(); close();
    }
  }, { signal });
  const stop = catalogue.subscribeActiveHomePosts(draw);
  return () => { stop(); close(); list.replaceChildren(); };
}
