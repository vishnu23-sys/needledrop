import { describe, it, expect } from 'vitest';
import { prevAction } from '../src/lib/prev.js';

describe('prevAction (the ⏮ button)', () => {
  it('restarts the song when you are past the first 3 seconds', () => {
    expect(prevAction(45_000, 2)).toBe('restart');
    expect(prevAction(3_001, 2)).toBe('restart');
  });

  it('goes to the previous song when pressed again in the first 3 seconds', () => {
    expect(prevAction(1_200, 2)).toBe('previous');
    expect(prevAction(3_000, 1)).toBe('previous');
  });

  it('restarts the first song of the playlist or queue instead of going nowhere', () => {
    expect(prevAction(45_000, 0)).toBe('restart');
    expect(prevAction(500, 0)).toBe('restart');
  });

  it('asks Spotify for the previous song when it cannot tell what came before (remote mode)', () => {
    expect(prevAction(500, null)).toBe('previous');
    expect(prevAction(45_000, null)).toBe('restart');
  });
});
