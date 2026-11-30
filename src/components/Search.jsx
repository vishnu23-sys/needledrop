// Search: songs, albums, artists and playlists. Spotify returns at most 10 per type
// per request now, so "More" pages through with offset.
import { useEffect, useRef, useState } from 'react';
import { animate, stagger } from 'animejs';
import { useStore } from '../store.js';
import { spotify } from '../spotify/api.js';
import { controls } from '../spotify/player.js';
import { demoLibrary } from '../demo.js';
import { playTrack, queueTrack, setSaved } from '../library.js';
import { artistsOf, mmss, openUrl } from '../lib/format.js';
import { pickImage } from '../three/covers.js';

function demoSearch(q) {
  const needle = q.toLowerCase();
  const tracks = demoLibrary().flatMap((c) => c.tracks).filter((t) => t.name.toLowerCase().includes(needle) || artistsOf(t).toLowerCase().includes(needle));
  const playlists = demoLibrary().filter((c) => c.name.toLowerCase().includes(needle));
  return { tracks: { items: tracks.slice(0, 10), next: null }, albums: { items: [] }, artists: { items: [] }, playlists: { items: playlists } };
}

export default function Search() {
  const { demo, go, toast, saved } = useStore();
  const [q, setQ] = useState('');
  const [res, setRes] = useState(null);
  const [offset, setOffset] = useState(0);
  const [busy, setBusy] = useState(false);
  const input = useRef();
  const list = useRef();

  useEffect(() => { input.current?.focus(); }, []);

  useEffect(() => {
    const term = q.trim();
    if (!term) { setRes(null); return; }
    const t = setTimeout(async () => {
      setBusy(true);
      try {
        const r = demo ? demoSearch(term) : await spotify.search(term, 0);
        setRes(r); setOffset(0);
      } catch (e) { toast(`Search failed: ${e.message}`); }
      setBusy(false);
    }, 280);
    return () => clearTimeout(t);
  }, [q, demo, toast]);

  // Stagger the cards in whenever results change.
  useEffect(() => {
    if (!res || !list.current) return;
    const cards = list.current.querySelectorAll('.s-card:not(.seen)');
    cards.forEach((c) => c.classList.add('seen'));
    if (cards.length) animate(cards, { opacity: [0, 1], translateY: [14, 0], delay: stagger(28), duration: 520, ease: 'outExpo' });
  }, [res]);

  const more = async () => {
    const next = offset + 10;
    try {
      const r = await spotify.search(q.trim(), next);
      setRes((old) => ({
        tracks: { ...r.tracks, items: [...(old.tracks?.items ?? []), ...(r.tracks?.items ?? [])] },
        albums: old.albums, artists: old.artists, playlists: old.playlists,
      }));
      setOffset(next);
    } catch (e) { toast(e.message); }
  };

  const tracks = res?.tracks?.items?.filter(Boolean) ?? [];
  const albums = res?.albums?.items?.filter(Boolean) ?? [];
  const artists = res?.artists?.items?.filter(Boolean) ?? [];
  const playlists = res?.playlists?.items?.filter(Boolean) ?? [];
  const playContext = (uri) => controls.play({ context: uri }).then(() => go('now')).catch((e) => toast(e.message));

  return (
    <div className="search">
      <label className="s-box">
        <span className="eyebrow">Find a record</span>
        <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="A song, an artist, an album…"
          onKeyDown={(e) => { if (e.key === 'Enter' && tracks[0]) playTrack(tracks[0]).then(() => go('now')).catch((err) => toast(err.message)); }} />
        {busy && <span className="s-busy" aria-hidden="true" />}
      </label>

      {!res && <p className="s-hint">Type to search Spotify. Enter plays the top song.</p>}

      {res && (
        <div className="s-results" ref={list}>
          {tracks.length > 0 && <h3>Songs</h3>}
          <div className="s-grid">
            {tracks.map((t, i) => (
              <div className="s-card s-track" key={`${t.id}-${i}`}>
                <img src={pickImage(t.album?.images)} alt="" loading="lazy" />
                <div className="s-meta">
                  <a href={openUrl(t.uri)} target="_blank" rel="noreferrer" className="s-name">{t.name}</a>
                  <span className="s-sub">{artistsOf(t)} · {mmss(t.duration_ms)}</span>
                </div>
                <div className="s-actions">
                  <button className="icon" aria-label={`Play ${t.name}`} onClick={() => playTrack(t).then(() => go('now')).catch((e) => toast(e.message))}>▶</button>
                  <button className="icon" aria-label={`Queue ${t.name}`} onClick={() => queueTrack(t).catch((e) => toast(e.message))}>＋</button>
                  <button className={`icon like ${saved[t.uri] ? 'on' : ''}`} aria-label="Save to Liked Songs" onClick={() => setSaved(t, !saved[t.uri]).then(() => toast(saved[t.uri] ? 'Removed from Liked Songs' : 'Added to Liked Songs')).catch((e) => toast(e.message))}>♥</button>
                </div>
              </div>
            ))}
          </div>
          {!demo && res.tracks?.next && <button className="ghost s-more" onClick={more}>More songs</button>}

          {albums.length > 0 && <h3>Albums</h3>}
          <div className="s-tiles">
            {albums.map((a) => (
              <button className="s-card s-tile" key={a.id} onClick={() => playContext(a.uri)}>
                <img src={pickImage(a.images)} alt="" loading="lazy" />
                <span className="s-name">{a.name}</span>
                <span className="s-sub">{artistsOf(a)}</span>
              </button>
            ))}
          </div>

          {artists.length > 0 && <h3>Artists</h3>}
          <div className="s-tiles">
            {artists.map((a) => (
              <button className="s-card s-tile round" key={a.id} onClick={() => playContext(a.uri)}>
                <img src={pickImage(a.images)} alt="" loading="lazy" />
                <span className="s-name">{a.name}</span>
                <span className="s-sub">Play their music</span>
              </button>
            ))}
          </div>

          {playlists.length > 0 && <h3>Playlists</h3>}
          <div className="s-tiles">
            {playlists.map((p) => (
              <button className="s-card s-tile" key={p.id} onClick={() => (demo ? go('crate', { playlist: p }) : playContext(p.uri))}>
                <img src={pickImage(p.images)} alt="" loading="lazy" />
                <span className="s-name">{p.name}</span>
                <span className="s-sub">{p.owner?.display_name ?? 'Crate'}</span>
              </button>
            ))}
          </div>
          {tracks.length + albums.length + artists.length + playlists.length === 0 && <p className="s-hint">Nothing in the crates for “{q}”.</p>}
        </div>
      )}
    </div>
  );
}
