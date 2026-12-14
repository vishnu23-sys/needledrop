// Reading Spotify's queue. Its queue endpoint lags a moment behind playback: right after a song
// change it can still answer for the song before. The answer names the song it thinks is playing,
// so we check that against what's really playing and ask again until they agree.

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Spotify's queue response, checked against the song that's playing (`currentId`). */
export function readQueue(res, currentId) {
  if (!res) return { fresh: false, next: [] };
  const now = res.currently_playing?.id ?? null;
  const next = (res.queue ?? []).filter(Boolean);
  // With nothing queued, Spotify pads the list with the playing song over and over: not "up next".
  const padding = next.length > 0 && next.every((x) => x.id === now);
  return { fresh: !currentId || now === currentId, next: padding ? [] : next };
}

const DELAYS = [0, 700, 1500, 3000];

/**
 * Up next for the song `currentId`: asks until Spotify's answer is about that song (a few tries over
 * ~5s), then returns its queue; [] if it never catches up, null if `live()` says we stopped caring.
 */
export async function freshQueue(fetchQueue, currentId, { wait = sleep, live = () => true } = {}) {
  for (const ms of DELAYS) {
    if (ms) await wait(ms);
    if (!live()) return null;
    const r = readQueue(await fetchQueue().catch(() => null), currentId);
    if (!live()) return null;
    if (r.fresh) return r.next;
  }
  return [];
}

