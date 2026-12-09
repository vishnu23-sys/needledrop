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

const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
/** Relative luminance (WCAG): 0 = black, 1 = white. */
export const luminance = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);

function toHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function fromHsl(h, s, l) {
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0), f(8), f(4)].map((v) => Math.round(v * 255));
}

/**
 * The same hue, lifted (and given a little colour) until it reads brighter than an "off" button
 * on the dark page. The raw cover colour can be near black, which made "on" look like "off".
 */
export function legible(c, target = 0.46) {
  if (luminance(c) >= target) return c;
  const [h, s0, l0] = toHsl(c);
  const s = s0 > 0.08 ? Math.max(s0, 0.6) : 0; // greys stay grey
  let out = c;
  for (let l = l0; l <= 1; l += 0.01) {
    out = fromHsl(h, s, l);
    if (luminance(out) >= target) break;
  }
  return out;
}
