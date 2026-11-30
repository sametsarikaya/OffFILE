export type Rgb = [number, number, number];

interface Bin {
  r: number;
  g: number;
  b: number;
  count: number;
}

/** Roughly perceptual distance between two colours ("redmean"): 0 for equal, ~765 for black vs white. */
function distance(a: Rgb | Bin, b: Rgb | Bin): number {
  const ar = Array.isArray(a) ? a : [a.r, a.g, a.b];
  const br = Array.isArray(b) ? b : [b.r, b.g, b.b];
  const rmean = (ar[0] + br[0]) / 2;
  const dr = ar[0] - br[0];
  const dg = ar[1] - br[1];
  const db = ar[2] - br[2];
  return Math.sqrt((2 + rmean / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rmean) / 256) * db * db);
}

/** Colours closer than this read as the same colour; the search relaxes towards it. */
const MIN_DISTANCES = [150, 110, 80, 55, 40];

/** Ignore colours covering less than this share of the image: anti-aliasing and noise. */
const MIN_SHARE = 0.003;

/**
 * Picks up to `n` dominant, clearly different colours from a list of pixels.
 *
 * Median cut, which this replaces, splits the widest range and averages each
 * half, so a few flat colours came out as blends of each other (red + yellow
 * gave orange) and the same colour could appear twice. This takes the most
 * common colours that are not near an already chosen one, then settles each on
 * the average of the pixels it stands for. Fewer than `n` colours come back when
 * the image does not have that many distinct ones. Ordered most common first.
 */
export function extractPalette(pixels: ArrayLike<Rgb>, n: number): Rgb[] {
  const total = pixels.length;
  if (total === 0 || n < 1) return [];

  // Histogram on 5 bits per channel: exact enough for a palette, small enough to scan.
  const histogram = new Map<number, Bin>();
  for (let i = 0; i < total; i++) {
    const [r, g, b] = pixels[i];
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    const bin = histogram.get(key);
    if (bin) {
      bin.r += r;
      bin.g += g;
      bin.b += b;
      bin.count++;
    } else {
      histogram.set(key, { r, g, b, count: 1 });
    }
  }
  const bins = [...histogram.values()]
    .map((bin) => ({
      r: bin.r / bin.count,
      g: bin.g / bin.count,
      b: bin.b / bin.count,
      count: bin.count,
    }))
    .sort((a, b) => b.count - a.count);

  const floor = Math.max(1, total * MIN_SHARE);
  const candidates = bins.filter((bin) => bin.count >= floor);
  if (candidates.length === 0) candidates.push(bins[0]);

  const centres: Bin[] = [];
  for (const minDistance of MIN_DISTANCES) {
    for (const bin of candidates) {
      if (centres.length >= n) break;
      if (centres.includes(bin)) continue;
      if (centres.every((c) => distance(c, bin) >= minDistance)) centres.push(bin);
    }
    if (centres.length >= n) break;
  }

  // Settle each centre on the weighted mean of every colour nearest to it (two passes).
  let result = centres.map((c) => ({ r: c.r, g: c.g, b: c.b, count: 0 }));
  for (let pass = 0; pass < 2; pass++) {
    const sums = result.map(() => ({ r: 0, g: 0, b: 0, count: 0 }));
    for (const bin of bins) {
      let best = 0;
      let bestDistance = Infinity;
      result.forEach((c, i) => {
        const d = distance(c, bin);
        if (d < bestDistance) {
          bestDistance = d;
          best = i;
        }
      });
      sums[best].r += bin.r * bin.count;
      sums[best].g += bin.g * bin.count;
      sums[best].b += bin.b * bin.count;
      sums[best].count += bin.count;
    }
    result = sums.map((s, i) =>
      s.count > 0
        ? { r: s.r / s.count, g: s.g / s.count, b: s.b / s.count, count: s.count }
        : { ...result[i], count: 0 }
    );
  }

  return result
    .sort((a, b) => b.count - a.count)
    .map((c) => [Math.round(c.r), Math.round(c.g), Math.round(c.b)] as Rgb);
}
