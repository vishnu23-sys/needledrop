// Crate digging: flick through a playlist's records with momentum.
// Records you've passed tip forward; the current one stands up. Enter or click plays from it.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { useStore } from '../store.js';
import { loadRecords, playCrate, queueTrack, setSaved, checkSaved } from '../library.js';
import { createFlick } from '../lib/flick.js';
import { artistsOf, mmss, openUrl } from '../lib/format.js';
import { pickImage, useCover, woodTexture } from '../three/covers.js';
import MapMaterial from '../three/MapMaterial.jsx';

const SIZE = 1.6;
const GAP = 0.075;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function Record({ track, index, flick, onPick }) {
  const ref = useRef();
  const [near, setNear] = useState(false);
  const tex = useCover(pickImage(track.album?.images), near);
  useFrame(() => {
    const d = index - flick.pos;
    const isNear = d > -6 && d < 14;
    if (isNear !== near) setNear(isNear);
    const up = smooth(-1, 0, d);                 // 0 = tipped forward, 1 = standing in the crate
    const lift = Math.max(0, 1 - Math.abs(d)) * 0.8;
    // Passed records lean against the front wall; the rest stand slightly back.
    ref.current.rotation.x = 1.15 * (1 - up) - 0.18 * up;
    ref.current.position.set(0, SIZE / 2 + 0.06 + lift - 0.4 * (1 - up), d >= 0 ? -d * GAP : 0.62 + Math.max(d, -8) * 0.022);
    ref.current.visible = d > -10 && d < 26;
  });
  return (
    <group ref={ref} onClick={(e) => { e.stopPropagation(); if (Math.abs(index - flick.pos) < 0.5) onPick(index); else flick.jumpTo(index); }}>
      <mesh position={[0, 0, 0]}>
        <boxGeometry args={[SIZE, SIZE, 0.025]} />
        <meshStandardMaterial attach="material-0" color="#d9cfbf" />
        <meshStandardMaterial attach="material-1" color="#d9cfbf" />
        <meshStandardMaterial attach="material-2" color="#d9cfbf" />
        <meshStandardMaterial attach="material-3" color="#d9cfbf" />
        <MapMaterial attach="material-4" map={tex} color={tex ? '#fff' : '#3a332d'} roughness={0.55} />
        <meshStandardMaterial attach="material-5" color="#cfc4b2" roughness={0.9} />
      </mesh>
    </group>
  );
}

function CrateBox({ depth }) {
  const wood = woodTexture();
  const W = SIZE + 0.3, H = 0.75;
  const plank = (pos, size) => (
    <mesh position={pos}>
      <boxGeometry args={size} />
      <meshStandardMaterial map={wood} color="#c9a27a" roughness={0.85} />
    </mesh>
  );
  const z0 = 0.75, z1 = -depth;
  const zc = (z0 + z1) / 2, len = z0 - z1;
  return (
    <group>
      {plank([0, 0.03, zc], [W, 0.06, len])}
      {plank([-W / 2, H / 2, zc], [0.06, H, len])}
      {plank([W / 2, H / 2, zc], [0.06, H, len])}
      {plank([0, H / 2, z1], [W, H, 0.06])}
      {plank([0, H * 0.35, z0], [W, H * 0.7, 0.06])}
    </group>
  );
}

function Rig({ flick }) {
  useFrame((st, dt) => {
    flick.step(dt);
    const { camera, pointer } = st;
    // Look down into the crate from above the front, framed between the song rail and the info card.
    const cx = 0.0 + pointer.x * 0.25;
    camera.position.x += (cx - camera.position.x) * (1 - Math.exp(-dt * 3));
    camera.lookAt(0.0, 1.0, -0.7);
  });
  return null;
}

