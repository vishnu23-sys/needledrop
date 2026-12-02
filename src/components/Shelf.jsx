// All crates at a glance: every playlist in one list, and whichever one you rest on shows
// what's inside on the right, without opening it. Click a song to play the crate from there.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store.js';
import { spotify } from '../spotify/api.js';
import { loadCrates, playCrate, shuffleCrate } from '../library.js';
import { useRecords } from '../hooks/useRecords.js';
import { artistsOf, isPlayable, mmss, openUrl } from '../lib/format.js';
import { pickImage } from '../three/covers.js';

const hours = (ms) => {
  const m = Math.round(ms / 60000);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
};

function Cover({ crate, className }) {
  const url = pickImage(crate.images);
  if (url) return <img className={className} src={url} alt="" loading="lazy" />;
  return <span className={`${className} sh-blank ${crate.liked ? 'liked' : ''}`} aria-hidden="true">{crate.liked ? '♥' : '♪'}</span>;
}

function Peek({ crate }) {
  const { go, toast } = useStore();
  const { tracks, error, loading } = useRecords(crate);
  const list = useRef();
  useEffect(() => { list.current?.scrollTo(0, 0); }, [crate]);
  if (!crate) return <aside className="sh-peek empty"><p>Rest on a crate to see what’s inside.</p></aside>;

  const play = (start, opts) => playCrate(crate, tracks ?? [], start, opts).then(() => go('now')).catch((e) => toast(e.message));
  const all = spotify.countOf(crate);
  const count = tracks?.length || all;
  const partial = tracks?.length > 0 && all > tracks.length; // Liked Songs loads the first 500
  const total = tracks?.reduce((s, t) => s + (t.duration_ms ?? 0), 0) ?? 0;

  return (
    <aside className="sh-peek" key={crate.id}>
      <header className="sh-peek-head">
        <Cover crate={crate} className="sh-peek-cover" />
        <div>
          <p className="eyebrow">{crate.liked ? 'Your likes' : crate.owned ? 'Your crate' : 'Followed crate'}</p>
          <h2>{crate.uri ? <a href={openUrl(crate.uri)} target="_blank" rel="noreferrer">{crate.name}</a> : crate.name}</h2>
          <p className="sh-peek-sub">
            {partial ? `First ${count} of ${all.toLocaleString('en')} records` : count ? `${count} records` : ''}{total ? ` · ${hours(total)}` : ''}{crate.owner?.display_name && !crate.owned ? ` · by ${crate.owner.display_name}` : ''}
          </p>
          <div className="sh-peek-actions">
            <button className="cta" onClick={() => play(0, { exact: false })} disabled={!crate.uri && !tracks?.length}>Play crate</button>
            <button className="ghost" disabled={!crate.uri && !tracks?.length}
              onClick={() => shuffleCrate(crate, tracks ?? []).then(() => go('now')).catch((e) => toast(`Couldn’t shuffle: ${e.message}`))}>⤨ Shuffle</button>
            <button className="ghost" onClick={() => go('crate', { playlist: crate })}>Dig in</button>
          </div>
        </div>
      </header>
      <ol className="sh-tracks" ref={list}>
        {loading && Array.from({ length: 8 }, (_, i) => <li key={i} className="sh-track ghost-row" />)}
        {error && <li className="sh-note">Couldn’t open this crate: {error}</li>}
        {tracks && tracks.length === 0 && (
          <li className="sh-note">{crate.owned ? 'Nothing in here yet.' : 'Spotify only lists the songs in playlists you own or collaborate on, so this one stays sealed. You can still play it.'}</li>
        )}
        {tracks?.map((t, i) => (
          <li key={`${t.id}-${i}`}>
            <button className={`sh-track ${isPlayable(t) ? '' : 'dead'}`} onClick={() => play(i)}
              title={isPlayable(t) ? `Play ${crate.name} from “${t.name}”` : 'Spotify can’t play this one on your account'}>
              <span className="sh-n">{i + 1}</span>
              <img src={t.album?.images?.at(-1)?.url} alt="" loading="lazy" />
              <span className="sh-t"><span className="sh-title">{t.name}</span><span className="sh-artist">{artistsOf(t)}</span></span>
              <span className="sh-album">{t.album?.name}</span>
              <span className="sh-dur">{mmss(t.duration_ms)}</span>
            </button>
          </li>
        ))}
      </ol>
    </aside>
  );
}

export default function Shelf() {
  const { go, toast } = useStore();
  const [crates, setCrates] = useState(null);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(null);
  const intent = useRef();

  useEffect(() => { loadCrates().then(setCrates).catch((e) => toast(`Couldn’t load your playlists: ${e.message}`)); }, [toast]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (crates ?? []).filter((c) => !needle || c.name.toLowerCase().includes(needle));
  }, [crates, q]);
  useEffect(() => { if (!sel && shown[0]) setSel(shown[0]); }, [shown, sel]);

  // Only switch the peek once the pointer rests on a crate, so moving across the list to the
  // peek panel doesn't flick through every crate on the way.
  const rest = (c) => { clearTimeout(intent.current); intent.current = setTimeout(() => setSel(c), 110); };
  const leave = () => clearTimeout(intent.current);
  useEffect(() => () => clearTimeout(intent.current), []);

  const onKey = (e) => {
    const i = shown.indexOf(sel);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = shown[Math.max(0, Math.min(shown.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))];
      if (next) { setSel(next); document.getElementById(`sh-${next.id}`)?.scrollIntoView({ block: 'nearest' }); }
    }
    if (e.key === 'Enter' && sel) go('crate', { playlist: sel });
  };

  const owned = crates?.filter((c) => c.owned !== false).length ?? 0;

  return (
    <div className="shelf" onKeyDown={onKey}>
      <section className="sh-list">
        <header className="sh-head">
          <p className="eyebrow">All crates</p>
          <p className="sh-sum">{!crates ? 'Stacking your crates…' : crates.some((c) => c.owned == null) ? `${crates.length} crates` : `${crates.length} crates · ${owned} yours, ${crates.length - owned} followed`}</p>
          <input className="sh-filter" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter crates…" aria-label="Filter crates" />
        </header>
        <ul className="sh-crates">
          {shown.map((c) => (
            <li key={c.id}>
              <button id={`sh-${c.id}`} className={`sh-crate ${sel?.id === c.id ? 'on' : ''}`}
                onPointerEnter={() => rest(c)} onPointerLeave={leave} onFocus={() => setSel(c)}
                onClick={() => setSel(c)} onDoubleClick={() => go('crate', { playlist: c })}>
                <Cover crate={c} className="sh-cover" />
                <span className="sh-name">{c.name}</span>
                <span className="sh-count">{c.owned === false ? 'followed' : (spotify.countOf(c) || '')}</span>
              </button>
            </li>
          ))}
          {crates && shown.length === 0 && <li className="sh-note">No crate called “{q}”.</li>}
        </ul>
        <p className="sh-hint">Rest on a crate to peek · ↑ ↓ to move · Enter or double-click to dig in</p>
      </section>
      <Peek crate={sel} />
    </div>
  );
}
