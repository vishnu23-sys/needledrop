import { describe, it, expect } from 'vitest';
import { extractPalette, toHex, readableOn, legible, luminance } from '../src/lib/palette.js';

function pixels(blocks) {
  // blocks: [[r,g,b,count], ...] -> flat RGBA array
  const out = [];
  for (const [r, g, b, n] of blocks) for (let i = 0; i < n; i++) out.push(r, g, b, 255);
  return new Uint8ClampedArray(out);
}

describe('extractPalette', () => {
  it('returns 3 colours, most prominent first', () => {
    const p = extractPalette(pixels([[200, 40, 40, 600], [30, 60, 200, 300], [240, 200, 40, 100]]));
    expect(p).toHaveLength(3);
    expect(toHex(p[0])).toMatch(/^#c[0-9a-f]2[0-9a-f]2[0-9a-f]$/);
  });

  it('keeps the picks visibly different from each other', () => {
    const p = extractPalette(pixels([[200, 40, 40, 500], [205, 45, 42, 400], [30, 60, 200, 100]]));
    const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    expect(d(p[0], p[1])).toBeGreaterThan(60);
  });

  it('prefers colourful pixels over near-black or near-white ones', () => {
    const p = extractPalette(pixels([[5, 5, 5, 700], [250, 250, 250, 200], [40, 160, 90, 100]]));
    expect(toHex(p[0])).toMatch(/^#[23][0-9a-f][9ab][0-9a-f][5-6][0-9a-f]$/);
  });

  it('still returns 3 colours for a single-colour cover', () => {
    const p = extractPalette(pixels([[120, 120, 120, 50]]));
    expect(p).toHaveLength(3);
    for (const c of p) expect(c.every((v) => v >= 0 && v <= 255)).toBe(true);
  });

  it('ignores transparent pixels', () => {
    const data = new Uint8ClampedArray([255, 0, 0, 0, 255, 0, 0, 0, 0, 0, 255, 255]);
    expect(toHex(extractPalette(data)[0])).toBe('#0000ff');
  });

  it('picks dark or light text for a background', () => {
    expect(readableOn([250, 240, 200])).toBe('#120f0d');
    expect(readableOn([20, 30, 60])).toBe('#f3ece1');
  });
});

describe('legible', () => {
  const ink2 = [185, 176, 163]; // the colour of an "off" button

  it('lifts a dark cover colour until it is brighter than an off button', () => {
    const brown = [91, 60, 31];
    const out = legible(brown);
    expect(luminance(out)).toBeGreaterThan(luminance(ink2));
    expect(out[0]).toBeGreaterThan(out[1]); // still warm: red > green > blue
    expect(out[1]).toBeGreaterThan(out[2]);
  });

  it('keeps the hue of a dark blue', () => {
    const out = legible([10, 20, 120]);
    expect(out[2]).toBe(Math.max(...out));
    expect(luminance(out)).toBeGreaterThan(luminance(ink2));
  });

  it('leaves greys grey', () => {
    const out = legible([20, 20, 20]);
    expect(Math.max(...out) - Math.min(...out)).toBeLessThanOrEqual(2);
    expect(luminance(out)).toBeGreaterThan(luminance(ink2));
  });

  it('leaves an already bright colour alone', () => {
    expect(legible([243, 236, 225])).toEqual([243, 236, 225]);
  });
});
