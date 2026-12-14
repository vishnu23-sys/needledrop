// The ⏮ button, like a CD player: past the first few seconds it restarts the song; pressed again
// right away it goes to the song before. The first song of a playlist or queue just restarts.

export const RESTART_AFTER_MS = 3000;

/**
 * 'restart' or 'previous' for a press at `positionMs`, with `previousCount` songs before this one
 * (null when we can't tell, as in remote mode: then Spotify decides at the start of a song).
 */
export function prevAction(positionMs, previousCount) {
  if (positionMs > RESTART_AFTER_MS) return 'restart';
  if (previousCount === 0) return 'restart';
  return 'previous';
}
