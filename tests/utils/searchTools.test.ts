import { describe, it, expect } from 'vitest';
import { getAllTools } from '../../src/tools/registry';
import { searchTools } from '../../src/utils/searchTools';

const ids = (query: string) => searchTools(getAllTools(), query).map((tool) => tool.id);

describe('searchTools', () => {
  it.each([
    ['pdf to word', 'document-convert'],
    ['word to pdf', 'text-to-pdf'],
    ['jpg to pdf', 'image-to-pdf'],
    ['pdf to jpg', 'pdf-to-image'],
    ['heic to jpg', 'image-convert'],
    ['svg to png', 'svg-to-png'],
    ['mp4 to mp3', 'audio-convert'],
    ['mp4 to gif', 'video-convert'],
    ['photo to pdf', 'image-to-pdf'],
    ['resize photo', 'image-resize'],
    ['shrink pdf', 'compress-pdf'],
    ['combine pdf files', 'merge-pdf'],
    ['unzip', 'extract-zip'],
    ['remove password', 'pdf-unlock'],
    ['MERGE', 'merge-pdf'],
  ])('puts the right tool first for "%s"', (query, id) => {
    expect(ids(query)[0]).toBe(id);
  });

  it('lists only converters for a "this to that" query', () => {
    expect(ids('jpg to pdf')).not.toContain('merge-pdf');
  });

  it('needs every word to match', () => {
    expect(ids('merge zzzznope')).toEqual([]);
  });

  it('finds nothing for an empty query', () => {
    expect(ids('   ')).toEqual([]);
  });
});
