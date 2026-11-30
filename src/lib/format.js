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
