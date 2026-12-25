import { expect, it, vi } from 'vitest';
import { homeCategoryFromId, homePostCategory, matchesHomeCategory, homeCategoryState } from '../../src/lib/home-post-categories';
import { defaultCategories } from '../../src/lib/content-categories';
it('uses the primary post category, preserves known links, and supports uncatalogued names', () => {
  const catalogue = [...defaultCategories, {id:'cat-10000000-0000-0000-0000-000000000002',scope:'posts' as const,label:'Chia sẽ',label_en:null}];
  expect(homePostCategory('Dự Án', catalogue)?.id).toBe('projects');
  const current = homePostCategory('Chia sẻ', catalogue)!;
  expect(current.id).toBe('label:chia sẻ');
  expect(homeCategoryFromId(current.id, catalogue)?.id).toBe(current.id);
  expect(matchesHomeCategory('Chia sẻ', catalogue.at(-1)!, catalogue)).toBe(false);
  expect(matchesHomeCategory('Chia sẻ', current, catalogue)).toBe(true);
  expect(homePostCategory(undefined, catalogue)).toBeUndefined();
});

it('scopes active Home labels to their runtime, not the global catalogue', () => {
  const owner = {}, other = {};
  const state = homeCategoryState(owner);
  const change = vi.fn();
  const stop = state.subscribe(change);
  const category = homePostCategory('Chia sẻ', defaultCategories)!;
  state.set([category]);
  expect(homeCategoryState(owner).items()).toEqual([category]);
  expect(homeCategoryState(other).items()).toEqual([]);
  expect(change).toHaveBeenCalledTimes(2);
  state.set([]);
  expect(state.items()).toEqual([]);
  stop();
  state.set([category]);
  expect(change).toHaveBeenCalledTimes(3);
});
