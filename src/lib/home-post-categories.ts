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
