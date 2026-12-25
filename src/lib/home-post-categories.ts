import { findCategory, type ContentCategory } from './content-categories';

// The Home filter represents the post's primary category, not historical tags.
export function homePostCategory(value: unknown, catalogue: readonly ContentCategory[]): ContentCategory | undefined {
  if (typeof value !== 'string' || /[\u0000-\u001f\u007f]/u.test(value)) return undefined;
  const label = value.normalize('NFC').trim().replace(/\s+/gu, ' ');
  if (!label || label.length > 60) return undefined;
  // Imported legacy posts allow 60 characters; new registered names allow 40.
  return (label.length <= 40 ? findCategory(catalogue, 'posts', label) : undefined) ??
    { id: 'label:' + label.toLocaleLowerCase('vi'), scope: 'posts', label, label_en: null };
}

export function homeCategoryFromId(id: string, catalogue: readonly ContentCategory[]) {
  if (id.startsWith('label:')) return homePostCategory(id.slice(6), catalogue);
  return catalogue.find(category => category.scope === 'posts' && category.id === id);
}

export function matchesHomeCategory(value: unknown, category: ContentCategory, catalogue: readonly ContentCategory[]) {
  const actual = homePostCategory(value, catalogue);
  return !!actual && (actual.id === category.id || actual.label.toLocaleLowerCase('vi') === category.label.toLocaleLowerCase('vi'));
}

// Home-only state: do not add feed-specific observers to the global taxonomy bundle.
const homeStates = new WeakMap<object, ReturnType<typeof createHomeCategoryState>>();
function createHomeCategoryState() {
  let categories: ContentCategory[] = [];
  const listeners = new Set<() => void>();
  return {
    items: () => categories,
    subscribe(fn: () => void) { listeners.add(fn); fn(); return () => { listeners.delete(fn); }; },
    set(next: ContentCategory[]) { categories = next; listeners.forEach(fn => fn()); },
  };
}
export function homeCategoryState(runtime: object) {
  if (!homeStates.has(runtime)) homeStates.set(runtime, createHomeCategoryState());
  return homeStates.get(runtime)!;
}
