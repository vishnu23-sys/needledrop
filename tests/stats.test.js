import { describe, it, expect } from 'vitest';
import { hourHistogram, genreMix, decades, peakPhrase } from '../src/lib/stats.js';

describe('listening stats', () => {
  it('counts plays per hour in a given time zone', () => {
    const items = [{ played_at: '2026-11-30T16:10:00Z' }, { played_at: '2026-11-30T16:50:00Z' }, { played_at: '2026-11-30T03:00:00Z' }, {}];
    const h = hourHistogram(items, 'UTC');
    expect(h).toHaveLength(24);
    expect(h[16]).toBe(2);
    expect(h[3]).toBe(1);
    expect(h.reduce((a, b) => a + b)).toBe(3);
  });

  it('weights genres by artist rank and folds the tail into other', () => {
    const artists = [{ genres: ['a', 'b'] }, { genres: ['a'] }, { genres: ['c'] }, { genres: ['d'] }, {}];
    const mix = genreMix(artists, 2);
    expect(mix[0].name).toBe('a');
    expect(mix.map((m) => m.name)).toEqual(['a', 'b', 'other']);
  });

  it('returns nothing when artists have no genres', () => {
    expect(genreMix([{ genres: [] }, {}])).toEqual([]);
  });

  it('groups tracks by release decade, oldest first', () => {
    const t = (d) => ({ album: { release_date: d } });
    expect(decades([t('2019-04-01'), t('1994'), t('2011-01-01'), t(undefined), {}])).toEqual({ '1990s': 1, '2010s': 2 });
  });

  it('describes the peak listening hour', () => {
    const h = new Array(24).fill(0); h[23] = 5; h[9] = 2;
    expect(peakPhrase(h)).toBe('You listen most late at night, around 23:00');
    expect(peakPhrase(new Array(24).fill(0))).toBe('Not enough plays yet');
  });
});
