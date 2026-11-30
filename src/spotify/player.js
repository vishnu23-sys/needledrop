// Spotify Web Playback SDK: makes this browser tab a Spotify device you can play to.
import { getAccessToken } from './auth.js';
import { spotify } from './api.js';
import { useStore } from '../store.js';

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
  player.addListener('initialization_error', fail('This browser can’t play Spotify here (it needs DRM support).'));
  player.addListener('authentication_error', fail('Spotify login expired. Log in again.'));
  player.addListener('account_error', fail('Playing in the browser needs Spotify Premium.'));
  player.addListener('playback_error', ({ message }) => useStore.getState().toast(`Playback hiccup: ${message}`));
  player.addListener('ready', ({ device_id }) => set({ deviceId: device_id, playerError: null }));
  player.addListener('not_ready', () => set({ deviceId: null }));
  player.addListener('player_state_changed', (state) => set({ state, stateAt: performance.now() }));
  set({ sdk: player });
  await player.connect();
  return player;
}

/** Browsers block audio until a click; call this from the first click. */
export const unlockAudio = () => useStore.getState().sdk?.activateElement?.();

// Controls. Each one makes sure playback is on this tab first.
async function ensureHere() {
  const { deviceId, state } = useStore.getState();
  if (!deviceId) throw new Error('Player not ready yet');
  if (!state) await spotify.transfer(deviceId, false);
  return deviceId;
}

export const controls = {
  toggle: () => useStore.getState().sdk?.togglePlay(),
  next: () => useStore.getState().sdk?.nextTrack(),
  prev: () => useStore.getState().sdk?.previousTrack(),
  seek: (ms) => useStore.getState().sdk?.seek(Math.max(0, Math.round(ms))),
  volume: (v) => {
    localStorage.setItem('needledrop.volume', String(v));
    useStore.getState().set({ volume: v });
    return useStore.getState().sdk?.setVolume(v);
  },
  /** Play a playlist/album (optionally from a track uri) or a list of track uris. */
  play: async ({ context, uris, offset } = {}) => {
    unlockAudio();
    const id = await ensureHere();
    const body = context ? { context_uri: context, ...(offset ? { offset: { uri: offset } } : {}) } : uris ? { uris } : undefined;
    await spotify.play(body, id);
  },
  queue: async (uri) => spotify.addToQueue(uri, await ensureHere()),
  shuffle: (on) => spotify.shuffle(on),
  repeat: (mode) => spotify.repeat(mode),
};
