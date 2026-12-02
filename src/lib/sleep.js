// Sleep timer maths: how long until the needle lifts, and how loud to be on the way there.

export const FADE_MS = 8000; // fade out over the last eight seconds

/** ms until the needle lifts, or null when there's no timer (or no song to time).
 * 'track' mode stops just before the song ends, so the next one never starts. */
export function sleepRemaining(timer, now, position = 0, duration = 0) {
  if (!timer) return null;
  if (timer.mode === 'track') return duration ? Math.max(0, duration - position - 1200) : null;
  return Math.max(0, timer.at - now);
}

/** Volume multiplier: 1 until the last few seconds, then down to silence. */
export function sleepLevel(remaining, fade = FADE_MS) {
  if (remaining == null || remaining >= fade) return 1;
  return Math.max(0, remaining / fade);
}
