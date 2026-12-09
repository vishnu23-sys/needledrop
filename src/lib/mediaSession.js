// What the operating system's media controls show (Windows media flyout, lock screen, keyboard
// media keys, headphone buttons): plain data here, wired up in hooks/useMediaSession.js.
import { artistsOf } from './format.js';

/** Title, artists, album and every cover size Spotify gives (smallest first), or null. */
export function mediaMetadata(track) {
  if (!track) return null;
  const images = [...(track.album?.images ?? [])].sort((a, b) => (a.width ?? 0) - (b.width ?? 0));
  return {
    title: track.name ?? '',
    artist: artistsOf(track),
    album: track.album?.name ?? '',
    artwork: images.map((i) => (i.width ? { src: i.url, sizes: `${i.width}x${i.height ?? i.width}` } : { src: i.url })),
  };
}

/** Where we are in the song, in seconds, clamped (the browser throws on a position past the end). */
export function positionState(state, positionMs) {
  const duration = (state?.duration ?? 0) / 1000;
  if (!(duration > 0)) return null;
  return { duration, position: Math.min(Math.max(0, positionMs / 1000), duration), playbackRate: 1 };
}
