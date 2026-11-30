import { describe, it, expect } from 'vitest';
import { getMimesForAcceptedTypes, isFileTypeAllowed } from '../../src/utils/mimeTypes';

function fileOfType(type: string, name = 'sample'): File {
  return new File(['x'], name, { type });
}

describe('getMimesForAcceptedTypes', () => {
  it('maps a single extension', () => {
    expect([...getMimesForAcceptedTypes('.pdf')]).toEqual(['application/pdf']);
  });

  it('maps several extensions, including aliases that share a MIME type', () => {
    const mimes = getMimesForAcceptedTypes('.jpg,.jpeg,.png');
    expect([...mimes].sort()).toEqual(['image/jpeg', 'image/png']);
  });

  it('tolerates whitespace and a missing leading dot', () => {
    expect([...getMimesForAcceptedTypes(' pdf , .png ')].sort()).toEqual([
      'application/pdf',
      'image/png',
    ]);
  });

  it('ignores unknown extensions rather than throwing', () => {
    expect([...getMimesForAcceptedTypes('.xyz')]).toEqual([]);
  });
});

describe('isFileTypeAllowed', () => {
  it('accepts a matching MIME type', () => {
    expect(isFileTypeAllowed(fileOfType('application/pdf'), '.pdf')).toBe(true);
  });

  it('rejects a non-matching MIME type', () => {
    expect(isFileTypeAllowed(fileOfType('image/png'), '.pdf')).toBe(false);
  });

  it('accepts a file with no MIME type so the tool can decide', () => {
    // Some OS/browser combinations report an empty type for .heic, .avif etc.
    expect(isFileTypeAllowed(fileOfType(''), '.pdf')).toBe(true);
  });

  it('accepts jpeg when the accept list only mentions .jpg', () => {
    expect(isFileTypeAllowed(fileOfType('image/jpeg', 'a.jpg'), '.jpg')).toBe(true);
  });

  // Regression: these accept lists had no MIME mapping, so every file with a
  // known type was rejected and Create ZIP, Extract ZIP, File Hash and Text to
  // PDF could not be given a file at all.
  it('accepts anything when the tool takes any file', () => {
    expect(isFileTypeAllowed(fileOfType('text/plain', 'notes.txt'), '*')).toBe(true);
    expect(isFileTypeAllowed(fileOfType('application/pdf', 'a.pdf'), '*/*')).toBe(true);
  });

  it('accepts a .zip however the browser labels it', () => {
    expect(isFileTypeAllowed(fileOfType('application/zip', 'a.zip'), '.zip')).toBe(true);
    expect(isFileTypeAllowed(fileOfType('application/x-zip-compressed', 'a.zip'), '.zip')).toBe(
      true
    );
  });

  it('accepts text, markdown and csv for Text to PDF', () => {
    const accept = '.txt,.md,.text,.markdown,.csv';
    expect(isFileTypeAllowed(fileOfType('text/plain', 'a.txt'), accept)).toBe(true);
    expect(isFileTypeAllowed(fileOfType('text/markdown', 'a.md'), accept)).toBe(true);
    expect(isFileTypeAllowed(fileOfType('text/csv', 'a.csv'), accept)).toBe(true);
  });

  it('accepts AVIF and HEIC images the image tools advertise', () => {
    const accept = '.png,.jpg,.avif,.heic,.heif';
    expect(isFileTypeAllowed(fileOfType('image/avif', 'a.avif'), accept)).toBe(true);
    expect(isFileTypeAllowed(fileOfType('image/heic', 'a.heic'), accept)).toBe(true);
    expect(isFileTypeAllowed(fileOfType('image/heif', 'a.heif'), accept)).toBe(true);
  });

  it('trusts the extension when the browser reports a different MIME type', () => {
    expect(isFileTypeAllowed(fileOfType('application/octet-stream', 'a.heic'), '.heic')).toBe(true);
  });

  it('still rejects a file that matches neither extension nor MIME type', () => {
    expect(isFileTypeAllowed(fileOfType('image/png', 'a.png'), '.zip')).toBe(false);
    expect(isFileTypeAllowed(fileOfType('text/plain', 'a.txt'), '.pdf')).toBe(false);
  });
});
