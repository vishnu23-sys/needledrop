import { describe, it, expect } from 'vitest';
import { ownership } from '../src/lib/ownership.js';

describe('ownership', () => {
  const me = { id: 'vishnu' };
  it('is yours when you own it or it is collaborative', () => {
    expect(ownership({ owner: { id: 'vishnu' } }, me)).toBe(true);
    expect(ownership({ owner: { id: 'someone' }, collaborative: true }, me)).toBe(true);
  });
  it('is not yours when someone else owns it', () => {
    expect(ownership({ owner: { id: 'someone' } }, me)).toBe(false);
  });
  it('is unknown when Spotify would not say who you are (so we try opening it instead)', () => {
    expect(ownership({ owner: { id: 'someone' } }, null)).toBeNull();
    expect(ownership({ owner: { id: 'someone' }, collaborative: true }, null)).toBe(true);
  });
});
