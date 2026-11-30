import { useStore } from '../store.js';
import Transport from './Transport.jsx';
import Toasts from './Toasts.jsx';

const VIEWS = [
  ['room', 'Record room'],
  ['now', 'Now playing'],
  ['queue', 'Queue'],
  ['search', 'Search'],
  ['stats', 'Your listening'],
];

export default function Shell() {
  const { view, go, me, playerError } = useStore();
  return (
    <div className="shell">
      <header className="topbar">
        <span className="brand">Needledrop</span>
        <nav>
          {VIEWS.map(([id, label]) => (
            <button key={id} className={view === id ? 'on' : ''} onClick={() => go(id)}>{label}</button>
          ))}
        </nav>
        <span className="me">{me?.display_name}</span>
      </header>
      {playerError && <div className="banner">{playerError}</div>}
      <main className="stage" data-view={view}>
        <p className="placeholder">{VIEWS.find((v) => v[0] === view)?.[1] ?? 'Crate'} is coming next.</p>
      </main>
      <Transport />
      <Toasts />
    </div>
  );
}
