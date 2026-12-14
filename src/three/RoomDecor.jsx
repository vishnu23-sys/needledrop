// Set dressing for the record room: hanging lamps down the aisle, a listening counter with a neon
// sign at the far end, and the playlist names painted on the crates.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useStore } from '../store.js';
import { woodTexture } from './covers.js';

const LAMP_Y = 2.75;

// ---------- small canvas textures, made once ----------

let glowTex, fadeTex;
/** A soft round glow (for bulbs and the sign's halo). */
function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,0.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}
/** Bright at the top, gone at the bottom: the light cone under a lamp fades towards the floor. */
function fadeTexture() {
  if (fadeTex) return fadeTex;
  const c = document.createElement('canvas'); c.width = 4; c.height = 128;
  const g = c.getContext('2d');
  const r = g.createLinearGradient(0, 0, 0, 128);
  r.addColorStop(0, '#fff'); r.addColorStop(0.35, '#777'); r.addColorStop(1, '#000');
  g.fillStyle = r; g.fillRect(0, 0, 4, 128);
  fadeTex = new THREE.CanvasTexture(c);
  return fadeTex;
}

// ---------- lamps ----------

/** Dust drifting slowly up through a lamp's light. */
function Dust({ seed }) {
  const ref = useRef();
  const geo = useMemo(() => {
    let s = seed * 9301 + 49297;
    const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    const n = 46, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const y = rnd() * 2.3, r = Math.sqrt(rnd()) * (0.3 + y * 0.5); // wider lower down, like the cone
      const a = rnd() * Math.PI * 2;
      pos.set([Math.cos(a) * r, -y - 0.2, Math.sin(a) * r * 0.8], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return g;
  }, [seed]);
  useFrame((_, dt) => {
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let y = p.getY(i) + dt * 0.05;
      if (y > -0.2) y -= 2.3;
      p.setY(i, y);
      p.setX(i, p.getX(i) + Math.sin(y * 3 + i) * dt * 0.02);
    }
    p.needsUpdate = true;
    if (ref.current) ref.current.rotation.y += dt * 0.03;
  });
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <points ref={ref} geometry={geo}>
      <pointsMaterial map={glowTexture()} color="#ffd9a0" size={0.035} transparent opacity={0.55} depthWrite={false} blending={THREE.AdditiveBlending} sizeAttenuation />
    </points>
  );
}

function Lamp({ z, index }) {
  return (
    <group position={[0, LAMP_Y, z]}>
      {/* cord up into the dark */}
      <mesh position={[0, 1.0, 0]}>
        <cylinderGeometry args={[0.008, 0.008, 1.7, 6]} />
        <meshBasicMaterial color="#0c0a09" />
      </mesh>
      {/* shade: dark metal outside, lit warm inside */}
      <mesh>
        <cylinderGeometry args={[0.1, 0.36, 0.3, 32, 1, true]} />
        <meshStandardMaterial color="#2b2420" metalness={0.6} roughness={0.38} side={THREE.FrontSide} />
      </mesh>
      <mesh>
        <cylinderGeometry args={[0.099, 0.355, 0.3, 32, 1, true]} />
        <meshBasicMaterial color="#ffcf8f" side={THREE.BackSide} toneMapped={false} />
      </mesh>
      {/* the bulb and its glow */}
      <mesh position={[0, -0.12, 0]}>
        <sphereGeometry args={[0.065, 16, 12]} />
        <meshBasicMaterial color="#fff4dc" toneMapped={false} />
      </mesh>
      <sprite position={[0, -0.16, 0]} scale={[1.3, 1.3, 1]}>
        <spriteMaterial map={glowTexture()} color="#ffb766" transparent opacity={0.6} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      {/* the cone of light falling to the floor */}
      <mesh position={[0, -0.15 - 1.22, 0]}>
        <cylinderGeometry args={[0.34, 1.5, 2.44, 40, 1, true]} />
        <meshBasicMaterial color="#ffbf73" alphaMap={fadeTexture()} transparent opacity={0.085} depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} />
      </mesh>
      <Dust seed={index + 1} />
    </group>
  );
}

/**
 * A lamp over every row of crates. Only three real lights follow you down the aisle (lights are
 * costly), sitting under the lamps nearest you and fading in and out as you walk.
 */
