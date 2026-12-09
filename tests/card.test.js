import { describe, it, expect } from 'vitest';
import { wrapText, fitTitle, cardFileName } from '../src/lib/card.js';

const tenPerChar = (s) => s.length * 10;
const halfEm = (s, size) => s.length * size * 0.5;

describe('wrapText', () => {
  it('keeps a short line as it is', () => {
    expect(wrapText('Exit 41', tenPerChar, 200, 2)).toEqual(['Exit 41']);
  });

  it('breaks between words', () => {
    expect(wrapText('Tail Lights in Rain', tenPerChar, 150, 2)).toEqual(['Tail Lights in', 'Rain']);
  });

  it('ends the last line with … when the words run out of lines', () => {
    expect(wrapText('a b c d e', tenPerChar, 30, 2)).toEqual(['a b', 'c…']);
  });

  it('trims a single word that is too wide on its own', () => {
    expect(wrapText('Supercalifragilistic', tenPerChar, 100, 2)).toEqual(['Supercali…']);
  });
});

describe('fitTitle', () => {
  const sizes = [120, 100, 80, 60];

  it('uses the biggest size when the title fits', () => {
    expect(fitTitle('Exit 41', halfEm, 900, sizes)).toEqual({ size: 120, lines: ['Exit 41'] });
  });

  it('wraps onto two lines before it shrinks', () => {
    expect(fitTitle('Tail Lights in Rain', halfEm, 900, sizes)).toEqual({ size: 120, lines: ['Tail Lights in', 'Rain'] });
  });

  it('shrinks a long title until it fits in two lines', () => {
    const { size, lines } = fitTitle('Toll Booth Lullaby for the Drive Home', halfEm, 900, sizes);
    expect(size).toBeLessThan(120);
    expect(lines.length).toBeLessThanOrEqual(2);
    expect(lines.join(' ')).toBe('Toll Booth Lullaby for the Drive Home');
    lines.forEach((l) => expect(halfEm(l, size)).toBeLessThanOrEqual(900));
  });

  it('falls back to … at the smallest size for an endless title', () => {
    const { size, lines } = fitTitle('word '.repeat(60).trim(), halfEm, 900, sizes);
    expect(size).toBe(60);
    expect(lines).toHaveLength(2);
    expect(lines[1].endsWith('…')).toBe(true);
    lines.forEach((l) => expect(halfEm(l, size)).toBeLessThanOrEqual(900));
  });
});

describe('cardFileName', () => {
  it('is a tidy file name made from the song', () => {
    expect(cardFileName({ name: 'Tail Lights in Rain (Remix)' })).toBe('needledrop-tail-lights-in-rain-remix.png');
    expect(cardFileName({ name: '???' })).toBe('needledrop-now-spinning.png');
  });
});
