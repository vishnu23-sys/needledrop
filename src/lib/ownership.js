/** Whether a playlist is yours (Spotify only lists songs in playlists you own or collaborate on).
 * null when we don't know who you are yet: then we just try opening it. */
export function ownership(playlist, me) {
  if (playlist?.collaborative) return true;
  if (!me?.id) return null;
  return playlist?.owner?.id === me.id;
}
