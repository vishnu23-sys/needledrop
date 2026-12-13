import { useEffect, useRef, useState } from 'react';
import { logout } from '../spotify/auth.js';
import { useStore, currentTrack } from '../store.js';
import { usePalette } from '../hooks/usePalette.js';
import { useMediaSession } from '../hooks/useMediaSession.js';
import Transport from './Transport.jsx';
import Toasts from './Toasts.jsx';
import NowPlaying, { useGlobalKeys } from './NowPlaying.jsx';
import RecordRoom from './RecordRoom.jsx';
import CrateDig from './CrateDig.jsx';
import Queue from './Queue.jsx';
import Search from './Search.jsx';
import Stats from './Stats.jsx';
import Shelf from './Shelf.jsx';
import Tunnel from './Tunnel.jsx';
import LiquidField from './LiquidField.jsx';
import BuildLog, { shouldBuild } from './BuildLog.jsx';
import Shortcuts from './Shortcuts.jsx';
import MiniPortal from './MiniPlayer.jsx';

const VIEWS = [
  ['room', 'Record room'],
  ['shelf', 'All crates'],
  ['now', 'Now playing'],
  ['queue', 'Queue'],
  ['search', 'Search'],
  ['stats', 'Your listening'],
];

/** Your name in the top right; click it for Log out (or Leave demo). */
function AccountMenu({ me, demo }) {
  const [open, setOpen] = useState(false);
  const box = useRef();
  useEffect(() => {
    if (!open) return;
    const close = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    addEventListener('pointerdown', close);
    addEventListener('keydown', esc);
    return () => { removeEventListener('pointerdown', close); removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <div className="me" ref={box}>
      <button className="me-btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {demo ? 'Demo mode' : me?.display_name ?? 'You'} <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="me-menu" role="menu">
          <button role="menuitem" onClick={() => { setOpen(false); useStore.getState().set({ help: true }); }}>Keyboard shortcuts <kbd>?</kbd></button>
          {demo ? (
            <button role="menuitem" onClick={() => location.assign(location.pathname)}>Leave demo</button>
          ) : (
            <>
              {me?.external_urls?.spotify && <a role="menuitem" href={me.external_urls.spotify} target="_blank" rel="noreferrer">Your Spotify profile ↗</a>}
              <button role="menuitem" onClick={logout}>Log out</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default function Shell() {
  const { view, go, me, playerError, remote, deviceId, demo, origin, set } = useStore();
  const switchTo = (id, e) => {
    const r = e.currentTarget.getBoundingClientRect();
    set({ origin: [r.left + r.width / 2, r.bottom] });
    go(id);
  };
  const track = useStore(currentTrack);
  usePalette(track?.album?.images?.at(-1)?.url);
  const [building, setBuilding] = useState(shouldBuild);
  useGlobalKeys();
  useMediaSession(); // media keys + the OS media controls

  return (
    <div className="shell">
      <header className="topbar">
        <span className="brand"><img className="brand-mark" src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width="22" height="22" />Needledrop</span>
        <nav>
          {VIEWS.map(([id, label]) => (
            <button key={id} className={view === id || (id === 'room' && view === 'crate') ? 'on' : ''} onClick={(e) => switchTo(id, e)}>{label}</button>
          ))}
        </nav>
        <AccountMenu me={me} demo={demo} />
      </header>
      {playerError ? <div className="banner">{playerError}</div> : remote && !deviceId && !demo && (
        <div className="banner">
          This browser can’t play Spotify itself, so Needledrop is remote-controlling {remote.name ? <b>{remote.name}</b> : 'your Spotify app'}.
          {!remote.name && ' Open Spotify on your phone or computer.'} For sound right here, open Needledrop in Chrome or Edge.
        </div>
      )}
      <LiquidField />
      {/* Each view opens like a shutter from wherever you clicked (clip-path reveal). */}
      <main key={view} className="stage reveal" data-view={view}
        style={{ '--ox': origin ? `${origin[0]}px` : '50%', '--oy': origin ? `${origin[1] - 60}px` : '0px' }}>
        {view === 'now' ? <NowPlaying /> : view === 'room' ? <RecordRoom /> : view === 'crate' ? <CrateDig /> : view === 'queue' ? <Queue /> : view === 'search' ? <Search /> : view === 'stats' ? <Stats /> : view === 'shelf' ? <Shelf /> : <p className="placeholder">{VIEWS.find((v) => v[0] === view)?.[1]} is coming next.</p>}
      </main>
      <Transport />
      <Toasts />
      <Tunnel />
      <Shortcuts />
      <MiniPortal />
      {building && <BuildLog onDone={() => setBuilding(false)} />}
    </div>
  );
}
