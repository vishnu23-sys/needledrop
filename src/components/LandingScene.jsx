// The landing page's turntable, put together by scrolling (3D product flip + exploded-view reels).
// The sleeve turns and the record slides out of it; the parts of a turntable fly in from an exploded
// view and assemble underneath; the record lands on the platter and the needle drops.
// `progress.current.target` (0..1) comes from the page's scroll; it's eased here.
import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows } from '@react-three/drei';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { grooveTexture } from '../three/textures.js';

const clamp01 = (x) => Math.min(1, Math.max(0, x));
/** 0 before `a`, 1 after `b`, eased in between. */
const seg = (p, a, b) => { const t = clamp01((p - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

function labelTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(200, 180, 20, 256, 256, 260);
  r.addColorStop(0, '#f7c66d'); r.addColorStop(1, '#c0582c');
  g.fillStyle = r; g.beginPath(); g.arc(256, 256, 256, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(40,16,6,0.35)'; g.lineWidth = 3; g.beginPath(); g.arc(256, 256, 232, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#2a1408'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '600 62px Fraunces, Georgia, serif'; g.fillText('Needledrop', 256, 186);
  g.font = '500 22px "JetBrains Mono", monospace'; g.fillText('SIDE A · 33⅓ RPM', 256, 334);
  g.fillStyle = '#0d0b0a'; g.beginPath(); g.arc(256, 256, 14, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** Soft studio reflections for the metal parts, made locally (no HDR download). */
function Reflections() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl);
    const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env; scene.environmentIntensity = 0.45;
    return () => { scene.environment = null; env.dispose(); pm.dispose(); };
  }, [gl, scene]);
  return null;
}

function Turntable({ progress, cover }) {
  const group = useRef(), sleeve = useRef(), rec = useRef(), disc = useRef();
  const plinth = useRef(), platter = useRef(), pivot = useRef(), arm = useRef(), led = useRef();
  const fading = useRef([]), sleeveMats = useRef([]);
  const keep = (list) => (m) => { if (m && !list.current.includes(m)) list.current.push(m); };
  const groove = grooveTexture();
  const label = useMemo(labelTexture, []);
  const art = useMemo(() => {
    if (!cover) return null;
    const t = new THREE.TextureLoader().load(cover);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [cover]);

  useFrame((state, dt) => {
    const pr = progress.current;
    pr.smooth += (pr.target - pr.smooth) * (1 - Math.exp(-dt * 5));
    const p = pr.smooth, t = state.clock.elapsedTime, wide = state.size.width > 860;
    const a = seg(p, 0.03, 0.3);      // the sleeve turns to face you, the record slides out
    const b1 = seg(p, 0.3, 0.5);      // the sleeve leaves; the record lies flat above the platter
    const b2 = seg(p, 0.48, 0.68);    // ...and lands on it
    const parts = seg(p, 0.3, 0.62);  // the turntable assembles from an exploded view
    const c = seg(p, 0.66, 0.9);      // the arm swings over and the needle drops

    const g = group.current;
    g.scale.setScalar(wide ? mix(1, 0.78, seg(p, 0.02, 0.25)) : 0.62);
    g.position.set(mix(0, wide ? 0.98 : 0, seg(p, 0.02, 0.25)), mix(0.05, wide ? -0.1 : 0.45, parts) + (1 - parts) * Math.sin(t * 0.9) * 0.05, 0);
    g.rotation.y = mix(Math.sin(t * 0.35) * 0.1, -0.5, parts);

    const s = sleeve.current;
    s.position.set(mix(0, -0.6, a) + mix(0, -3.4, b1), 0.35 + mix(0, 0.5, b1), mix(0, -2.4, b1));
    s.rotation.set(0, mix(-0.55, -0.1, a) + mix(0, -0.9, b1), mix(0, 0.25, b1));
    const sleeveOpacity = 1 - seg(p, 0.36, 0.5);
    for (const m of sleeveMats.current) m.opacity = sleeveOpacity;
    s.visible = sleeveOpacity > 0.01;

    // The record: inside the sleeve, out to the right, flat above the platter, then onto it.
    const outX = mix(-0.08, 0.75, a);
    rec.current.position.set(
      mix(mix(outX, -0.35, b1), -0.35, b2),
      mix(mix(0.35, 1.0, b1), -0.395, b2),
      mix(mix(-0.05, 0, b1), 0, b2),
    );
    rec.current.rotation.x = mix(Math.PI / 2, 0, b1);
    disc.current.rotation.y -= dt * mix(mix(0.2, 0.9, a), 3.49, c); // 33⅓ rpm once the needle is down

    plinth.current.position.y = mix(-2.4, -0.62, parts);
    platter.current.position.y = mix(-1.4, -0.45, parts);
    pivot.current.position.set(mix(2.2, 1.15, parts), mix(0.6, -0.43, parts), -0.78);
    const partsOpacity = seg(p, 0.28, 0.42);
    for (const m of fading.current) { m.opacity = partsOpacity; m.transparent = partsOpacity < 0.999; }

    arm.current.rotation.y = mix(-0.05, -0.64, c);           // swing over the record
    arm.current.rotation.x = mix(-0.08, 0, seg(p, 0.82, 0.92)); // and lower the needle
    led.current.color.set(c > 0.6 ? '#ff9b45' : '#3a2416');

    const cam = state.camera;
    cam.position.set(mix(0, 0.6, parts), mix(0.35, 3.0, parts), mix(6.4, 5.4, parts));
    cam.lookAt(0, mix(0.25, -0.5, parts), 0); // the object sits right of centre, beside the text
  });

  const fade = keep(fading);
  const metal = (color, rough = 0.25) => <meshStandardMaterial ref={fade} color={color} metalness={1} roughness={rough} transparent />;

  return (
    <group ref={group}>
      {/* sleeve: the cover on the front, plain card on the back and edges */}
      <mesh ref={sleeve}>
        <boxGeometry args={[2, 2, 0.04]} />
        {[0, 1, 2, 3, 5].map((i) => <meshStandardMaterial key={i} ref={keep(sleeveMats)} attach={`material-${i}`} color="#1d1612" roughness={0.9} transparent />)}
        <meshStandardMaterial key={art ? 'art' : 'plain'} ref={keep(sleeveMats)} attach="material-4" map={art} color={art ? '#fff' : '#8a4a2a'} roughness={0.55} transparent />
      </mesh>

      {/* the record (its own group so it can tip over while the disc spins) */}
      <group ref={rec}>
        <group ref={disc}>
          <mesh>
            <cylinderGeometry args={[0.95, 0.95, 0.02, 96]} />
            <meshStandardMaterial attach="material-0" color="#0b0a0a" roughness={0.4} />
            <meshStandardMaterial attach="material-1" map={groove} color="#46413e" roughness={0.42} />
            <meshStandardMaterial attach="material-2" map={groove} color="#46413e" roughness={0.42} />
          </mesh>
          <mesh>
            <cylinderGeometry args={[0.33, 0.33, 0.024, 64]} />
            <meshStandardMaterial attach="material-0" color="#c0582c" />
            <meshStandardMaterial attach="material-1" map={label} roughness={0.7} />
            <meshStandardMaterial attach="material-2" map={label} roughness={0.7} />
          </mesh>
        </group>
      </group>

      {/* the turntable, flying in from an exploded view */}
      <mesh ref={plinth}>
        <boxGeometry args={[3, 0.25, 2.3]} />
        <meshStandardMaterial ref={fade} color="#1c1613" roughness={0.35} metalness={0.15} transparent />
      </mesh>
      <mesh ref={platter}>
        <cylinderGeometry args={[1.0, 1.0, 0.08, 96]} />
        {metal('#5f5a55', 0.38)}
      </mesh>
      <group ref={pivot}>
        <mesh><cylinderGeometry args={[0.11, 0.13, 0.14, 32]} />{metal('#c9c3ba')}</mesh>
        <group ref={arm} rotation-order="YXZ">
          <mesh position={[0, 0.09, 0.66]}><boxGeometry args={[0.035, 0.035, 1.32]} />{metal('#ddd8d0', 0.18)}</mesh>
          <mesh position={[0, 0.06, 1.32]}><boxGeometry args={[0.1, 0.035, 0.16]} />{metal('#2b2624', 0.5)}</mesh>
          <mesh position={[0, 0.1, -0.24]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.075, 0.075, 0.16, 24]} />{metal('#8e8882', 0.35)}</mesh>
        </group>
        <mesh position={[-2.25, -0.05, 1.6]}>
          <sphereGeometry args={[0.035, 16, 12]} />
          <meshBasicMaterial ref={led} toneMapped={false} />
        </mesh>
      </group>
      <ContactShadows position={[0, -0.75, 0]} opacity={0.55} scale={9} blur={2.6} far={2.6} resolution={512} />
    </group>
  );
}

export default function LandingScene({ progress, cover }) {
  return (
    <div className="ld-stage" aria-hidden="true">
      <Canvas dpr={[1, 1.75]} camera={{ fov: 32, position: [0, 0.35, 6.4] }}>
        <Reflections />
        <hemisphereLight args={['#ffe2c0', '#120d0a', 0.45]} />
        <directionalLight position={[3, 6, 4]} intensity={2.2} color="#ffd9a8" />
        <spotLight position={[0, 6, 1.5]} angle={0.5} penumbra={0.9} intensity={45} color="#ffcf96" />
        <pointLight position={[-3.5, 1.5, -2]} intensity={14} distance={10} color="#d0643a" />
        <Turntable progress={progress} cover={cover} />
      </Canvas>
    </div>
  );
}
