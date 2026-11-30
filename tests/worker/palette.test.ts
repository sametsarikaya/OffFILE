import { describe, it, expect } from 'vitest';
import { extractPalette, type Rgb } from '../../src/worker/palette';

const fill = (colour: Rgb, count: number): Rgb[] => Array.from({ length: count }, () => colour);

describe('extractPalette', () => {
  it('returns each flat colour once, not blends of them', () => {
    // Four equal bands: red, green, blue, yellow. Median cut returned blue twice and an orange.
    const pixels = [
      ...fill([255, 0, 0], 1000),
      ...fill([0, 255, 0], 1000),
      ...fill([0, 0, 255], 1000),
      ...fill([255, 255, 0], 1000),
    ];
    const palette = extractPalette(pixels, 8);
    expect(palette).toHaveLength(4);
    expect(palette).toEqual(
      expect.arrayContaining([
        [255, 0, 0],
        [0, 255, 0],
        [0, 0, 255],
        [255, 255, 0],
      ])
    );
  });

  it('puts the most common colour first', () => {
    const pixels = [...fill([10, 20, 200], 900), ...fill([200, 30, 30], 100)];
    const palette = extractPalette(pixels, 5);
    expect(palette[0]).toEqual([10, 20, 200]);
    expect(palette[1]).toEqual([200, 30, 30]);
  });

  it('never returns more colours than asked for', () => {
    const pixels = Array.from({ length: 5000 }, (_, i): Rgb => [
      i % 256,
      (i * 7) % 256,
      (i * 13) % 256,
    ]);
    expect(extractPalette(pixels, 5).length).toBeLessThanOrEqual(5);
  });

  it('merges near-identical shades instead of listing both', () => {
    const pixels = [
      ...fill([100, 100, 100], 500),
      ...fill([102, 101, 99], 500),
      ...fill([250, 10, 10], 500),
    ];
    expect(extractPalette(pixels, 5)).toHaveLength(2);
  });

  it('ignores specks that cover almost none of the image', () => {
    const pixels = [...fill([0, 0, 255], 9990), ...fill([255, 0, 0], 10)];
    expect(extractPalette(pixels, 5)).toEqual([[0, 0, 255]]);
  });

  it('handles empty input and a single colour', () => {
    expect(extractPalette([], 5)).toEqual([]);
    expect(extractPalette(fill([5, 6, 7], 50), 5)).toEqual([[5, 6, 7]]);
  });

  // Regression: an earlier cut-off on how common a colour had to be left a photo, where every
  // shade is rare, with a single colour.
  it('still finds a full palette in an image where every shade is rare', () => {
    const pixels: Rgb[] = [];
    for (let r = 0; r < 256; r += 4)
      for (let g = 0; g < 256; g += 4) pixels.push([r, g, (r + g) % 256]);
    expect(extractPalette(pixels, 5)).toHaveLength(5);
  });

  it('works on a tiny image', () => {
    const pixels: Rgb[] = [];
    for (let y = 0; y < 24; y++)
      for (let x = 0; x < 24; x++) pixels.push([(x * 255) / 23, (y * 255) / 23, 128]);
    expect(extractPalette(pixels, 5)).toHaveLength(5);
  });
});
