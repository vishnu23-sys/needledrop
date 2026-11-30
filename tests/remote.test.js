import { describe, it, expect } from 'vitest';
import { toSdkState, pickDevice } from '../src/spotify/remote.js';

const track = { id: 't1', uri: 'spotify:track:t1', name: 'Song', duration_ms: 200000, album: { images: [] }, artists: [{ name: 'A' }] };

describe('toSdkState', () => {
  it('maps the Web API player to the Web Playback SDK shape the views use', () => {
    const s = toSdkState({
      is_playing: true, progress_ms: 4200, item: track, context: { uri: 'spotify:playlist:p' },
      shuffle_state: true, repeat_state: 'track', device: { id: 'd', name: 'Phone' },
    });
    expect(s).toMatchObject({
      paused: false, position: 4200, duration: 200000, shuffle: true, repeat_mode: 2,
      context: { uri: 'spotify:playlist:p' },
      track_window: { current_track: track, next_tracks: [], previous_tracks: [] },
    });
  });

  it('treats repeat "context" as 1 and "off" as 0', () => {
    expect(toSdkState({ item: track, repeat_state: 'context' }).repeat_mode).toBe(1);
    expect(toSdkState({ item: track, repeat_state: 'off' }).repeat_mode).toBe(0);
  });

  it('is null when nothing is playing anywhere (204, or no track)', () => {
    expect(toSdkState(null)).toBeNull();
    expect(toSdkState({ is_playing: false, item: null })).toBeNull();
  });

  it('fills in next tracks from the queue when given', () => {
    const next = { ...track, id: 't2' };
    expect(toSdkState({ item: track }, [next]).track_window.next_tracks).toEqual([next]);
  });
});

describe('pickDevice', () => {
  const phone = { id: 'p', name: 'Phone', is_active: false, is_restricted: false };
  const laptop = { id: 'l', name: 'Laptop', is_active: true, is_restricted: false };
  const tv = { id: 't', name: 'TV', is_active: false, is_restricted: true };

  it('prefers the device that is already playing', () => {
    expect(pickDevice([phone, laptop])).toBe(laptop);
  });
  it('otherwise takes the first one that can be controlled', () => {
    expect(pickDevice([tv, phone])).toBe(phone);
  });
  it('is null when there is nothing to control', () => {
    expect(pickDevice([tv])).toBeNull();
    expect(pickDevice(undefined)).toBeNull();
  });
});
