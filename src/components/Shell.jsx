import { useStore, currentTrack } from '../store.js';
import { usePalette } from '../hooks/usePalette.js';
import Transport from './Transport.jsx';
import Toasts from './Toasts.jsx';
import NowPlaying, { useGlobalKeys } from './NowPlaying.jsx';
import RecordRoom from './RecordRoom.jsx';
import CrateDig from './CrateDig.jsx';

const VIEWS = [
  ['room', 'Record room'],
  ['now', 'Now playing'],
  ['queue', 'Queue'],
  ['search', 'Search'],
  ['stats', 'Your listening'],
];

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
            <button key={id} className={view === id || (id === 'room' && view === 'crate') ? 'on' : ''} onClick={() => go(id)}>{label}</button>
          ))}
        </nav>
        <span className="me">{demo ? 'Demo mode' : me?.display_name}</span>
      </header>
      {playerError && <div className="banner">{playerError}</div>}
      <main className="stage" data-view={view}>
        {view === 'now' ? <NowPlaying /> : view === 'room' ? <RecordRoom /> : view === 'crate' ? <CrateDig /> : <p className="placeholder">{VIEWS.find((v) => v[0] === view)?.[1]} is coming next.</p>}
      </main>
      <Transport />
      <Toasts />
    </div>
  );
}
