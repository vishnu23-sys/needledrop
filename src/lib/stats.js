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
  return weightedMix(artists, (a) => (a?.genres ?? []).map((g) => [g, 1]), n);
}

/** Who fills your top songs, weighted by rank; a song's credit is shared among its artists.
 * (Spotify stopped sending artist genres to apps like this in 2026, so this replaces the genre mix.) */
export function artistMix(tracks, n = 7) {
  return weightedMix(tracks, (t) => {
    const names = (t?.artists ?? []).map((a) => a.name);
    return names.map((name) => [name, 1 / names.length]);
  }, n);
}

function weightedMix(list, parts, n) {
  const w = new Map();
  (list ?? []).forEach((x, rank) => {
    const weight = 1 / (1 + rank * 0.15);
    for (const [key, share] of parts(x)) w.set(key, (w.get(key) ?? 0) + weight * share);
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

/**
 * Data for the racing bar chart: one frame per period (lists of artists, best first). An artist scores
 * (list length - rank) in a period and 0 where they're missing. Only artists in the top `keep` of
 * some period run, so the race stays readable.
 */
export function raceFrames(lists, keep = 8) {
  const ls = lists.map((l) => l ?? []);
  const runners = new Map();
  for (const l of ls) for (const x of l.slice(0, keep)) if (!runners.has(x.id)) runners.set(x.id, x.name);
  const ids = [...runners.keys()];
  const frames = ls.map((l) => ids.map((id) => { const i = l.findIndex((x) => x.id === id); return i < 0 ? 0 : l.length - i; }));
  return { names: ids.map((id) => runners.get(id)), frames };
}
