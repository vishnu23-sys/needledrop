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
import { Lamps, AisleEnd, useNamePlate } from '../three/RoomDecor.jsx';
import { hoverCursor } from '../lib/cursor.js';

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
  const count = spotify.countOf(crate);
  const plate = useNamePlate(crate.name, crate.owned === false ? 'followed · play only' : count ? `${count} records` : '');
  const { position, rotation } = crateLayout(index);
  const cover = useCover(pickImage(crate.images), near);
  const printed = useMemo(() => (crate.liked ? printedSleeve('Liked Songs', 350) : null), [crate.liked]);
  const front = useRef();
  const wood = woodTexture();
  const backs = useMemo(() => {
    const r = mulberry32(index * 31 + 7);
    // Each record behind the front one leans a little differently, so their tops fan out.
    return Array.from({ length: 6 }, (_, i) => ({
      color: new THREE.Color().setHSL(r(), 0.25 + r() * 0.3, 0.25 + r() * 0.25),
      y: 0.55 + i * 0.022 + r() * 0.03,
      tilt: -0.34 + i * 0.045 + (r() - 0.5) * 0.08,
      x: (r() - 0.5) * 0.05,
      roll: (r() - 0.5) * 0.05,
    }));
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
      onPointerOver={(e) => { e.stopPropagation(); onHover(index); hoverCursor('Dig'); }}
      onPointerOut={() => { onHover(null); hoverCursor(null); }}
    >
      {plank([0, 0.03, 0], [W, 0.06, D])}
      {plank([-W / 2, H / 2, 0], [0.05, H, D])}
      {plank([W / 2, H / 2, 0], [0.05, H, D])}
      {plank([0, H / 2, -D / 2], [W, H, 0.05])}
      {plank([0, H * 0.3, D / 2], [W, H * 0.6, 0.05])}
      {backs.map((b, i) => (
        <Sleeve key={i} color={b.color} position={[b.x, b.y, -0.42 + i * 0.1]} rotation={[b.tilt, 0, b.roll]} />
      ))}
      {plate && (
        <mesh position={[0, H * 0.3, D / 2 + 0.028]}>
          <planeGeometry args={[0.96, 0.3]} />
          <meshStandardMaterial map={plate} transparent roughness={0.9} depthWrite={false} />
        </mesh>
      )}
      <group ref={front} position={[0, 0.18, 0.33]}>
        <Sleeve tex={cover ?? printed} color={backs[0].color} position={[0, 0.4, 0]} rotation={[0, 0, 0]} />
      </group>
    </group>
  );
}

function Rig({ rows, walk }) {
  const { camera, pointer } = useThree();
  useFrame((_, dt) => {
    const w = walk.current;
    w.pos += (w.target - w.pos) * (1 - Math.exp(-dt * 4));
    const z = 3.4 - w.pos * ROW;
    // Nearing the end of the aisle, look up from the crates to the counter and its neon sign.
    const end = Math.min(1, Math.max(0, 1 - (rows - 1 - w.pos) / 1.5));
    camera.position.set(pointer.x * 0.35, 1.7 + pointer.y * 0.15, z);
    camera.lookAt(pointer.x * 0.6, 0.35 + end * end * 0.75, z - 3.6);
  });
  return null;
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
        <Lamps rows={rows} walk={walk} row={row} />
        <Floor length={rows * ROW} />
        <AisleEnd length={rows * ROW} />
        {crates?.map((c, i) => (
          <Crate key={c.id} crate={c} index={i} near={Math.abs(crateLayout(i).row - row) < 4} hover={hovered === i} onHover={setHovered} onOpen={open} />
        ))}
      </Canvas>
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
