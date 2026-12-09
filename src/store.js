// One store for the whole app: who you are, what's playing, where you are in the UI.
import { create } from 'zustand';

export const useStore = create((set, get) => ({
  auth: 'checking',
  demo: false,           // checking | out | in | error
  authError: null,
  me: null,
  deviceId: null,
  playerError: null,
  remote: null, // { id, name } of the Spotify app we're driving when this browser can't play
  sdk: null,                  // Spotify.Player instance
  state: null,                // last SDK player state
  stateAt: 0,                 // performance.now() when `state` arrived
  volume: Number(localStorage.getItem('needledrop.volume') ?? 0.6),
  saved: {},                  // uri -> true/false
  view: 'room',               // room | crate | now | queue | stats | search
  playlist: null,             // playlist open in the crate
  toasts: [],
  fx: null,                   // one-off effects: { type: 'tunnel', id }
  origin: null,               // where the last view switch was clicked, for the shutter reveal
  tempo: JSON.parse(localStorage.getItem('needledrop.tempo') || '{}'), // track id -> bpm (tap tempo)
  help: false,                // keyboard shortcuts overlay (?)
  sleep: null,                // sleep timer: { mode: 'time', at } or { mode: 'track' }
  mini: null,                 // the pop-out mini player: { win, root } while its window is open

  set: (p) => set(p),
  fire: (type) => set({ fx: { type, id: Date.now() + Math.random() } }),
  go: (view, extra = {}) => set({ view, ...extra }),
  toast: (text) => {
    const id = Math.random().toString(36).slice(2);
    set({ toasts: [...get().toasts, { id, text }] });
    setTimeout(() => set({ toasts: get().toasts.filter((t) => t.id !== id) }), 2600);
  },
  setTempo: (trackId, bpm) => {
    const tempo = { ...get().tempo, [trackId]: bpm };
    localStorage.setItem('needledrop.tempo', JSON.stringify(tempo));
    set({ tempo });
  },
}));

/** Playback position in ms right now, interpolated between SDK updates. */
export function positionNow(s = useStore.getState()) {
  if (!s.state) return 0;
  const p = s.state.position + (s.state.paused ? 0 : performance.now() - s.stateAt);
  return Math.min(p, s.state.duration || p);
}

export const currentTrack = (s) => s.state?.track_window?.current_track ?? null;
