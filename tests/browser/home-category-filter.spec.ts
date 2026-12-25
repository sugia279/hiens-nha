import { test, expect } from '@playwright/test';
import { defaultCategories } from '../../src/lib/content-categories';
import { homeAuthorId } from '../../src/config/home-feed';

for (const locale of ['vi', 'en']) {
  test(`Home category links keep the current view and pagination (${locale})`, async ({ page, context }) => {
    await page.setViewportSize(locale === 'vi' ? { width: 390, height: 844 } : { width: 1280, height: 800 });
    const path = `/hiens-nha/${locale === 'en' ? 'en/' : ''}`;
    const categoryId = 'cat-10000000-0000-0000-0000-000000000001';
    const category = { id: categoryId, scope: 'posts', label: 'Tản mạn', label_en: null };
    const unused = { id: 'cat-10000000-0000-0000-0000-000000000002', scope: 'posts', label: 'Chia sẽ', label_en: null };
    const privateOnly = { id: 'cat-10000000-0000-0000-0000-000000000003', scope: 'posts', label: 'Riêng tư', label_en: null };
    const token = ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({ sub: homeAuthorId, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url'), 'fixture'].join('.');
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS' };
    const row = (n: number, title: string, label: string, published: boolean, author = homeAuthorId) => ({
      id: `20000000-0000-0000-0000-${String(n).padStart(12, '0')}`,
      entity_id: `30000000-0000-0000-0000-${String(n).padStart(12, '0')}`,
      author_id: author, feature: 'posts', status: published ? 'approved' : 'draft',
      version: 1, revision: 1, published_revision: published ? 1 : null, created_at: '2026-11-26T10:00:00Z',
      payload: { title, body: title, kind: 'note', category: label, tags: [label] },
    });
    const project = row(1, 'Public project', 'Dự Án', true);
    const reflection = row(2, 'Public reflection', 'Tản mạn', true);
    reflection.payload.tags.push('Chia sẽ'); // obsolete tag from an earlier category
    const privateCategory = row(5, 'Private category', 'Riêng tư', false);
    const hidden = row(3, 'Private reflection', 'Tản mạn', false);
    const visitor = row(4, 'Visitor reflection', 'Tản mạn', true, '40000000-0000-0000-0000-000000000001');
    await context.route('**/auth/v1/authorize?**', async route => {
      const callback = new URL(new URL(route.request().url()).searchParams.get('redirect_to')!);
      callback.searchParams.set('code', 'owner-category');
      return route.fulfill({ status: 302, headers: { location: callback.href } });
    });
    await context.route('**/auth/v1/token?grant_type=pkce', route => route.fulfill({ json: {
      access_token: token, refresh_token: 'owner-fixture-refresh', token_type: 'bearer', expires_in: 3600, user: { id: homeAuthorId },
    }, headers }));
    await context.route('**/auth/v1/logout?**', route => route.fulfill({ status: 204, headers }));
    await context.route('**/rest/v1/rpc/**', route => route.fulfill({
      json: route.request().url().endsWith('content_categories_read') ? [...defaultCategories, category, unused, privateOnly] :
        route.request().url().endsWith('post_reactions_read') ? [] : { version: 0, value: null }, headers,
    }));
    await context.route('**/functions/v1/api/v1/**', route => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      const url = new URL(route.request().url());
      if (url.pathname.endsWith('/me')) return route.fulfill(route.request().headers().authorization === `Bearer ${token}`
        ? { json: { id: homeAuthorId, role: 'owner' }, headers } : { status: 401, json: { code: 'UNAUTHENTICATED' }, headers });
      if (url.pathname.endsWith('/posts')) {
        if (url.searchParams.get('view') === 'mine') {
          expect(route.request().headers().authorization).toBe(`Bearer ${token}`);
          return route.fulfill({ json: { items: [project, reflection, hidden, privateCategory], nextCursor: null }, headers });
        }
        return route.fulfill({ json: url.searchParams.get('cursor')
          ? { items: [reflection, visitor], nextCursor: null } : { items: [project], nextCursor: 'next-page' }, headers });
      }
      return route.fulfill({ json: url.pathname.endsWith('/state') ? { source: 'api', epoch: 1, writes_enabled: true, writesEnabled: true } : { items: [], nextCursor: null }, headers });
    });
    await page.goto(path);
    const nav = page.locator('[data-home-category-filter]'), cards = page.locator('.social-post-card');
    const all = nav.getByRole('link', { name: 'All', exact: true }), filter = nav.getByRole('link', { name: 'Tản mạn', exact: true });
    await expect(nav).toBeVisible();
    await expect(all).toHaveAttribute('aria-current', 'page');
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toContainText('Public project');
    await expect(nav.getByRole('link', { name: locale === 'vi' ? 'Dự Án' : 'Projects', exact: true })).toBeVisible();
    await expect(nav.getByRole('link', { name: locale === 'vi' ? 'Phong cảnh' : 'Scenery' })).toHaveCount(0);
    await expect(filter).toBeVisible(); // discovered on the second page, before More
    await expect(nav.getByRole('link', { name: 'Chia sẽ', exact: true })).toHaveCount(0);
    await expect(nav.getByRole('link', { name: 'Riêng tư', exact: true })).toHaveCount(0);
    await filter.click();
    await expect(page).toHaveURL(`http://127.0.0.1:4321${path}?category=${categoryId}`);
    await expect(filter).toHaveAttribute('aria-current', 'page');
    await expect(cards).toHaveCount(0);
    const more = page.locator('[data-home-feed] [data-feature-more]');
    await expect(more).toBeVisible();
    await more.click();
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toContainText('Public reflection');
    await expect(more).toBeHidden();
    await all.click();
    await expect(cards.first()).toContainText('Public project');
    await page.goBack();
    await expect(filter).toHaveAttribute('aria-current', 'page');
    await expect(more).toBeVisible();
    await page.locator('[data-inline-sign-in]').click();
    await expect(page.locator('[data-owner-sign-out]')).toBeVisible();
    await expect(cards).toHaveCount(2);
    await expect(cards.last()).toContainText('Private reflection');
    await expect(nav.getByRole('link', { name: 'Riêng tư', exact: true })).toBeVisible();
    await page.locator('[data-home-thought]').click();
    const input = page.locator('#status-category');
    await input.click();
    const suggestions = page.locator('[data-home-category-suggestions]');
    await expect(suggestions).toBeVisible();
    await expect(suggestions.getByRole('option', {name:'Chia sẽ', exact:true})).toHaveCount(0);
    await input.fill('tan');
    await expect(suggestions.getByRole('option')).toHaveCount(1);
    await input.press('ArrowDown');
    await input.press('Enter');
    await expect(input).toHaveValue('Tản mạn');
    await input.fill('tan');
    await suggestions.getByRole('option', {name:'Tản mạn'}).click();
    await expect(input).toHaveValue('Tản mạn');
    await expect(suggestions).toBeHidden();
    await input.fill('New category');
    await expect(input).toHaveValue('New category');
    await expect(suggestions).toBeHidden();
    await page.locator('[data-status-close]').click();
    await page.locator('[data-owner-sign-out]').click();
    await expect(cards).toHaveCount(0);
    await expect(nav.getByRole('link', { name: 'Riêng tư', exact: true })).toHaveCount(0);
    await expect(more).toBeVisible();
    await expect(filter).toHaveAttribute('aria-current', 'page');
    await more.click();
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toContainText('Public reflection');
    await page.reload();
    await expect(filter).toHaveAttribute('aria-current', 'page');
    await expect(more).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}
