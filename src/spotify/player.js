// Spotify Web Playback SDK: makes this browser tab a Spotify device you can play to.
import { getAccessToken } from './auth.js';
import { spotify } from './api.js';
import { useStore, positionNow } from '../store.js';
import { pickDevice, toSdkState } from './remote.js';
import { readQueue } from '../lib/queue.js';
import { prevAction } from '../lib/prev.js';

let loading = null;
function loadSdk() {
  loading ??= new Promise((resolve, reject) => {
    window.onSpotifyWebPlaybackSDKReady = resolve;
    const s = document.createElement('script');
    s.src = 'https://sdk.scdn.co/spotify-player.js';
    s.onerror = () => reject(new Error('Could not load the Spotify player. Check your connection or ad blocker.'));
    document.head.appendChild(s);
  });
  return loading;
}

export async function startPlayer() {
  const { set } = useStore.getState();
  await loadSdk();
  const player = new window.Spotify.Player({
    name: 'Needledrop',
    getOAuthToken: (cb) => getAccessToken().then(cb),
    volume: useStore.getState().volume,
  });
  const fail = (msg) => ({ message }) => set({ playerError: msg || message });
  // This browser can't play (no DRM, or not allowed): drive the Spotify app on another device instead.
  player.addListener('initialization_error', () => startRemote());
  player.addListener('account_error', () => startRemote());
  player.addListener('authentication_error', fail('Spotify login expired. Log in again.'));
  player.addListener('playback_error', ({ message }) => useStore.getState().toast(`Playback hiccup: ${message}`));
  player.addListener('ready', ({ device_id }) => set({ deviceId: device_id, playerError: null }));
  player.addListener('not_ready', () => set({ deviceId: null }));
  player.addListener('player_state_changed', (state) => { if (state && !staleAfterSeek(state)) set({ state: withPinned(state), stateAt: performance.now() }); });
  set({ sdk: player });
  await player.connect();
  return player;
}

/** Browsers block audio until a click; call this from the first click. */
export const unlockAudio = () => useStore.getState().sdk?.activateElement?.();

// Right after a seek, Spotify can still report the old position for a moment. Show the new spot
// straight away and ignore reports that disagree with it until they catch up (or 2.5s pass).
let seekGuard = null;
function staleAfterSeek(state) {
  if (!seekGuard) return false;
  const now = performance.now();
  if (now > seekGuard.until) { seekGuard = null; return false; }
  const expected = seekGuard.ms + (state.paused ? 0 : now - seekGuard.at);
  if (Math.abs(state.position - expected) > 1500) return true;
  seekGuard = null; // caught up
  return false;
}
function optimisticSeek(ms) {
  const { state, set } = useStore.getState();
  seekGuard = { ms, at: performance.now(), until: performance.now() + 2500 };
  if (state) set({ state: { ...state, position: ms }, stateAt: performance.now() });
}

// Shuffle/repeat changes we just made: shown at once and kept over older reports for a few seconds.
const REPEAT_MODES = ['off', 'context', 'track'];
let pinned = null;
function pin(fields) {
  const { state, set } = useStore.getState();
  const before = state ? Object.fromEntries(Object.keys(fields).map((k) => [k, state[k]])) : null;
  pinned = { fields, until: performance.now() + 4000 };
  if (state) set({ state: { ...state, ...fields } });
  return () => {
    pinned = null;
    const now = useStore.getState().state;
    if (now && before) set({ state: { ...now, ...before } });
  };
}
function withPinned(state) {
  if (!state || !pinned) return state;
  if (performance.now() > pinned.until) { pinned = null; return state; }
  return { ...state, ...pinned.fields };
}

// Remote mode: poll what the other device is playing and keep the store in the SDK's state shape.
let polling = null, lastTrack = null, nextTracks = [];
export function startRemote() {
  const { set } = useStore.getState();
  set({ remote: { name: null }, deviceId: null, playerError: null });
  if (!polling) {
    poll();
    polling = setInterval(() => { if (!document.hidden) poll(); }, 2500); // hidden tab: no requests
    document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
  }
}
async function poll() {
  try {
    const p = await spotify.state();
    if (p?.item && p.item.id !== lastTrack) {
      // Spotify's queue lags a song change. Until it answers for this song, show nothing and ask
      // again on the next poll, instead of keeping the last song's queue for good.
      const q = readQueue(await spotify.queue().catch(() => null), p.item.id);
      if (q.fresh) lastTrack = p.item.id;
      nextTracks = q.fresh ? q.next : [];
    }
    const next = toSdkState(p, nextTracks);
    if (next && staleAfterSeek(next)) return;
    useStore.getState().set({
      state: withPinned(next), stateAt: performance.now(),
      remote: { id: p?.device?.id ?? null, name: p?.device?.name ?? null },
    });
  } catch { /* a missed poll is fine; the next one catches up */ }
}
const soon = () => setTimeout(poll, 350);
let volTimer = null, lastLevelAt = 0;
const isRemote = () => !useStore.getState().deviceId && !!useStore.getState().remote;

