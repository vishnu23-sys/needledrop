// What the views use to get crates and play them, whether we're on Spotify or in demo mode.
import { useStore } from './store.js';
import { api, spotify } from './spotify/api.js';
import { controls } from './spotify/player.js';
import { demoLibrary } from './demo.js';
import { isPlayable, judgeStart } from './lib/format.js';
import { ownership } from './lib/ownership.js';
import { shuffled } from './lib/shuffle.js';

const isDemo = () => useStore.getState().demo;

/** Your playlists (plus Liked Songs first), as crates. */
export async function loadCrates() {
  if (isDemo()) return demoLibrary();
  const me = useStore.getState().me;
  const [pls, likedPage] = await Promise.all([spotify.playlists(), api('/me/tracks', { query: { limit: 1 } }).catch(() => null)]);
  const liked = { id: 'liked', uri: null, name: 'Liked Songs', owned: true, images: [], items: { total: likedPage?.total ?? null }, liked: true };
  return [liked, ...pls.filter(Boolean).map((p) => ({
    ...p,
    // Spotify only lists tracks for playlists you own or collaborate on (Feb 2026 rules).
    owned: ownership(p, me),
  }))];
}

const cache = new Map();
/** The records in a crate. Empty for playlists Spotify won't list (followed, not owned). */
export async function loadRecords(crate) {
  if (crate.tracks) return crate.tracks;
  if (cache.has(crate.id)) return cache.get(crate.id);
  let tracks = [];
  if (crate.liked) tracks = await spotify.liked(500);
  else if (crate.owned) tracks = await spotify.playlistTracks(crate.id);
  else if (crate.owned == null) {
    // We don't know who you are (Spotify wouldn't say): try it, and a 403 means it's someone else's.
    try { tracks = await spotify.playlistTracks(crate.id); crate.owned = true; } catch (e) { if (e.status !== 403) throw e; crate.owned = false; }
  }
  cache.set(crate.id, tracks);
  return tracks;
}

/** Drop the needle on a crate, optionally starting from one record. */
/** `exact`: you picked this song, so refuse if it can't play. Otherwise start at the next one that can. */
export async function playCrate(crate, tracks, start = 0, { exact = true } = {}) {
  if (!exact) { const i = tracks.findIndex((t, k) => k >= start && isPlayable(t)); if (i >= 0) start = i; }
  const s = useStore.getState();
  const before = playingNow();
  if (s.state?.context?.uri !== crate.uri || !crate.uri) s.fire('tunnel'); // a new crate: warp to it
  if (s.demo) return s.sdk.load(tracks, start, crate.uri);
  const first = tracks[start];
  if (first && !isPlayable(first)) throw new Error(`Spotify can’t play “${first.name}” on your account (not available in your region).`);
  if (crate.uri) await controls.play({ context: crate.uri, offset: first?.uri });
  // Liked Songs has no context uri: send the songs themselves, minus ones Spotify would skip anyway.
  else await controls.play({ uris: tracks.slice(start).filter(isPlayable).slice(0, 100).map((t) => t.uri), offset: 0 });
  if (first) confirmStart(first, before);
}

/** The song playing right now, read before asking Spotify for another one. */
const playingNow = () => useStore.getState().state?.track_window?.current_track ?? null;

/** If Spotify starts a different song than the one you picked, say so instead of failing silently. */
function confirmStart(asked, before) {
  const started = performance.now();
  const stop = useStore.subscribe((s) => {
    const now = s.state?.track_window?.current_track;
    if (!now || s.stateAt < started) return;
    // The first reports can still be the song from before: Spotify hasn't switched yet. Not a skip.
    const verdict = judgeStart(asked, before, now);
    if (verdict === 'wait') return;
    stop(); clearTimeout(t);
    if (verdict === 'skipped') s.toast(`Spotify skipped “${asked.name}” and started “${now.name}” instead. It may not be playable on your account.`);
  });
  const t = setTimeout(stop, 5000);
}

