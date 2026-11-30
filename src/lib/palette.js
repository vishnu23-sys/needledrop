// Pull 3 distinct, colourful colours out of an image's RGBA pixels.
// Used to recolour the page from the album cover (the cover itself is never altered).

const hsl = ([r, g, b]) => {
  const mx = Math.max(r, g, b) / 255, mn = Math.min(r, g, b) / 255, l = (mx + mn) / 2;
  const s = mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1));
  return { s, l };
};
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const mix = (c, t, k) => c.map((v, i) => Math.round(v + (t[i] - v) * k));

export function extractPalette(data, count = 3) {
  const buckets = new Map();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    const key = ((data[i] >> 3) << 10) | ((data[i + 1] >> 3) << 5) | (data[i + 2] >> 3);
    const b = buckets.get(key) ?? buckets.set(key, [0, 0, 0, 0]).get(key);
    b[0] += data[i]; b[1] += data[i + 1]; b[2] += data[i + 2]; b[3]++;
  }
  const scored = [...buckets.values()].map(([r, g, b, n]) => {
    const c = [Math.round(r / n), Math.round(g / n), Math.round(b / n)];
    const { s, l } = hsl(c);
    const edge = l < 0.08 || l > 0.92 ? 0.15 : 1; // near-black / near-white count for little
    return { c, score: n * (0.25 + s) * edge };
  }).sort((a, b) => b.score - a.score);

  const picks = [];
  for (const { c } of scored) {
    if (picks.every((p) => dist(p, c) > 60)) picks.push(c);
    if (picks.length === count) break;
  }
  const base = picks[0] ?? [128, 128, 128];
  const fill = [mix(base, [0, 0, 0], 0.45), mix(base, [255, 255, 255], 0.45), mix(base, [0, 0, 0], 0.7)];
  for (let i = 0; picks.length < count; i++) picks.push(fill[i]);
  return picks;
}

export const toHex = (c) => '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');

/** Dark or light ink, whichever reads better on this colour. */
export function readableOn([r, g, b]) {
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return lum > 0.5 ? '#120f0d' : '#f3ece1';
}
