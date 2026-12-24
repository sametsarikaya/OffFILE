import { describe, it, expect } from 'vitest';
import { homePath, legacyPath, parseRoute, toolPath } from '../../src/utils/route';

const route = (path: string) => parseRoute(new URL(path, 'https://example.com'));

describe('routes', () => {
  it('reads the page from the address', () => {
    expect(route('/')).toEqual({ page: 'home', query: '' });
    expect(route('/?q=a%20b')).toEqual({ page: 'home', query: 'a b' });
    expect(route('/universal')).toEqual({ page: 'universal' });
    expect(route('/merge-pdf/')).toEqual({ page: 'tool', id: 'merge-pdf' });
  });

  it('builds addresses', () => {
    expect(toolPath('merge-pdf')).toBe('/merge-pdf');
    expect(homePath(' a&b ')).toBe('/?q=a%26b');
  });

  it('translates the old hash links and leaves other hashes alone', () => {
    expect(legacyPath('#/tool/merge-pdf')).toBe('/merge-pdf');
    expect(legacyPath('#/universal')).toBe('/universal');
    expect(legacyPath('#/?q=merge')).toBe('/?q=merge');
    expect(legacyPath('#/')).toBe('/');
    expect(legacyPath('#main-content')).toBeNull();
    expect(legacyPath('')).toBeNull();
  });
});
