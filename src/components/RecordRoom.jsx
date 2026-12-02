// The record room: your playlists as crates down both sides of an aisle.
// Scroll (or drag) to walk down it; hover a crate to peek; click to dig through it.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useStore } from '../store.js';
import { loadCrates } from '../library.js';
import { spotify } from '../spotify/api.js';
import { pickImage, printedSleeve, useCover, woodTexture } from '../three/covers.js';
import { mulberry32 } from '../lib/random.js';
import MapMaterial from '../three/MapMaterial.jsx';
import { useRecords } from '../hooks/useRecords.js';
import { artistsOf } from '../lib/format.js';

const ROW = 2.3;        // distance between rows of crates
const SIDE_X = 1.6;     // how far crates sit from the middle of the aisle
const W = 1.25, D = 1.1, H = 0.55; // crate size

export const crateLayout = (i) => {
  const side = i % 2 === 0 ? -1 : 1;
  const row = Math.floor(i / 2);
  return { side, row, position: [side * SIDE_X, 0, -row * ROW], rotation: [0, -side * 0.5, 0] };
};

function Sleeve({ tex, color, position, rotation }) {
  return (
    <mesh position={position} rotation={rotation} castShadow>
      <boxGeometry args={[1.05, 1.05, 0.02]} />
      <meshStandardMaterial attach="material-0" color={color} />
      <meshStandardMaterial attach="material-1" color={color} />
      <meshStandardMaterial attach="material-2" color={color} />
      <meshStandardMaterial attach="material-3" color={color} />
      <MapMaterial attach="material-4" map={tex} color={tex ? '#fff' : color} roughness={0.6} />
      <meshStandardMaterial attach="material-5" color={color} roughness={0.9} />
    </mesh>
  );
}

