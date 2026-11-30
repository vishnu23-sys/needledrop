import { describe, it, expect } from 'vitest';
import { isPlayable, sameTrack } from '../src/lib/format.js';

describe('isPlayable', () => {
  it('trusts Spotify when it says a song can’t play in your market', () => {
    expect(isPlayable({ is_playable: false })).toBe(false);
  });
  it('treats local files as unplayable in the browser', () => {
    expect(isPlayable({ is_local: true })).toBe(false);
  });
  it('assumes playable when Spotify says nothing', () => {
    expect(isPlayable({ is_playable: true })).toBe(true);
    expect(isPlayable({})).toBe(true);
  });
});

describe('sameTrack', () => {
  const asked = { uri: 'spotify:track:a', id: 'a' };
  it('matches the same uri', () => {
    expect(sameTrack(asked, { uri: 'spotify:track:a' })).toBe(true);
  });
  it('matches a relinked copy (Spotify swapped in your region’s version)', () => {
    expect(sameTrack(asked, { uri: 'spotify:track:b', linked_from: { uri: 'spotify:track:a' } })).toBe(true);
    expect(sameTrack({ uri: 'spotify:track:b', linked_from: { uri: 'spotify:track:a' } }, { uri: 'spotify:track:a' })).toBe(true);
  });
  it('tells different songs apart', () => {
    expect(sameTrack(asked, { uri: 'spotify:track:z' })).toBe(false);
    expect(sameTrack(asked, null)).toBe(false);
  });
});
