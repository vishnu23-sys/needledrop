// Turning Spotify's top lists and recent plays into chart data.

/** Plays per hour of the day (0-23), from recently-played items. */
export function hourHistogram(items, tz = undefined) {
  const out = new Array(24).fill(0);
  for (const it of items ?? []) {
    if (!it?.played_at) continue;
    const h = tz ? Number(new Date(it.played_at).toLocaleString('en-GB', { hour: '2-digit', hour12: false, timeZone: tz })) % 24 : new Date(it.played_at).getHours();
    out[h]++;
  }
  return out;
}

/** Genre weights from top artists: higher-ranked artists count more. Top `n`, rest folded into "other". */
export function genreMix(artists, n = 7) {
  const w = new Map();
  (artists ?? []).forEach((a, rank) => {
    const weight = 1 / (1 + rank * 0.15);
    for (const g of a?.genres ?? []) w.set(g, (w.get(g) ?? 0) + weight);
  });
  const sorted = [...w.entries()].sort((a, b) => b[1] - a[1]);
  const top = sorted.slice(0, n).map(([name, value]) => ({ name, value: Math.round(value * 100) / 100 }));
  const rest = sorted.slice(n).reduce((s, [, v]) => s + v, 0);
  if (rest > 0) top.push({ name: 'other', value: Math.round(rest * 100) / 100 });
  return top;
}

/** Count of tracks per release decade, e.g. { '1990s': 2, '2010s': 7 }, oldest first. */
export function decades(tracks) {
  const c = {};
  for (const t of tracks ?? []) {
    const y = parseInt(t?.album?.release_date, 10);
    if (!y) continue;
    const d = `${Math.floor(y / 10) * 10}s`;
    c[d] = (c[d] ?? 0) + 1;
  }
  return Object.fromEntries(Object.entries(c).sort(([a], [b]) => a.localeCompare(b)));
}

/** The hour you listen most, as a friendly phrase. */
export function peakPhrase(hist) {
  const total = hist.reduce((a, b) => a + b, 0);
  if (!total) return 'Not enough plays yet';
  const h = hist.indexOf(Math.max(...hist));
  const part = h < 5 ? 'after midnight' : h < 12 ? 'in the morning' : h < 17 ? 'in the afternoon' : h < 21 ? 'in the evening' : 'late at night';
  return `You listen most ${part}, around ${String(h).padStart(2, '0')}:00`;
}
