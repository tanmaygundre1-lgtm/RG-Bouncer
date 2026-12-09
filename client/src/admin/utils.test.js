import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, getCsrfToken, setCsrfToken } from './api.js';
import { editorContent, moveItem, setAtPath, slugFrom } from './utils.js';

afterEach(() => { vi.unstubAllGlobals(); setCsrfToken(null); });

describe('admin client helpers', () => {
  it('edits nested object and array fields immutably', () => {
    const source = { hero: { headline: 'Before' }, steps: [{ title: 'Step one' }] };
    const changed = setAtPath(source, 'steps.0.title', 'Updated');
    expect(changed.steps[0].title).toBe('Updated');
    expect(source.steps[0].title).toBe('Step one');
    expect(setAtPath(source, 'hero.headline', 'After').hero.headline).toBe('After');
  });

  it('supports stable display order operations and slug generation', () => {
    expect(moveItem(['one', 'two', 'three'], 0, 2)).toEqual(['two', 'three', 'one']);
    expect(moveItem(['one'], 0, 4)).toEqual(['one']);
    expect(slugFrom("Women's Security & Protection")).toBe('women-s-security-protection');
  });

  it('loads an existing draft before the published content', () => {
    expect(editorContent({ draft: { title: 'Draft' }, published: { title: 'Live' } })).toEqual({ title: 'Draft' });
    expect(editorContent({ draft: null, published: { title: 'Live' } })).toEqual({ title: 'Live' });
  });

  it('sends the CSRF token with mutations and includes session credentials', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetch);
    setCsrfToken('csrf-value');
    await api('/admin/settings', { method: 'PUT', body: JSON.stringify({ phone1: '123' }) });
    expect(getCsrfToken()).toBe('csrf-value');
    const [url, options] = fetch.mock.calls[0];
    expect(url).toBe('/api/v1/admin/settings');
    expect(options.credentials).toBe('include');
    expect(new Headers(options.headers).get('x-csrf-token')).toBe('csrf-value');
  });

  it('returns useful API validation errors and status', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: 'Required fields missing', details: { fields: ['title'] } }), { status: 422 })));
    await expect(api('/admin/services/id/publish', { method: 'POST' })).rejects.toMatchObject({ message: 'Required fields missing', status: 422, details: { fields: ['title'] } });
  });
});
