import { describe, it, expect } from 'vitest';
import { getAllTools } from '../src/tools/registry';
import { htmlWithMeta, pageMeta } from '../src/seo';

const pages = [
  pageMeta({ page: 'home', query: '' }),
  pageMeta({ page: 'universal' }),
  ...getAllTools().map((tool) => pageMeta({ page: 'tool', id: tool.id })),
];

describe('page texts', () => {
  it('gives every page its own title and address', () => {
    expect(new Set(pages.map((p) => p.title)).size).toBe(pages.length);
    expect(new Set(pages.map((p) => p.path)).size).toBe(pages.length);
  });

  it('stays within the lengths search engines show', () => {
    for (const page of pages) {
      expect(page.title.length, page.path).toBeLessThanOrEqual(60);
      expect(page.description.length, page.path).toBeLessThanOrEqual(160);
    }
  });

  it('refuses an index.html without the expected tags', () => {
    expect(() => htmlWithMeta('<title>x</title>', pages[0])).toThrow(/no match/);
  });
});
