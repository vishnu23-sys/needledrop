import { describe, it, expect } from 'vitest';
import { readQueue, freshQueue } from '../src/lib/queue.js';

const t = (id) => ({ id, uri: `spotify:track:${id}` });

describe('readQueue', () => {
  it('is fresh when Spotify reports the song we are playing', () => {
    const r = readQueue({ currently_playing: t('A'), queue: [t('B'), t('C')] }, 'A');
    expect(r).toEqual({ fresh: true, next: [t('B'), t('C')] });
  });

  it('is stale when Spotify still reports the song before', () => {
    expect(readQueue({ currently_playing: t('R'), queue: [t('X')] }, 'A').fresh).toBe(false);
  });

  it('drops the playing song repeated as filler (Spotify pads an empty queue with it)', () => {
    expect(readQueue({ currently_playing: t('A'), queue: [t('A'), t('A'), t('A')] }, 'A').next).toEqual([]);
  });

  it('copes with no response', () => {
    expect(readQueue(null, 'A')).toEqual({ fresh: false, next: [] });
  });
});

describe('freshQueue', () => {
  it('asks again until Spotify catches up with the song that is playing', async () => {
    const answers = [
      { currently_playing: t('R'), queue: [t('R'), t('R')] }, // still the song we just left
      { currently_playing: t('A'), queue: [t('B')] },
    ];
    let calls = 0;
    const next = await freshQueue(async () => answers[calls++], 'A', { wait: async () => {} });
    expect(calls).toBe(2);
    expect(next).toEqual([t('B')]);
  });

  it('stops after a few tries and shows nothing rather than the wrong song', async () => {
    let calls = 0;
    const next = await freshQueue(async () => { calls++; return { currently_playing: t('R'), queue: [t('X')] }; }, 'A', { wait: async () => {} });
    expect(calls).toBe(4);
    expect(next).toEqual([]);
  });

  it('gives up quietly when the view has moved on', async () => {
    let calls = 0;
    const next = await freshQueue(async () => { calls++; return { currently_playing: t('R'), queue: [] }; }, 'A', { wait: async () => {}, live: () => calls < 1 });
    expect(calls).toBe(1);
    expect(next).toBeNull();
  });
});