function Crate({ crate, index, near, hover, onHover, onOpen }) {
  const { position, rotation } = crateLayout(index);
  const cover = useCover(pickImage(crate.images), near);
  const printed = useMemo(() => (crate.liked ? printedSleeve('Liked Songs', 350) : null), [crate.liked]);
  const front = useRef();
  const wood = woodTexture();
  const backs = useMemo(() => {
    const r = mulberry32(index * 31 + 7);
    return Array.from({ length: 5 }, () => new THREE.Color().setHSL(r(), 0.25 + r() * 0.3, 0.25 + r() * 0.25));
  }, [index]);

  useFrame((_, dt) => {
    const k = 1 - Math.exp(-dt * 10);
    front.current.position.y += ((hover ? 0.42 : 0.18) - front.current.position.y) * k;
    front.current.rotation.x += ((hover ? 0.05 : -0.18) - front.current.rotation.x) * k;
  });

  const plank = (pos, size) => (
    <mesh position={pos} castShadow receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial map={wood} color="#c9a27a" roughness={0.85} />
    </mesh>
  );

  return (
    <group
      position={position}
      rotation={rotation}
      onClick={(e) => { e.stopPropagation(); onOpen(crate); }}
      onPointerOver={(e) => { e.stopPropagation(); onHover(index); document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { onHover(null); document.body.style.cursor = ''; }}
    >
      {plank([0, 0.03, 0], [W, 0.06, D])}
      {plank([-W / 2, H / 2, 0], [0.05, H, D])}
      {plank([W / 2, H / 2, 0], [0.05, H, D])}
      {plank([0, H / 2, -D / 2], [W, H, 0.05])}
      {plank([0, H * 0.3, D / 2], [W, H * 0.6, 0.05])}
      {backs.map((c, i) => (
        <Sleeve key={i} color={c} position={[0, 0.58, -0.4 + i * 0.12]} rotation={[-0.22, 0, 0]} />
      ))}
      <group ref={front} position={[0, 0.18, 0.33]}>
        <Sleeve tex={cover ?? printed} color={backs[0]} position={[0, 0.4, 0]} rotation={[0, 0, 0]} />
      </group>
    </group>
  );
}

// Positions the DOM name labels over their crates each frame (plain DOM, no nested React roots).
const anchor = new THREE.Vector3();
function LabelProjector({ count, labels, walk }) {
  useFrame(({ camera, size }) => {
    for (let i = 0; i < count; i++) {
      const el = labels.current[i];
      if (!el) continue;
      const { position, row } = crateLayout(i);
      const ahead = row - walk.current.pos;
      anchor.set(position[0] * 0.92, 1.38, position[2] + 0.1).project(camera);
      const visible = anchor.z < 1 && ahead > -0.6 && ahead < 1.7; // just this row and the next
      const far = Math.min(1, Math.max(0, ahead));
      el.style.opacity = visible ? String(Math.max(0, Math.min(1, 1.15 - Math.abs(ahead) * 0.6))) : '0';
      el.style.transform = `translate(-50%, -100%) translate(${((anchor.x + 1) / 2) * size.width}px, ${((1 - anchor.y) / 2) * size.height}px) scale(${1 - far * 0.3})`;
    }
  });
  return null;
}

function Rig({ rows, walk }) {
  const { camera, pointer } = useThree();
  useFrame((_, dt) => {
    const w = walk.current;
    w.pos += (w.target - w.pos) * (1 - Math.exp(-dt * 4));
    const z = 3.4 - w.pos * ROW;
    camera.position.set(pointer.x * 0.35, 1.7 + pointer.y * 0.15, z);
    camera.lookAt(pointer.x * 0.6, 0.35, z - 3.6);
  });
  return null;
}

function Lights({ walk }) {
  const a = useRef(), b = useRef();
  useFrame(() => {
    const z = 3.4 - walk.current.pos * ROW;
    a.current.position.set(0, 2.6, z - 2.2);
    b.current.position.set(0, 2.6, z - 6);
  });
  return (
    <>
      <ambientLight intensity={0.35} />
      <hemisphereLight args={['#ffd9a8', '#1a120c', 0.5]} />
      <pointLight ref={a} intensity={14} distance={9} decay={1.6} color="#ffc98a" castShadow />
      <pointLight ref={b} intensity={9} distance={9} decay={1.6} color="#ffb070" />
    </>
  );
}

function Floor({ length }) {
  const tex = useMemo(() => {
    const t = woodTexture().clone();
    t.needsUpdate = true;
    t.repeat.set(4, length / 2);
    return t;
  }, [length]);
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -length / 2 + 6]} receiveShadow>
        <planeGeometry args={[9, length + 12]} />
        <meshStandardMaterial map={tex} color="#4a3626" roughness={0.9} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 3.6, 2, -length / 2 + 6]} rotation={[0, -s * Math.PI / 2, 0]}>
          <planeGeometry args={[length + 12, 4]} />
          <meshStandardMaterial color="#17110d" roughness={1} />
        </mesh>
      ))}
    </>
  );
}

/** Hover a crate: a card with the first few records inside, without opening it. */
function RoomPeek({ crate, side }) {
  const { tracks, loading } = useRecords(crate, 180);
  if (!crate) return null;
  const all = Math.max(spotify.countOf(crate), tracks?.length ?? 0);
  const few = tracks?.slice(0, 6) ?? [];
  return (
    <div className={`room-peek ${side < 0 ? 'right' : ''}`} key={crate.id}>
      <p className="eyebrow">Inside</p>
      <strong>{crate.name}</strong>
      {loading && <p className="rp-note">Flipping through…</p>}
      {tracks && tracks.length === 0 && <p className="rp-note">{crate.owned ? 'Empty crate.' : 'Sealed: Spotify only lists playlists you own. Click to play it anyway.'}</p>}
      <ol>
        {few.map((t, i) => (
          <li key={`${t.id}-${i}`}>
            <img src={t.album?.images?.at(-1)?.url} alt="" />
            <span><b>{t.name}</b><i>{artistsOf(t)}</i></span>
          </li>
        ))}
      </ol>
      {all > few.length && few.length > 0 && <p className="rp-note">+ {(all - few.length).toLocaleString('en')} more · click to dig</p>}
    </div>
  );
}

