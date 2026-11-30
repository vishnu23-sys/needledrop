import { useEffect, useState } from 'react';
import { useStore, currentTrack } from '../store.js';
import { usePalette } from '../hooks/usePalette.js';
import { loadCrates, loadRecords, playCrate } from '../library.js';
import Transport from './Transport.jsx';
import Toasts from './Toasts.jsx';
import NowPlaying, { useGlobalKeys } from './NowPlaying.jsx';

const VIEWS = [
  ['room', 'Record room'],
  ['now', 'Now playing'],
  ['queue', 'Queue'],
  ['search', 'Search'],
  ['stats', 'Your listening'],
];

// Temporary: a plain list of crates until the 3D record room lands.
function CrateList() {
  const [crates, setCrates] = useState(null);
  const { go, toast } = useStore();
  useEffect(() => { loadCrates().then(setCrates).catch((e) => toast(e.message)); }, [toast]);
  if (!crates) return <p className="placeholder">Pulling your crates…</p>;
  return (
    <div className="crate-list">
      {crates.map((c) => (
        <button key={c.id} onClick={async () => { const t = await loadRecords(c); if (t.length) { await playCrate(c, t, 0); go('now'); } else toast('Spotify won’t list this playlist’s songs (you don’t own it).'); }}>
          {c.images?.[0]?.url ? <img src={c.images[0].url} alt="" /> : <span className="ph" />}
          <span>{c.name}</span>
        </button>
      ))}
    </div>
  );
}

export default function Shell() {
  const { view, go, me, playerError, demo } = useStore();
  const track = useStore(currentTrack);
  usePalette(track?.album?.images?.at(-1)?.url);
  useGlobalKeys();

  return (
    <div className="shell">
      <header className="topbar">
        <span className="brand">Needledrop</span>
        <nav>
          {VIEWS.map(([id, label]) => (
            <button key={id} className={view === id ? 'on' : ''} onClick={() => go(id)}>{label}</button>
          ))}
        </nav>
        <span className="me">{demo ? 'Demo mode' : me?.display_name}</span>
      </header>
      {playerError && <div className="banner">{playerError}</div>}
      <main className="stage" data-view={view}>
        {view === 'now' ? <NowPlaying /> : view === 'room' ? <CrateList /> : <p className="placeholder">{VIEWS.find((v) => v[0] === view)?.[1]} is coming next.</p>}
      </main>
      <Transport />
      <Toasts />
    </div>
  );
}
