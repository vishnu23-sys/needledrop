export function mmss(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
export const artistsOf = (t) => (t?.artists ?? []).map((a) => a.name).join(', ');
/** Spotify web link for a uri like spotify:track:abc. */
export const openUrl = (uri) => {
  const [, type, id] = (uri || '').split(':');
  return type && id ? `https://open.spotify.com/${type}/${id}` : 'https://open.spotify.com';
};
/** Whether Spotify can play this song for you (needs tracks fetched with market=from_token). */
export const isPlayable = (t) => t?.is_playable !== false && !t?.is_local;
/** Same song, allowing for Spotify swapping in your region's copy (linked_from). */
export function sameTrack(a, b) {
  if (!a || !b) return false;
  const ids = (t) => [t.uri, t.linked_from?.uri].filter(Boolean);
  return ids(a).some((u) => ids(b).includes(u));
}

/**
 * After asking Spotify to play `asked` while `before` was playing, what does the report `now` mean?
 * 'wait' while it still shows the old song (Spotify hasn't switched yet), then 'ok' or 'skipped'.
 */
export function judgeStart(asked, before, now) {
  if (sameTrack(asked, now)) return 'ok';
  if (before && sameTrack(before, now)) return 'wait';
  return 'skipped';
}