export default function RecordRoom() {
  const [crates, setCrates] = useState(null);
  const { go, toast } = useStore();
  const walk = useRef({ pos: 0, target: 0 });
  const [row, setRow] = useState(0);
  const [hovered, setHovered] = useState(null);
  const labels = useRef([]);
  const rows = crates ? Math.ceil(crates.length / 2) : 1;

  useEffect(() => { loadCrates().then(setCrates).catch((e) => toast(`Couldn’t load your playlists: ${e.message}`)); }, [toast]);

  // Scroll or drag to walk; track which row we're on so far-away crates stay unloaded.
  const el = useRef();
  useEffect(() => {
    const node = el.current;
    if (!node) return;
    const clamp = (v) => Math.max(0, Math.min(rows - 1, v));
    const onWheel = (e) => { e.preventDefault(); walk.current.target = clamp(walk.current.target + e.deltaY * 0.0045); };
    let lastY = null;
    const down = (e) => { if (e.pointerType !== 'mouse') lastY = e.clientY; };
    const move = (e) => { if (lastY == null) return; walk.current.target = clamp(walk.current.target + (lastY - e.clientY) * 0.01); lastY = e.clientY; };
    const up = () => { lastY = null; };
    const onKey = (e) => {
      if (e.key === 'ArrowDown' || e.key === 'PageDown') walk.current.target = clamp(walk.current.target + 1);
      if (e.key === 'ArrowUp' || e.key === 'PageUp') walk.current.target = clamp(walk.current.target - 1);
    };
    node.addEventListener('wheel', onWheel, { passive: false });
    node.addEventListener('pointerdown', down);
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    addEventListener('keydown', onKey);
    const t = setInterval(() => setRow(Math.round(walk.current.pos)), 200);
    return () => {
      node.removeEventListener('wheel', onWheel);
      node.removeEventListener('pointerdown', down);
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      removeEventListener('keydown', onKey);
      clearInterval(t);
    };
  }, [rows]);

  const open = (crate) => go('crate', { playlist: crate });

  return (
    <div className="room" ref={el}>
      <Canvas shadows dpr={[1, 1.75]} camera={{ fov: 50, position: [0, 1.7, 3.4] }} onCreated={(st) => { if (import.meta.env.DEV) window.__room = st; }}>
        <color attach="background" args={['#0d0b0a']} />
        <fog attach="fog" args={['#0d0b0a', 5, 16]} />
        <Rig rows={rows} walk={walk} />
        <Lights walk={walk} />
        <Floor length={rows * ROW} />
        {crates?.map((c, i) => (
          <Crate key={c.id} crate={c} index={i} near={Math.abs(crateLayout(i).row - row) < 4} hover={hovered === i} onHover={setHovered} onOpen={open} />
        ))}
        <LabelProjector count={crates?.length ?? 0} labels={labels} walk={walk} />
      </Canvas>
      <div className="room-labels" aria-hidden="true">
        {crates?.map((c, i) => {
          const count = spotify.countOf(c);
          return (
            <div key={c.id} ref={(el) => { labels.current[i] = el; }} className={`crate-label ${hovered === i ? 'on' : ''}`} style={{ opacity: 0 }}>
              <strong>{c.name}</strong>
              <span>{c.owned === false ? 'followed · play only' : count ? `${count} records` : 'records'}</span>
            </div>
          );
        })}
      </div>
      <RoomPeek crate={hovered != null ? crates?.[hovered] : null} side={hovered != null ? crateLayout(hovered).side : 1} />
      <div className="room-hud">
        <p className="eyebrow">Your record room</p>
        <p className="room-hint">{crates ? `${crates.length} crates · scroll to walk the aisle · click a crate to dig` : 'Stacking your crates…'}</p>
      </div>
      {crates && rows > 1 && (
        <div className="room-progress" aria-hidden="true">
          <span style={{ height: `${((row + 1) / rows) * 100}%` }} />
        </div>
      )}
    </div>
  );
}