export function Lamps({ rows, walk, row }) {
  const lights = [useRef(), useRef(), useRef()];
  const ROW = 2.3;
  useFrame(() => {
    const pos = walk.current.pos, f = Math.floor(pos), frac = pos - f;
    const weights = [1 - frac, 1, frac];
    lights.forEach((l, i) => {
      if (!l.current) return;
      const r = f + i;
      l.current.position.set(0, LAMP_Y - 0.25, -r * ROW);
      l.current.intensity = r < rows ? 15 * weights[i] : 0;
    });
  });
  const near = (r) => Math.abs(r - row) < 6; // don't build lamps far down a long aisle
  return (
    <>
      <ambientLight intensity={0.16} />
      <hemisphereLight args={['#ffd9a8', '#1a120c', 0.28]} />
      {lights.map((l, i) => (
        <pointLight key={i} ref={l} color="#ffc98a" distance={7} decay={1.5} castShadow={i === 1} shadow-mapSize={[512, 512]} />
      ))}
      {Array.from({ length: rows }, (_, r) => (near(r) ? <Lamp key={r} z={-r * ROW} index={r} /> : null))}
    </>
  );
}

// ---------- the far end of the aisle ----------

/** The neon "Needledrop" sign: the logo and the name drawn as glowing tubes. */
function neonTexture() {
  const c = document.createElement('canvas'); c.width = 1200; c.height = 300;
  const g = c.getContext('2d');
  const tube = (draw, width) => {
    for (const [color, blur, w] of [['#ff7a1f', 40, width + 6], ['#ffa24a', 18, width + 2], ['#ffe6bf', 4, width * 0.55]]) {
      g.save(); g.strokeStyle = color; g.shadowColor = '#ff8a2a'; g.shadowBlur = blur; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round';
      draw(); g.restore();
    }
  };
  // the logo: a drop with a record in it
  g.save(); g.translate(40, 22); g.scale(3.9, 3.9);
  const drop = new Path2D('M32 1.5C34 9 55 26 55 39A23 23 0 0 1 9 39C9 26 30 9 32 1.5Z');
  tube(() => g.stroke(drop), 1.6);
  tube(() => { g.beginPath(); g.arc(32, 39, 12, 0, Math.PI * 2); g.stroke(); }, 1.2);
  tube(() => { g.beginPath(); g.arc(32, 39, 3, 0, Math.PI * 2); g.stroke(); }, 1.1);
  g.restore();
  // the name
  g.font = '600 168px Fraunces, Georgia, serif';
  g.textBaseline = 'middle';
  tube(() => g.strokeText('Needledrop', 300, 160), 5);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function NeonSign({ z }) {
  const mat = useRef();
  const [tex, setTex] = useState(null);
  useEffect(() => {
    let t;
    document.fonts.load('600 168px Fraunces').catch(() => {}).then(() => { t = neonTexture(); setTex(t); });
    return () => t?.dispose();
  }, []);
  // Flickers on like a real tube, then hums with the odd stutter.
  const born = useRef(performance.now());
  useFrame(() => {
    if (!mat.current) return;
    const age = (performance.now() - born.current) / 1000;
    let o = 0.95 + Math.sin(age * 31) * 0.02;
    if (age < 1.2) o = [0, 0.9, 0.1, 1, 0.2, 0.95, 1][Math.floor(age * 6)] ?? 1;
    else if (Math.random() < 0.004) o = 0.45;
    mat.current.opacity = o;
  });
  if (!tex) return null;
  return (
    <group position={[0, 2.12, z + 0.04]}>
      <sprite position={[0, 0, -0.01]} scale={[4.4, 1.9, 1]}>
        <spriteMaterial map={glowTexture()} color="#ff8a35" transparent opacity={0.22} depthWrite={false} blending={THREE.AdditiveBlending} fog={false} />
      </sprite>
      <mesh>
        <planeGeometry args={[3.0, 0.75]} />
        <meshBasicMaterial ref={mat} map={tex} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} fog={false} />
      </mesh>
    </group>
  );
}