export async function playTrack(track) {
  const s = useStore.getState();
  const before = playingNow();
  if (s.demo) return s.sdk.load([track], 0, null);
  if (!isPlayable(track)) throw new Error(`Spotify can’t play “${track.name}” on your account (not available in your region).`);
  await controls.play({ uris: [track.uri] });
  confirmStart(track, before);
}

export async function queueTrack(track) {
  const s = useStore.getState();
  if (!isPlayable(track)) throw new Error(`Spotify can’t play “${track.name}” on your account.`);
  if (s.demo) s.sdk.queue(track);
  else await controls.queue(track.uri);
  s.toast(`Queued “${track.name}”`);
}

export async function setSaved(track, on) {
  const s = useStore.getState();
  s.set({ saved: { ...s.saved, [track.uri]: on } });
  if (s.demo) return;
  await (on ? spotify.save([track.uri]) : spotify.unsave([track.uri]));
}

/** Heart a song (or un-heart it) with a toast; puts the heart back if Spotify says no. */
export async function toggleLiked(track) {
  if (!track) return;
  const s = useStore.getState();
  const next = !s.saved[track.uri];
  try {
    await setSaved(track, next);
    s.toast(next ? 'Added to Liked Songs' : 'Removed from Liked Songs');
  } catch (e) {
    s.set({ saved: { ...useStore.getState().saved, [track.uri]: !next } });
    s.toast(`Couldn’t update Liked Songs: ${e.message}`);
  }
}

export async function checkSaved(track) {
  const s = useStore.getState();
  if (track.uri in s.saved) return;
  const v = s.demo ? false : (await spotify.isSaved([track.uri]))[0];
  s.set({ saved: { ...useStore.getState().saved, [track.uri]: v } });
}

/** Shuffle play a crate: a random record first, then Spotify's shuffle for the rest.
 * Liked Songs has no playlist address, so we shuffle it ourselves (a random 100 of everything). */
export async function shuffleCrate(crate, tracks = []) {
  const s = useStore.getState();
  const before = playingNow();
  s.fire('tunnel');
  const pool = tracks.filter(isPlayable);
  if (s.demo) {
    if (!pool.length) throw new Error('Nothing in this crate to shuffle.');
    s.sdk.load(shuffled(pool), 0, crate.uri);
    return s.sdk.setShuffle(true);
  }
  if (crate.uri) {
    const first = pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
    await controls.shuffle(true).catch(() => {}); // fails if nothing is active yet; set again below
    await controls.play({ context: crate.uri, ...(first ? { offset: first.uri } : {}) });
    await controls.shuffle(true).catch(() => {});
    if (first) confirmStart(first, before);
    return;
  }
  if (!pool.length) throw new Error('Nothing in this crate to shuffle.');
  const order = shuffled(pool).slice(0, 100);
  await controls.play({ uris: order.map((t) => t.uri), offset: 0 });
  await controls.shuffle(true).catch(() => {});
  confirmStart(order[0], before);
}

/** The shuffle switch (player bar and the S key). Turning it on warps through the tunnel. */
export async function toggleShuffle() {
  const s = useStore.getState();
  if (!s.state) return;
  const on = !s.state.shuffle;
  if (on) s.fire('tunnel');
  try {
    if (s.demo) s.sdk.setShuffle(on); else await controls.shuffle(on);
    s.toast(on ? 'Shuffle on' : 'Shuffle off');
  } catch (e) { s.toast(e.message); }
}

/** Repeat: off → the whole crate → this song (player bar and the R key). */
export async function cycleRepeat() {
  const s = useStore.getState();
  if (!s.state) return;
  const next = ((s.state.repeat_mode ?? 0) + 1) % 3;
  try {
    if (s.demo) s.sdk.setRepeat(next); else await controls.repeat(['off', 'context', 'track'][next]);
    s.toast(['Repeat off', 'Repeating this crate', 'Repeating this song'][next]);
  } catch (e) { s.toast(e.message); }
}
