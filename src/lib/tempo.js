// Tap tempo: Spotify won't give us beat data, so you tap along and we lock the visuals to it.
// Taps are song positions in ms, so the beat grid stays put when you seek or skip back.

const GAP = 2000; // a pause this long starts a new run of taps
const MAX_BPM = 200; // faster taps are on half beats: fold them back down

export function tapsToTempo(taps) {
  let start = taps.length - 1;
  while (start > 0 && taps[start] - taps[start - 1] < GAP) start--;
  const run = taps.slice(start);
  if (run.length < 4) return null;
  const gaps = run.slice(1).map((t, i) => t - run[i]).sort((a, b) => a - b);
  let period = gaps[Math.floor(gaps.length / 2)];
  // Taps closer than 100ms aren't a beat (e.g. the song is paused, so every tap lands on the same spot).
  if (!(period >= 100)) return null;
  while (60000 / period > MAX_BPM) period *= 2;
  // Circular mean of where each tap lands inside a beat.
  let x = 0, y = 0;
  for (const t of run) { const a = ((t % period) / period) * Math.PI * 2; x += Math.cos(a); y += Math.sin(a); }
  const offset = (((Math.atan2(y, x) / (Math.PI * 2)) * period) + period) % period;
  return { bpm: 60000 / period, offset };
}

/** 0..1, peaking on each beat. Without a tempo, a slow 0..0.3 breath. */
export function beatPulse(tempo, ms) {
  if (!tempo) return 0.15 + 0.15 * Math.sin((ms / 4000) * Math.PI * 2);
  const period = 60000 / tempo.bpm;
  const phase = ((((ms - tempo.offset) % period) + period) % period) / period;
  return (1 - phase) ** 4;
}

/** Which beat of the tapped grid we're on (0 = the beat the taps lined up with). */
export function beatIndex(tempo, ms) {
  if (!tempo) return 0;
  return Math.floor((ms - tempo.offset) / (60000 / tempo.bpm));
}
