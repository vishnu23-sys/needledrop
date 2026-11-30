// Remote mode: when this browser can't play Spotify itself (no DRM, e.g. some embedded browsers),
// Needledrop drives the Spotify app on your phone or computer through the Web API instead.

const REPEAT = { off: 0, context: 1, track: 2 };

/** The Web API's /me/player response in the Web Playback SDK's state shape (what the views read). */
export function toSdkState(p, nextTracks = []) {
  if (!p?.item) return null;
  return {
    paused: !p.is_playing,
    position: p.progress_ms ?? 0,
    duration: p.item.duration_ms ?? 0,
    shuffle: !!p.shuffle_state,
    repeat_mode: REPEAT[p.repeat_state] ?? 0,
    context: { uri: p.context?.uri ?? null },
    track_window: { current_track: p.item, next_tracks: nextTracks, previous_tracks: [] },
  };
}

/** The device to play on: the one already playing, else the first one we're allowed to control. */
export function pickDevice(devices) {
  const ok = (devices ?? []).filter((d) => !d.is_restricted);
  return ok.find((d) => d.is_active) ?? ok[0] ?? null;
}