/** The listening counter: a turntable that spins while music plays, between two speakers. */
function Counter({ z }) {
  const platter = useRef();
  const playing = useStore((s) => !!s.state && !s.state.paused);
  const wood = woodTexture();
  useFrame((_, dt) => { if (platter.current && playing) platter.current.rotation.y -= dt * 3.5; });
  return (
    <group position={[0, 0, z + 0.6]}>
      <mesh position={[0, 0.48, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.8, 0.96, 0.7]} />
        <meshStandardMaterial map={wood} color="#8a6a4c" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.985, 0]} receiveShadow>
        <boxGeometry args={[2.95, 0.05, 0.8]} />
        <meshStandardMaterial color="#2e221a" roughness={0.6} />
      </mesh>
      {/* turntable */}
      <mesh position={[0, 1.055, 0]} castShadow>
        <boxGeometry args={[0.95, 0.09, 0.68]} />
        <meshStandardMaterial color="#1b1714" metalness={0.3} roughness={0.5} />
      </mesh>
      <group ref={platter} position={[-0.1, 1.11, 0]}>
        <mesh><cylinderGeometry args={[0.3, 0.3, 0.02, 48]} /><meshStandardMaterial color="#0b0a0a" roughness={0.3} metalness={0.2} /></mesh>
        <mesh position={[0, 0.011, 0]}><cylinderGeometry args={[0.1, 0.1, 0.002, 32]} /><meshStandardMaterial color="#e8a54b" roughness={0.7} /></mesh>
        <mesh position={[0.17, 0.012, 0]}><boxGeometry args={[0.1, 0.002, 0.012]} /><meshBasicMaterial color="#3a3530" /></mesh>
      </group>
      <group position={[0.33, 1.13, -0.2]} rotation={[0, 0.55, 0]}>
        <mesh><cylinderGeometry args={[0.035, 0.035, 0.05, 16]} /><meshStandardMaterial color="#b8b2aa" metalness={0.8} roughness={0.3} /></mesh>
        <mesh position={[0, 0.03, 0.22]}><boxGeometry args={[0.018, 0.018, 0.44]} /><meshStandardMaterial color="#c9c3ba" metalness={0.8} roughness={0.25} /></mesh>
      </group>
      {/* speakers */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 1.15, 1.31, 0]}>
          <mesh castShadow><boxGeometry args={[0.42, 0.6, 0.4]} /><meshStandardMaterial color="#1e1915" roughness={0.7} /></mesh>
          {[0.1, -0.12].map((y, k) => (
            <mesh key={k} position={[0, y, 0.201]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[k ? 0.13 : 0.06, k ? 0.13 : 0.06, 0.01, 32]} />
              <meshStandardMaterial color="#0d0b0a" roughness={0.9} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

/** What waits at the end of the aisle: a back wall, the counter and the sign, lit orange. */
export function AisleEnd({ length }) {
  const z = -length;
  return (
    <>
      <mesh position={[0, 2, z]}>
        <planeGeometry args={[7.2, 4]} />
        <meshStandardMaterial color="#17110d" roughness={1} />
      </mesh>
      <Counter z={z} />
      <NeonSign z={z} />
      <pointLight position={[0, 1.9, z + 0.9]} color="#ff9a4a" intensity={7} distance={5} decay={1.6} />
    </>
  );
}

// ---------- names painted on the crates ----------

/** The playlist name stencilled on a crate's front plank, a little worn. */
export function useNamePlate(name, sub) {
  const [tex, setTex] = useState(null);
  useEffect(() => {
    let t, live = true;
    document.fonts.load('600 60px "Space Grotesk"').catch(() => {}).then(() => {
      if (!live) return;
      const c = document.createElement('canvas'); c.width = 512; c.height = 160;
      const g = c.getContext('2d');
      const text = (name || 'Untitled').toUpperCase();
      let size = 60;
      g.font = `600 ${size}px "Space Grotesk", system-ui, sans-serif`;
      while (size > 26 && g.measureText(text).width > 470) { size -= 2; g.font = `600 ${size}px "Space Grotesk", system-ui, sans-serif`; }
      let shown = text;
      while (g.measureText(shown).width > 470 && shown.length > 3) shown = `${shown.slice(0, -2)}…`;
      g.fillStyle = 'rgba(246,234,214,0.9)'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(shown, 256, sub ? 62 : 80);
      if (sub) { g.font = '500 24px "JetBrains Mono", monospace'; g.fillStyle = 'rgba(246,234,214,0.55)'; g.fillText(sub.toUpperCase(), 256, 118); }
      // wear: knock small flecks out of the paint
      g.globalCompositeOperation = 'destination-out';
      let s = name.length * 7919 + 17;
      const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < 260; i++) { g.globalAlpha = 0.3 + rnd() * 0.7; g.fillRect(rnd() * 512, rnd() * 160, 1 + rnd() * 3, 1 + rnd() * 2); }
      t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      setTex(t);
    });
    return () => { live = false; t?.dispose(); };
  }, [name, sub]);
  return tex;
}
