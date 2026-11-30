import { useEffect } from 'react';
import { useStore } from './store.js';
import { CLIENT_ID, initAuth } from './spotify/auth.js';
import { spotify } from './spotify/api.js';
import { startPlayer } from './spotify/player.js';
import Setup from './components/Setup.jsx';
import Login from './components/Login.jsx';
import Shell from './components/Shell.jsx';

let booted = false; // StrictMode runs effects twice in dev; boot once.

export default function App() {
  const auth = useStore((s) => s.auth);
  const set = useStore((s) => s.set);

  useEffect(() => {
    if (!CLIENT_ID || booted) return;
    booted = true;
    initAuth()
      .then(async (inside) => {
        if (!inside) return set({ auth: 'out' });
        set({ auth: 'in', me: await spotify.me() });
        startPlayer().catch((e) => set({ playerError: e.message }));
      })
      .catch((e) => set({ auth: 'error', authError: e.message }));
  }, [set]);

  if (!CLIENT_ID) return <Setup />;
  if (auth === 'checking') return <div className="boot">Warming up the needle…</div>;
  if (auth === 'in') return <Shell />;
  return <Login />;
}
