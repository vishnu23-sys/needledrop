import { describe, expect, it } from 'vitest';
import { raceFrames } from '../src/lib/stats.js';

const a = (id) => ({ id, name: id.toUpperCase() });

describe('raceFrames', () => {
  it('scores each list by rank, top of the list highest', () => {
    const { names, frames } = raceFrames([[a('x'), a('y')]], 8);
    expect(names).toEqual(['X', 'Y']);
    expect(frames).toEqual([[2, 1]]);
  });
  it('gives 0 to an artist missing from a period', () => {
    const { names, frames } = raceFrames([[a('x')], [a('y'), a('x')]], 8);
    expect(names).toEqual(['X', 'Y']);
    expect(frames).toEqual([[1, 0], [1, 2]]);
  });
  it('keeps only artists who make the top N of some period', () => {
    const list = ['p', 'q', 'r', 's'].map(a);
    const { names } = raceFrames([list, [...list].reverse()], 1);
    expect(names.sort()).toEqual(['P', 'S']);
  });
  it('copes with empty periods', () => {
    expect(raceFrames([[], null], 8)).toEqual({ names: [], frames: [[], []] });
  });
});
