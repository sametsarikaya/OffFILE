import { describe, it, expect } from 'vitest';
import { jpegOrientation } from '../../src/worker/utils';

/** A JPEG-shaped byte string with an EXIF block carrying the given orientation. */
function jpegWithOrientation(value: number, little = false): ArrayBuffer {
  const tiff: number[] = [];
  const u16 = (n: number) => (little ? [n & 255, n >> 8] : [n >> 8, n & 255]);
  const u32 = (n: number) => (little ? [n & 255, (n >> 8) & 255, 0, 0] : [0, 0, n >> 8, n & 255]);
  tiff.push(...(little ? [0x49, 0x49] : [0x4d, 0x4d]), ...u16(42), ...u32(8));
  tiff.push(...u16(1)); // one IFD entry
  tiff.push(...u16(0x0112), ...u16(3), ...u32(1), ...u16(value), 0, 0);
  tiff.push(0, 0, 0, 0); // no next IFD
  const exif = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff];
  const length = exif.length + 2;
  return new Uint8Array([
    0xff,
    0xd8,
    0xff,
    0xe1,
    length >> 8,
    length & 255,
    ...exif,
    0xff,
    0xda,
    0,
    2,
    0xff,
    0xd9,
  ]).buffer;
}

describe('jpegOrientation', () => {
  it('reads big-endian and little-endian EXIF orientations', () => {
    for (const value of [1, 3, 6, 8]) {
      expect(jpegOrientation(jpegWithOrientation(value))).toBe(value);
      expect(jpegOrientation(jpegWithOrientation(value, true))).toBe(value);
    }
  });

  it('is 1 for a JPEG with no EXIF', () => {
    expect(jpegOrientation(new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 2, 0xff, 0xd9]).buffer)).toBe(
      1
    );
  });

  it('is 1 for anything that is not a JPEG', () => {
    expect(jpegOrientation(new Uint8Array([0x89, 0x50, 0x4e, 0x47]).buffer)).toBe(1);
    expect(jpegOrientation(new ArrayBuffer(0))).toBe(1);
  });

  it('is 1 for an out-of-range value or a truncated block', () => {
    expect(jpegOrientation(jpegWithOrientation(9))).toBe(1);
    expect(jpegOrientation(jpegWithOrientation(6).slice(0, 14))).toBe(1);
  });
});