// Controls. Each one makes sure there's a device to play on first: this tab, or in remote mode
// whichever Spotify app is already playing (or the first one open).
async function ensureHere() {
  const { deviceId, state, remote } = useStore.getState();
  if (deviceId) {
    if (!state) await spotify.transfer(deviceId, false);
    return deviceId;
  }
  if (!remote) throw new Error('Player not ready yet');
  if (remote.id) return remote.id;
  const d = pickDevice((await spotify.devices())?.devices);
  if (!d) throw new Error('Open Spotify on your phone or computer, then try again. This browser can’t play Spotify itself.');
  return d.id;
}

const remoteDo = (fn) => async (...args) => {
  try { await fn(...args); } catch (e) { useStore.getState().toast(e.message); }
  soon();
};

export const controls = {
  toggle: () => (isRemote()
    ? remoteDo(async () => (useStore.getState().state?.paused === false ? spotify.pause(await ensureHere()) : spotify.resume(await ensureHere())))()
    : useStore.getState().sdk?.togglePlay()),
  next: () => (isRemote() ? remoteDo(async () => spotify.next(await ensureHere()))() : useStore.getState().sdk?.nextTrack()),
  // ⏮ restarts the song unless you're in its first 3 seconds; then it goes back a song. The first
  // song of a playlist or queue restarts. (Spotify's own previous always jumps back a song.)
  prev: () => {
    const s = useStore.getState();
    const before = isRemote() ? null : (s.state?.track_window?.previous_tracks?.length ?? null); // remote mode can't see them
    if (prevAction(positionNow(s), before) === 'restart') return controls.seek(0);
    if (!isRemote()) return s.sdk?.previousTrack();
    return remoteDo(async () => {
      const id = await ensureHere();
      // At the first song Spotify may refuse to go back: start the song over instead.
      try { await spotify.previous(id); } catch { optimisticSeek(0); await spotify.seek(0, id); }
    })();
  },
  seek: (ms) => {
    const at = Math.max(0, Math.round(ms));
    optimisticSeek(at);
    return isRemote() ? remoteDo(async () => spotify.seek(at, await ensureHere()))() : useStore.getState().sdk?.seek(at);
  },
  volume: (v) => {
    localStorage.setItem('needledrop.volume', String(v));
    useStore.getState().set({ volume: v });
    if (!isRemote()) return useStore.getState().sdk?.setVolume(v);
    clearTimeout(volTimer); // dragging the slider: wait until it settles before telling Spotify
    volTimer = setTimeout(remoteDo(async () => spotify.volume(Math.round(v * 100), await ensureHere())), 200);
  },
  /** Pause and stay paused (the sleep timer). */
  pause: () => {
    const s = useStore.getState();
    if (s.demo) { if (s.state && !s.state.paused) s.sdk.togglePlay(); return undefined; }
    return isRemote() ? remoteDo(async () => spotify.pause(await ensureHere()))() : s.sdk?.pause();
  },
  /** A temporary volume for fades; your saved volume stays as it is. Remote mode: a few steps, not a flood. */
  level: (v) => {
    if (!isRemote()) return useStore.getState().sdk?.setVolume(v);
    const now = performance.now();
    if (v > 0 && now - lastLevelAt < 1500) return undefined;
    lastLevelAt = now;
    return remoteDo(async () => spotify.volume(Math.round(v * 100), await ensureHere()))();
  },
  /** Play a playlist/album (optionally from a track uri) or a list of track uris. */
  play: async ({ context, uris, offset } = {}) => {
    unlockAudio();
    const id = await ensureHere();
    // offset: a track uri inside a context, or a position in a list of uris (keeps the first song first, even on shuffle).
    const at = offset == null ? {} : { offset: typeof offset === 'number' ? { position: offset } : { uri: offset } };
    const body = context ? { context_uri: context, ...at } : uris ? { uris, ...at } : undefined;
    await spotify.play(body, id);
    if (isRemote()) soon();
  },
  queue: async (uri) => { await spotify.addToQueue(uri, await ensureHere()); if (isRemote()) { lastTrack = null; soon(); } },
  // Sent to our device by id, and shown straight away: the in-browser player often never reports
  // a shuffle/repeat change, which left the button looking dead.
  shuffle: async (on) => {
    const undo = pin({ shuffle: on });
    try { await spotify.shuffle(on, await ensureHere()); } catch (e) { undo(); throw e; }
    if (isRemote()) soon();
  },
  repeat: async (mode) => {
    const undo = pin({ repeat_mode: REPEAT_MODES.indexOf(mode) });
    try { await spotify.repeat(mode, await ensureHere()); } catch (e) { undo(); throw e; }
    if (isRemote()) soon();
  },
};
