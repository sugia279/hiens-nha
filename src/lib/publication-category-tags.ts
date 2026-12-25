import { categoryLabel, categoryIdentity, type ContentCategory } from './content-categories';

/** Category labels are ordinary bounded tags; preserve existing tags and reject overflow. */
export function categoryTags(tags: unknown, label: string): string[] {
  const values = typeof tags === 'string' ? tags.split(',').map(t => t.trim()).filter(Boolean) : tags;
  if (!Array.isArray(values) || values.some(t => typeof t !== 'string' || !t || t.length > 40)) throw new Error('Invalid tags');
  const result = [...new Set([...values, categoryLabel(label)])];
  if (result.length > 12) throw new Error('Use at most 12 tags including the category');
  return result;
}
export function matchesCategory(payload: Record<string, unknown>, category: ContentCategory): boolean {
  const tags = Array.isArray(payload.tags) ? payload.tags : [];
  return [payload.category,...tags].some(value => typeof value === 'string' && value.trim() && value.length <= 40 && !/[\u0000-\u001f\u007f]/u.test(value) && [category.label,category.id].some(name => categoryIdentity(name) === categoryIdentity(value)));
}
