// Crate digging: flick through a playlist's records with momentum.
// Records you've passed tip forward; the current one stands up. Enter or click plays from it.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { useStore } from '../store.js';
import { loadRecords, playCrate, queueTrack, setSaved, checkSaved, shuffleCrate } from '../library.js';
import { createFlick } from '../lib/flick.js';
import { createScrub } from '../lib/scrub.js';
import { artistsOf, isPlayable, mmss, openUrl } from '../lib/format.js';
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
    // Look down into the crate from above the front, a bit to the right so the info card has room.
    const cx = 0.8 + pointer.x * 0.2;
    camera.position.x += (cx - camera.position.x) * (1 - Math.exp(-dt * 3));
    camera.lookAt(0.8, 1.0, -0.7);
  });
  return null;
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

  const shuffle = () => shuffleCrate(crate, records ?? []).then(() => setTimeout(() => go('now'), 500)).catch((e) => toast(`Couldn’t shuffle: ${e.message}`));

  const playFrom = async (i, opts) => {
    try {
      await playCrate(crate, records, i, opts);
      toast(`Dropping the needle on “${records[i].name}”`);
      setTimeout(() => go('now'), 500);
    } catch (e) { toast(`Couldn’t play: ${e.message}`); }
  };

  useEffect(() => {
    const node = el.current;
    if (!node || !records) return;
    // Scroll: one record per wheel notch (trackpads add up to the same), no runaway momentum.
    const wheel = createScrub(90);
    const onWheel = (e) => {
      e.preventDefault();
      const n = wheel.feed(e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY);
      if (n) flick.jumpTo((flick.target ?? Math.round(flick.pos)) + Math.sign(n) * Math.min(Math.abs(n), 3));
    };
    let lastY = null, lastT = 0;
    const down = (e) => { if (e.target.closest('button, a, .dig-card')) return; lastY = e.clientY; lastT = performance.now(); flick.grab(); };
    // Hover to flip: moving the mouse up and down over the crate walks through the records,
    // no click or scroll needed (down = forward, like the wheel).
    const scrub = createScrub(48);
    let hoverY = null, hoverX = null;
    const overCrate = (e) => node.contains(e.target) && !e.target.closest('button, a, .dig-card, .dig-top');
    const move = (e) => {
      if (lastY == null) {
        if (e.pointerType === 'touch' || e.buttons || !overCrate(e)) { hoverY = null; scrub.reset(); return; }
        if (hoverY != null) {
          const n = scrub.feed(e.clientY - hoverY, e.clientX - hoverX);
          if (n) flick.jumpTo((flick.target ?? Math.round(flick.pos)) + Math.sign(n));
        }
        hoverY = e.clientY; hoverX = e.clientX;
        return;
      }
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
    const t = setInterval(() => setCurrent(Math.min(records.length - 1, Math.max(0, Math.round(flick.target ?? flick.pos)))), 80);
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

      <div className="dig-top">
        <button className="ghost" onClick={() => go('room')}>← Back to the room</button>
        <div>
          <p className="eyebrow">Digging through</p>
          <h2 className="dig-name">{crate.name}</h2>
        </div>
        {records?.length > 0 && (
          <div className="dig-play">
            <button className="ghost" onClick={shuffle} title="Shuffle play this crate">⤨ Shuffle</button>
            <button className="cta small" onClick={() => playFrom(0, { exact: false })}>Play this crate</button>
          </div>
        )}
      </div>

      {records && records.length === 0 && (
        <div className="dig-empty">
          <p>{crate.owned ? 'This crate is empty.' : 'Spotify only shows the songs in playlists you own or collaborate on, so this one stays sealed.'}</p>
          {crate.uri && (
            <div className="dig-play">
              <button className="ghost" onClick={shuffle}>⤨ Shuffle it</button>
              <button className="cta" onClick={() => playCrate(crate, [], 0).then(() => go('now')).catch((e) => toast(e.message))}>Play it anyway</button>
            </div>
          )}
        </div>
      )}

      {track && (
        <aside className="dig-card" key={track.id}>
          <span className="dig-count">{current + 1} / {records.length}</span>
          <a className="dig-title" href={openUrl(track.uri)} target="_blank" rel="noreferrer">{track.name}</a>
          <p className="dig-artist">{artistsOf(track)}</p>
          <p className="dig-meta">{track.album?.name} · {mmss(track.duration_ms)}</p>
          {!isPlayable(track) && <p className="dig-dead">Spotify can’t play this one on your account (not available in your region).</p>}
          <div className="dig-actions">
            <button className="cta small" disabled={!isPlayable(track)} onClick={() => playFrom(current)}>Play from here <kbd>↵</kbd></button>
            <button className="ghost" disabled={!isPlayable(track)} onClick={() => queueTrack(track).catch((e) => toast(e.message))}>Queue <kbd>Q</kbd></button>
            <button className={`ghost like ${liked ? 'on' : ''}`} onClick={() => setSaved(track, !liked).then(() => toast(liked ? 'Removed from Liked Songs' : 'Added to Liked Songs')).catch((e) => toast(e.message))} aria-label={liked ? 'Remove from Liked Songs' : 'Save to Liked Songs'}>♥</button>
          </div>
          <p className="dig-hint">Move the mouse over the crate to flip · scroll to flick · ↑ ↓ one at a time</p>
        </aside>
      )}
    </div>
  );
}
