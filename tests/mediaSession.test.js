import { describe, it, expect } from 'vitest';
import { mediaMetadata, positionState } from '../src/lib/mediaSession.js';

const track = {
  name: 'Exit 41',
  artists: [{ name: 'Ada Lune' }, { name: 'Marrow' }],
  album: {
    name: 'Night Shift',
    images: [
      { url: 'https://i.scdn.co/image/big', width: 640, height: 640 },
      { url: 'https://i.scdn.co/image/small', width: 64, height: 64 },
      { url: 'https://i.scdn.co/image/mid', width: 300, height: 300 },
    ],
  },
};

describe('mediaMetadata', () => {
  it('gives the OS controls the title, every artist and the album', () => {
    const m = mediaMetadata(track);
    expect(m.title).toBe('Exit 41');
    expect(m.artist).toBe('Ada Lune, Marrow');
    expect(m.album).toBe('Night Shift');
  });

  it('lists every cover size, smallest first, with its dimensions', () => {
    expect(mediaMetadata(track).artwork).toEqual([
      { src: 'https://i.scdn.co/image/small', sizes: '64x64' },
      { src: 'https://i.scdn.co/image/mid', sizes: '300x300' },
      { src: 'https://i.scdn.co/image/big', sizes: '640x640' },
    ]);
  });

  it('copes with a cover that has no size and with no track at all', () => {
    expect(mediaMetadata({ name: 'x', album: { images: [{ url: 'u' }] } }).artwork).toEqual([{ src: 'u' }]);
    expect(mediaMetadata(null)).toBeNull();
  });
});

describe('positionState', () => {
  it('converts to seconds', () => {
    expect(positionState({ duration: 200000 }, 50000)).toEqual({ duration: 200, position: 50, playbackRate: 1 });
  });

  it('never reports a position past the end or before the start (the browser would throw)', () => {
    expect(positionState({ duration: 200000 }, 250000).position).toBe(200);
    expect(positionState({ duration: 200000 }, -5).position).toBe(0);
  });

  it('has nothing to say without a known length', () => {
    expect(positionState({ duration: 0 }, 1000)).toBeNull();
    expect(positionState(null, 1000)).toBeNull();
  });
});
