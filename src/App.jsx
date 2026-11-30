import { useEffect } from 'react';
import { useStore } from './store.js';
import { CLIENT_ID, initAuth } from './spotify/auth.js';
import { spotify } from './spotify/api.js';
import { startPlayer, startRemote } from './spotify/player.js';
import Setup from './components/Setup.jsx';
import Login from './components/Login.jsx';
import Shell from './components/Shell.jsx';
import { createDemoPlayer } from './demo.js';

const DEMO = new URLSearchParams(location.search).has('demo');
const ME_KEY = 'needledrop.me';
const readMe = () => { try { return JSON.parse(localStorage.getItem(ME_KEY)); } catch { return null; } };
const saveMe = (me) => localStorage.setItem(ME_KEY, JSON.stringify({ me, at: Date.now() }));

let booted = false; // StrictMode runs effects twice in dev; boot once.

export default function App() {
  const auth = useStore((s) => s.auth);
  const set = useStore((s) => s.set);

  useEffect(() => {
    if (booted) return;
    if (DEMO) {
      booted = true;
      const sdk = createDemoPlayer((state) => set({ state, stateAt: performance.now() }));
      return set({ auth: 'in', demo: true, me: { display_name: 'Demo listener', id: 'demo' }, sdk, deviceId: 'demo' });
    }
    if (!CLIENT_ID) return;
    booted = true;
    initAuth()
      .then(async (inside) => {
        if (!inside) return set({ auth: 'out' });
        // Who you are, remembered so a hiccup on Spotify's /me can't lock you out. Refreshed once a day.
        const cached = readMe();
        let me = cached?.me ?? null;
        if (!cached || Date.now() - cached.at > 86400000) {
          me = await spotify.me().then((m) => { saveMe(m); return m; }).catch(() => me);
        }
        set({ auth: 'in', me });
        if (!me) useStore.getState().toast('Spotify is busy right now, so a few things (like your name) may be missing.');
        startPlayer().catch(() => startRemote());
      })
      .catch((e) => set({ auth: 'error', authError: e.message }));
  }, [set]);

  if (!CLIENT_ID && !DEMO) return <Setup />;
  if (auth === 'checking') return <div className="boot">Warming up the needle…</div>;
  if (auth === 'in') return <Shell />;
  return <Login />;
}
