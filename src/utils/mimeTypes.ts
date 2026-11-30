/** Maps file extensions to accepted MIME types */
const EXT_TO_MIME: Record<string, string[]> = {
  pdf: ['application/pdf'],
  png: ['image/png'],
  jpg: ['image/jpeg'],
  jpeg: ['image/jpeg'],
  webp: ['image/webp'],
  bmp: ['image/bmp', 'image/x-bmp'],
  svg: ['image/svg+xml'],
  gif: ['image/gif'],
  avif: ['image/avif'],
  heic: ['image/heic', 'image/heic-sequence'],
  heif: ['image/heif', 'image/heif-sequence'],
  zip: ['application/zip', 'application/x-zip-compressed'],
  txt: ['text/plain'],
  text: ['text/plain'],
  md: ['text/markdown', 'text/x-markdown'],
  markdown: ['text/markdown', 'text/x-markdown'],
  csv: ['text/csv', 'application/vnd.ms-excel'],
};

function acceptedParts(acceptedTypes: string): string[] {
  return acceptedTypes
    .split(',')
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * Given an acceptedTypes string like ".pdf,.png,.jpg",
 * returns the set of allowed MIME types.
 */
export function getMimesForAcceptedTypes(acceptedTypes: string): Set<string> {
  const mimes = new Set<string>();
  acceptedParts(acceptedTypes).forEach((part) => {
    const mapped = EXT_TO_MIME[part.replace(/^\./, '')];
    if (mapped) mapped.forEach((m) => mimes.add(m));
  });
  return mimes;
}

/**
 * Returns true if the file matches the accepted types.
 *
 * Browsers report MIME types inconsistently (a .zip can arrive as
 * application/x-zip-compressed, a .heic as nothing at all), so the extension
 * is trusted first; the MIME type is only a second chance. A wildcard accepts
 * everything, and a file with no MIME type is left for the tool to judge.
 */
export function isFileTypeAllowed(file: File, acceptedTypes: string): boolean {
  const parts = acceptedParts(acceptedTypes);
  if (parts.length === 0 || parts.includes('*') || parts.includes('*/*')) return true;

  const dot = file.name.lastIndexOf('.');
  if (dot !== -1 && parts.includes(file.name.slice(dot).toLowerCase())) return true;

  if (!file.type) return true;
  return getMimesForAcceptedTypes(acceptedTypes).has(file.type);
}
