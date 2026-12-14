// Your top songs as a ribbon of covers twisting through space (an image-ribbon carousel).
// It drifts on its own; drag to fling it, hover a cover to lift it out, click to play.
// Each cover stays a flat, untouched card: the ribbon twists, the artwork doesn't.
import { useEffect, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { useCover, pickImage } from '../three/covers.js';
import MapMaterial from '../three/MapMaterial.jsx';
import { artistsOf } from '../lib/format.js';
import { hoverCursor } from '../lib/cursor.js';

const GAP = 1.1;     // space between covers along the ribbon (nearly touching, like one strip)
const DRIFT = 0.32;  // units per second when left alone

function Card({ track, index, count, flow, hovered, setHovered, onPick }) {
  const ref = useRef(), front = useRef(), back = useRef();
  const lift = useRef(0);
  const tex = useCover(pickImage(track.album?.images), true);
  useFrame(() => {
    const L = count * GAP;
    let u = index * GAP - flow.current.offset;
    u = (((u % L) + L) % L) - L / 2; // wrap round: the ribbon is endless
    lift.current += ((hovered === index ? 1 : 0) - lift.current) * 0.14;
    const l = lift.current;
    const g = ref.current;
    // The strip waves up and down, swings toward you and away, and twists along its length.
    g.position.set(u, Math.sin(u * 0.38) * 0.55 + l * 0.1, Math.cos(u * 0.33) * 0.8 - 0.8 + l * 0.9);
    // The twist rocks within about ±65°, so every cover still faces you while the strip turns.
    g.rotation.set(Math.sin(u * 0.3) * 1.15 * (1 - l), Math.sin(u * 0.33) * 0.32 * (1 - l), Math.sin(u * 0.38) * 0.18 * (1 - l));
    g.scale.setScalar(1 + l * 0.1);
    const fade = Math.max(0, Math.min(1, (L / 2 - Math.abs(u)) / 1.6));
    front.current.opacity = fade;
    back.current.opacity = fade;
    g.visible = fade > 0.01;
  });
  return (
    <group ref={ref}
      onPointerOver={(e) => { e.stopPropagation(); setHovered(index); hoverCursor('Play'); }}
      onPointerOut={() => { setHovered((h) => (h === index ? null : h)); hoverCursor(null); }}
      onClick={(e) => { e.stopPropagation(); if (!flow.current.dragged) onPick(track); }}>
      <mesh>
        <planeGeometry args={[1, 1]} />
        <MapMaterial ref={front} map={tex} color={tex ? '#ffffff' : '#3a332d'} roughness={0.55} transparent />
      </mesh>
      <mesh rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[1, 1]} />
        <meshStandardMaterial ref={back} color="#1d1916" roughness={0.9} transparent />
      </mesh>
    </group>
  );
}

function Drift({ flow, hovered }) {
  useFrame((_, dt) => {
    const f = flow.current;
    if (!f.held) {
      const target = hovered != null ? 0.04 : DRIFT; // slow right down so you can click
      f.vel += (target - f.vel) * Math.min(1, dt * 1.6);
      f.offset += f.vel * dt;
    }
  });
  return null;
}

export default function CoverRibbon({ tracks, onPick }) {
  const [hovered, setHovered] = useState(null);
  const flow = useRef({ offset: 0, vel: DRIFT, held: false, dragged: false });
  const box = useRef();

  // Drag to fling the ribbon sideways.
  useEffect(() => {
    const el = box.current;
    let lastX = null, lastT = 0, moved = 0;
    const down = (e) => { lastX = e.clientX; lastT = performance.now(); moved = 0; flow.current.held = true; flow.current.dragged = false; };
    const move = (e) => {
      if (lastX == null) return;
      const now = performance.now(), dx = e.clientX - lastX;
      const units = -dx * (14 / el.clientWidth);
      flow.current.offset += units;
      flow.current.vel = units / Math.max(0.008, (now - lastT) / 1000);
      moved += Math.abs(dx);
      if (moved > 6) flow.current.dragged = true;
      lastX = e.clientX; lastT = now;
    };
    const up = () => { if (lastX == null) return; lastX = null; flow.current.held = false; setTimeout(() => { flow.current.dragged = false; }, 0); };
    el.addEventListener('pointerdown', down);
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    return () => { el.removeEventListener('pointerdown', down); removeEventListener('pointermove', move); removeEventListener('pointerup', up); };
  }, []);

  const shown = hovered != null ? tracks[hovered] : null;
  return (
    <div className="ribbon" ref={box}>
      <Canvas className="ribbon-canvas" dpr={[1, 1.75]} camera={{ fov: 40, position: [0, 0.1, 4.6] }}>
        <ambientLight intensity={1.1} />
        <directionalLight position={[2, 3, 5]} intensity={1.6} color="#fff1dc" />
        <directionalLight position={[-4, -2, 2]} intensity={0.5} color="#9fb8ff" />
        <Drift flow={flow} hovered={hovered} />
        <group rotation={[0, 0, -0.13]}>{/* a slight diagonal, like the strip is flying past */}
          {tracks.map((t, i) => (
            <Card key={`${t.id}-${i}`} track={t} index={i} count={tracks.length} flow={flow} hovered={hovered} setHovered={setHovered} onPick={onPick} />
          ))}
        </group>
      </Canvas>
      <p className={`ribbon-caption ${shown ? 'on' : ''}`} aria-live="polite">
        {shown ? <><strong>#{hovered + 1} · {shown.name}</strong> <span>{artistsOf(shown)} · click to play</span></> : <span>Drag to spin · hover a cover · click to play</span>}
      </p>
    </div>
  );
}
