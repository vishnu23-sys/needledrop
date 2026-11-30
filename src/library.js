// What the views use to get crates and play them, whether we're on Spotify or in demo mode.
import { useStore } from './store.js';
import { api, spotify } from './spotify/api.js';
import { controls } from './spotify/player.js';
import { demoLibrary } from './demo.js';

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
    owned: p.owner?.id === me?.id || p.collaborative,
  }))];
}

const cache = new Map();
/** The records in a crate. Empty for playlists Spotify won't list (followed, not owned). */
export async function loadRecords(crate) {
  if (crate.tracks) return crate.tracks;
  if (cache.has(crate.id)) return cache.get(crate.id);
  const tracks = crate.liked ? await spotify.liked(500) : crate.owned ? await spotify.playlistTracks(crate.id) : [];
  cache.set(crate.id, tracks);
  return tracks;
}

/** Drop the needle on a crate, optionally starting from one record. */
export async function playCrate(crate, tracks, start = 0) {
  const s = useStore.getState();
  if (s.state?.context?.uri !== crate.uri || !crate.uri) s.fire('tunnel'); // a new crate: warp to it
  if (s.demo) return s.sdk.load(tracks, start, crate.uri);
  if (crate.uri) return controls.play({ context: crate.uri, offset: tracks[start]?.uri });
  return controls.play({ uris: tracks.slice(start, start + 100).map((t) => t.uri) }); // Liked Songs has no context uri
}

export async function playTrack(track) {
  const s = useStore.getState();
  if (s.demo) return s.sdk.load([track], 0, null);
  return controls.play({ uris: [track.uri] });
}

export async function queueTrack(track) {
  const s = useStore.getState();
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

export async function checkSaved(track) {
  const s = useStore.getState();
  if (track.uri in s.saved) return;
  const v = s.demo ? false : (await spotify.isSaved([track.uri]))[0];
  s.set({ saved: { ...useStore.getState().saved, [track.uri]: v } });
}