/** Every record in the crate as a list. Hovering a row flips the crate to it; clicking plays from it. */
function SongRail({ records, current, onHover, onPlay }) {
  const list = useRef();
  const over = useRef(false);
  // Keep the current record in view while flicking, but don't fight the mouse when it's on the list.
  useEffect(() => {
    if (over.current) return;
    list.current?.querySelector(`[data-i="${current}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [current]);
  const stop = (e) => e.stopPropagation(); // the list scrolls itself (the crate's own handlers skip it too)
  return (
    <nav className="dig-rail" aria-label="Records in this crate"
      onPointerEnter={() => { over.current = true; }} onPointerLeave={() => { over.current = false; }}
      onWheel={stop}>
      <ol ref={list}>
        {records.map((t, i) => (
          <li key={`${t.id}-${i}`}>
            <button data-i={i} className={i === current ? 'on' : ''} onPointerEnter={() => onHover(i)} onFocus={() => onHover(i)} onClick={() => onPlay(i)}>
              <span className="dr-n">{i + 1}</span>
              <span className="dr-t"><b>{t.name}</b><i>{artistsOf(t)}</i></span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}

const isTyping = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);

export default function CrateDig() {
  const { playlist: crate, go, toast, saved } = useStore();
  const [records, setRecords] = useState(null);
  const flick = useMemo(() => createFlick({ count: 0 }), []);
  const [current, setCurrent] = useState(0);
  const el = useRef();

  useEffect(() => {
    if (!crate) return go('room');
    loadRecords(crate).then((r) => { flick.count = r.length; setRecords(r); }).catch((e) => toast(`Couldn’t open this crate: ${e.message}`));
  }, [crate, flick, go, toast]);

  const track = records?.[current];
  useEffect(() => { if (track) checkSaved(track).catch(() => {}); }, [track]);

  const playFrom = async (i) => {
    try {
      await playCrate(crate, records, i);
      toast(`Dropping the needle on “${records[i].name}”`);
      setTimeout(() => go('now'), 500);
    } catch (e) { toast(`Couldn’t play: ${e.message}`); }
  };

  useEffect(() => {
    const node = el.current;
    if (!node || !records) return;
    const onWheel = (e) => { if (e.target.closest('.dig-rail')) return; e.preventDefault(); flick.push(e.deltaY * 0.018); };
    let lastY = null, lastT = 0;
    const down = (e) => { if (e.target.closest('.dig-rail, button, a')) return; lastY = e.clientY; lastT = performance.now(); flick.grab(); };
    const move = (e) => {
      if (lastY == null) return;
      const now = performance.now();
      flick.drag((lastY - e.clientY) * 0.012, (now - lastT) / 1000);
      lastY = e.clientY; lastT = now;
    };
    const up = () => { if (lastY != null) flick.release(); lastY = null; };
    const onKey = (e) => {
      if (isTyping(e)) return;
      const cur = flick.target ?? Math.round(flick.pos);
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); flick.jumpTo(cur + 1); }
      if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); flick.jumpTo(cur - 1); }
      if (e.key === 'Enter') playFrom(cur);
      if (e.key === 'q' || e.key === 'Q') queueTrack(records[cur]).catch((err) => toast(err.message));
      if (e.key === 'Escape' || e.key === 'Backspace') go('room');
    };
    node.addEventListener('wheel', onWheel, { passive: false });
    node.addEventListener('pointerdown', down);
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    addEventListener('keydown', onKey);
    const t = setInterval(() => setCurrent(Math.min(records.length - 1, Math.max(0, Math.round(flick.pos)))), 80);
    return () => {
      node.removeEventListener('wheel', onWheel);
      node.removeEventListener('pointerdown', down);
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      removeEventListener('keydown', onKey);
      clearInterval(t);
    };
  }, [records]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!crate) return null;
  const liked = track ? saved[track.uri] : false;

  return (
    <div className="dig" ref={el}>
      {records && records.length > 0 && (
        <Canvas className="dig-canvas" dpr={[1, 1.75]} camera={{ fov: 42, position: [0.8, 2.7, 4.6] }}>
          <color attach="background" args={['#0d0b0a']} />
          <fog attach="fog" args={['#0d0b0a', 5, 11]} />
          <ambientLight intensity={0.45} />
          <hemisphereLight args={['#ffd9a8', '#1a120c', 0.6]} />
          <spotLight position={[0, 5, 3]} angle={0.5} penumbra={0.8} intensity={60} color="#ffd2a0" />
          <directionalLight position={[-3, 2, 4]} intensity={0.6} color="#9fb8ff" />
          <Rig flick={flick} />
          <CrateBox depth={Math.min(records.length, 30) * GAP + 0.3} />
          {records.map((t, i) => (
            <Record key={`${t.id}-${i}`} track={t} index={i} flick={flick} onPick={playFrom} />
          ))}
        </Canvas>
      )}

      {records?.length > 0 && <SongRail records={records} current={current} onHover={(i) => flick.jumpTo(i)} onPlay={playFrom} />}

      <div className="dig-top">
        <button className="ghost" onClick={() => go('room')}>← Back to the room</button>
        <div>
          <p className="eyebrow">Digging through</p>
          <h2 className="dig-name">{crate.name}</h2>
        </div>
        {records?.length > 0 && <button className="cta small" onClick={() => playFrom(0)}>Play this crate</button>}
      </div>

      {records && records.length === 0 && (
        <div className="dig-empty">
          <p>{crate.owned ? 'This crate is empty.' : 'Spotify only shows the songs in playlists you own or collaborate on, so this one stays sealed.'}</p>
          {crate.uri && <button className="cta" onClick={() => playCrate(crate, [], 0).then(() => go('now')).catch((e) => toast(e.message))}>Play it anyway</button>}
        </div>
      )}

      {track && (
        <aside className="dig-card" key={track.id}>
          <span className="dig-count">{current + 1} / {records.length}</span>
          <a className="dig-title" href={openUrl(track.uri)} target="_blank" rel="noreferrer">{track.name}</a>
          <p className="dig-artist">{artistsOf(track)}</p>
          <p className="dig-meta">{track.album?.name} · {mmss(track.duration_ms)}</p>
          <div className="dig-actions">
            <button className="cta small" onClick={() => playFrom(current)}>Play from here <kbd>↵</kbd></button>
            <button className="ghost" onClick={() => queueTrack(track).catch((e) => toast(e.message))}>Queue <kbd>Q</kbd></button>
            <button className={`ghost like ${liked ? 'on' : ''}`} onClick={() => setSaved(track, !liked).then(() => toast(liked ? 'Removed from Liked Songs' : 'Added to Liked Songs')).catch((e) => toast(e.message))} aria-label={liked ? 'Remove from Liked Songs' : 'Save to Liked Songs'}>♥</button>
          </div>
          <p className="dig-hint">Hover the list to flip · scroll or drag to flick · ↑ ↓ one at a time</p>
        </aside>
      )}
    </div>
  );
}
