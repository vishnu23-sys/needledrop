// Now playing: the sleeve shows the cover untouched; our own record slides out and spins.
// Click the sleeve (or press F) to flip it over. Tap T to the beat to lock the pulse to the song.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import gsap from 'gsap';
import { useStore, positionNow, currentTrack } from '../store.js';
import { controls } from '../spotify/player.js';
import { cycleRepeat, toggleShuffle } from '../library.js';
import { toggleMini } from './MiniPlayer.jsx';
import { beatPulse, tapsToTempo } from '../lib/tempo.js';
import { artistsOf, openUrl } from '../lib/format.js';
import { DEFAULT_PALETTE } from '../hooks/usePalette.js';
import { grooveTexture, labelTexture, loadCover, sleeveBackTexture } from '../three/textures.js';
import { toHex } from '../lib/palette.js';
import MapMaterial from '../three/MapMaterial.jsx';
import Aurora from './Aurora.jsx';
import ShareCard, { makeCard } from './ShareCard.jsx';

const SIZE = 3;            // sleeve width/height
const R = 1.42;            // record radius
const RPM33 = (33.333 / 60) * Math.PI * 2;
const SLEEVE_X = -0.875; // sleeve centre; the whole assembly is centred on 0
const tmp = new THREE.Vector3();
const BURST = 5000; // particles when a record shatters on skip

// Tonearm: pivots up and to the right of the record. Angles (radians, in the record's plane) put the
// stylus on the outer grooves at the start of a song and near the label at the end.
const ARM_PIVOT = [2.55, 1.25];
const ARM_LEN = 2.0;
const RECORD_OUT_X = SLEEVE_X + 1.75; // record centre when it's fully out of the sleeve
function armAngleFor(radius) {
  const dx = RECORD_OUT_X - ARM_PIVOT[0], dy = -ARM_PIVOT[1];
  const d = Math.hypot(dx, dy);
  const cos = (d * d + ARM_LEN * ARM_LEN - radius * radius) / (2 * d * ARM_LEN);
  return Math.atan2(dy, dx) + Math.acos(Math.min(1, Math.max(-1, cos)));
}
const ARM_START = armAngleFor(R * 0.95);
const ARM_END = armAngleFor(R * 0.42);
const ARM_REST = -1.39; // parked beside the record

function radialTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.35)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

function sheenTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  const grad = g.createConicGradient(-0.6, 256, 256);
  for (const [k, a] of [[0, 0], [0.08, 0.22], [0.16, 0], [0.5, 0], [0.58, 0.16], [0.66, 0], [1, 0]]) grad.addColorStop(k, `rgba(255,245,230,${a})`);
  g.fillStyle = grad;
  g.beginPath(); g.arc(256, 256, 256, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Holographic shimmer: light catching the grooves throws two rainbow streaks across the record,
// coloured by how far out each groove is. Rotated as you tilt the turntable, so it shifts like foil.
function holoTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.globalCompositeOperation = 'lighter';
  const RINGS = 150;
  for (let i = 0; i < RINGS; i++) {
    const t = i / (RINGS - 1);                 // inner grooves → outer grooves
    const r = 256 * (0.39 + t * 0.585);
    const hue = (190 + t * 320) % 360;
    for (const start of [0, Math.PI]) {
      const grad = g.createConicGradient(start, 256, 256);
      grad.addColorStop(0, `hsla(${hue},100%,64%,0)`);
      grad.addColorStop(0.05, `hsla(${hue},100%,64%,0.5)`);
      grad.addColorStop(0.1, `hsla(${hue},100%,64%,0)`);
      grad.addColorStop(1, `hsla(${hue},100%,64%,0)`);
      g.strokeStyle = grad;
      g.lineWidth = (256 * 0.585) / RINGS + 0.8;
      g.beginPath(); g.arc(256, 256, r, 0, Math.PI * 2); g.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function useDisposable(make, deps) {
  const value = useMemo(make, deps); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => value?.dispose?.(), [value]);
  return value;
}

function Turntable({ track, palette, flipped, onFlip }) {
  const group = useRef(), pivot = useRef(), disc = useRef(), spinner = useRef(), halo = useRef(), haloMat = useRef();
  const [cover, setCover] = useState(null);
  const coverUrl = track?.album?.images?.[0]?.url;
  const labelA = useDisposable(() => (track ? labelTexture(track, palette, 'A') : null), [track?.id, palette]);
  const labelB = useDisposable(() => (track ? labelTexture(track, palette, 'B') : null), [track?.id, palette]);
  const back = useDisposable(() => (track ? sleeveBackTexture(track, palette) : null), [track?.id, palette]);
  const groove = useMemo(grooveTexture, []);
  const glow = useMemo(radialTex, []);
  const sheen = useMemo(sheenTex, []);
  const holo = useMemo(holoTex, []);
  const holoA = useRef(), holoB = useRef();
  const motion = useRef({ slide: 0, v: 0, swap: 0 });
  const arm = useRef(), armShadow = useRef(), armShadowMat = useRef();
  const armState = useRef({ angle: ARM_REST, lift: 1 });
  const flippedNow = useRef(flipped);
  flippedNow.current = flipped;

  useEffect(() => {
    let live = true;
    loadCover(coverUrl).then((t) => { if (live) setCover((old) => { old?.dispose(); return t; }); });
    return () => { live = false; };
  }, [coverUrl]);

  // Particle burst: on a skip, the old record shatters where it was while the new one slides out.
  const burst = useMemo(() => {
    const pos = new Float32Array(BURST * 3), vel = new Float32Array(BURST * 3), col = new Float32Array(BURST * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return { geo, pos, vel, col, t: 1 };
  }, []);
  const burstRef = useRef(), burstMat = useRef();
  const lastPalette = useRef(palette);
  const firstTrack = useRef(true);
  useEffect(() => () => burst.geo.dispose(), [burst]);

  // New track: tuck the record back in, then let it slide out again.
  useEffect(() => {
    if (!track) return;
    if (!firstTrack.current && disc.current && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const cx = disc.current.position.x;
      const label = lastPalette.current.map((c) => new THREE.Color(toHex(c)));
      const vinyl = new THREE.Color('#2a2523'), shine = new THREE.Color('#fff1dc');
      for (let i = 0; i < BURST; i++) {
        const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * R;
        const x = Math.cos(a) * r, y = Math.sin(a) * r;
        burst.pos.set([cx + x, y, 0.01], i * 3);
        const sp = 0.6 + Math.random() * 1.6;
        burst.vel.set([(x / R) * sp + (Math.random() - 0.5) * 0.4, (y / R) * sp + (Math.random() - 0.5) * 0.4, (Math.random() - 0.2) * 1.4], i * 3);
        const c = r < R * 0.36 ? label[Math.floor(Math.random() * 2)] : Math.random() < 0.12 ? shine : vinyl;
        burst.col.set([c.r, c.g, c.b], i * 3);
      }
      burst.geo.attributes.position.needsUpdate = true;
      burst.geo.attributes.color.needsUpdate = true;
      burst.t = 0;
    }
    firstTrack.current = false;
    lastPalette.current = palette;
    gsap.fromTo(motion.current, { swap: 1 }, { swap: 0, duration: 0.9, ease: 'power3.out' });
  }, [track?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { lastPalette.current = palette; }, [palette]);

  // Flip the whole sleeve (record inside) with a little overshoot.
  useEffect(() => {
    if (pivot.current) gsap.to(pivot.current.rotation, { y: flipped ? Math.PI : 0, duration: 1, ease: 'back.out(1.4)' });
  }, [flipped]);

  useFrame((st, dt) => {
    const s = useStore.getState();
    const playing = !!s.state && !s.state.paused;
    const m = motion.current;
    const k = (rate) => 1 - Math.exp(-dt * rate);
    m.slide += ((playing ? 1 : 0.4) - m.slide) * k(2.5);
    m.v += ((playing ? RPM33 : 0) - m.v) * k(playing ? 1.2 : 2.2);
    const out = m.slide * (1 - m.swap);
    disc.current.position.x = SLEEVE_X + out * 1.75;
    spinner.current.rotation.z -= m.v * dt;

    const t = currentTrack(s);
    const pulse = playing ? beatPulse(t ? s.tempo[t.id] : null, positionNow(s)) : 0;
    disc.current.getWorldPosition(tmp);
    group.current.worldToLocal(tmp);
    halo.current.position.x = tmp.x;
    halo.current.scale.setScalar(R * 2.9 + pulse * 0.5);
    haloMat.current.opacity = 0.18 + pulse * 0.55;
    disc.current.scale.setScalar(1 + pulse * 0.012);

    // Burst particles drift out and fade.
    if (burst.t < 1) {
      burst.t = Math.min(1, burst.t + dt / 1.4);
      const p = burst.pos, v = burst.vel, drag = Math.exp(-dt * 1.2);
      for (let i = 0; i < p.length; i++) { p[i] += v[i] * dt; v[i] *= drag; }
      burst.geo.attributes.position.needsUpdate = true;
      burstMat.current.opacity = (1 - burst.t) ** 1.5;
      burstRef.current.visible = true;
    } else if (burstRef.current.visible) burstRef.current.visible = false;

    // Tonearm: lift, swing over, lower onto the grooves, then creep inward as the song plays.
    const dur = s.state?.duration || 0;
    const progress = dur ? Math.min(1, Math.max(0, positionNow(s) / dur)) : 0;
    const onRecord = playing && !flippedNow.current && out > 0.85;
    const target = onRecord ? ARM_START + (ARM_END - ARM_START) * progress : ARM_REST;
    const a = armState.current;
    const far = Math.abs(target - a.angle) > 0.03;
    const wantLift = !onRecord || far ? 1 : 0;
    a.lift += (wantLift - a.lift) * k(wantLift ? 7 : 3.2);
    if (a.lift > 0.8 || !far) a.angle += (target - a.angle) * k(a.lift > 0.8 ? 3.2 : 10);
    arm.current.rotation.z = a.angle;
    arm.current.position.z = 0.07 + a.lift * 0.24;
    armShadow.current.rotation.z = a.angle;
    armShadow.current.position.set(ARM_PIVOT[0] + a.lift * 0.14, ARM_PIVOT[1] - a.lift * 0.2, 0.03);
    armShadowMat.current.opacity = 0.42 - a.lift * 0.22;

    // Tilt toward the pointer.
    group.current.rotation.y += (st.pointer.x * 0.22 - group.current.rotation.y) * k(4);
    group.current.rotation.x += (-st.pointer.y * 0.12 - group.current.rotation.x) * k(4);

    // Holo streaks swing with the tilt (and a slow drift), brighter the more you tilt and on the beat.
    const tilt = Math.hypot(group.current.rotation.x, group.current.rotation.y);
    const swing = group.current.rotation.y * 5 - group.current.rotation.x * 4 + st.clock.elapsedTime * 0.05;
    for (const mesh of [holoA.current, holoB.current]) {
      if (!mesh) continue;
      mesh.rotation.z = (mesh === holoB.current ? -swing : swing) - 0.6;
      mesh.material.opacity = Math.min(0.75, 0.2 + tilt * 2.2 + pulse * 0.25);
    }
  });

  const paper = '#e9e0d0';
  const flip = { onClick: (e) => { e.stopPropagation(); onFlip(); }, onPointerOver: () => (document.body.style.cursor = 'pointer'), onPointerOut: () => (document.body.style.cursor = '') };
  const GAP = 0.022; // half the sleeve's thickness; the record sits in the middle
  return (
    <group ref={group}>
      <mesh ref={halo} position={[0.9, 0, -0.35]}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial ref={haloMat} map={glow} color={toHex(palette[0])} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>

      {/* Tonearm: base, then the arm itself (tube, counterweight, headshell) and its soft shadow. */}
      <mesh position={[ARM_PIVOT[0], ARM_PIVOT[1], 0.03]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.27, 0.29, 0.06, 48]} />
        <meshStandardMaterial color="#2a2522" metalness={0.6} roughness={0.38} />
      </mesh>
      <group ref={armShadow}>
        <mesh position={[ARM_LEN * 0.46, 0, 0]}>
          <planeGeometry args={[ARM_LEN * 1.12, 0.09]} />
          <meshBasicMaterial ref={armShadowMat} color="#000" transparent opacity={0.3} depthWrite={false} />
        </mesh>
      </group>
      <group ref={arm} position={[ARM_PIVOT[0], ARM_PIVOT[1], 0.3]} rotation={[0, 0, ARM_REST]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.12, 0.12, 0.16, 32]} />
          <meshStandardMaterial color="#cfc8bd" metalness={0.9} roughness={0.25} />
        </mesh>
        <mesh position={[ARM_LEN * 0.45, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.024, 0.024, ARM_LEN * 0.9, 16]} />
          <meshStandardMaterial color="#e2ddd4" metalness={0.92} roughness={0.22} />
        </mesh>
        <mesh position={[-0.33, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.1, 0.1, 0.24, 32]} />
          <meshStandardMaterial color="#3a3431" metalness={0.75} roughness={0.3} />
        </mesh>
        <group position={[ARM_LEN - 0.04, 0, 0]} rotation={[0, 0, 0.38]}>
          <mesh>
            <boxGeometry args={[0.3, 0.11, 0.035]} />
            <meshStandardMaterial color="#1d1a18" metalness={0.4} roughness={0.5} />
          </mesh>
          <mesh position={[0.06, 0, -0.03]}>
            <boxGeometry args={[0.1, 0.07, 0.05]} />
            <meshStandardMaterial color={toHex(palette[0])} metalness={0.3} roughness={0.45} />
          </mesh>
        </group>
      </group>

      <group ref={pivot}>
        <points ref={burstRef} geometry={burst.geo} visible={false} frustumCulled={false}>
          <pointsMaterial ref={burstMat} size={0.03} vertexColors transparent depthWrite={false} sizeAttenuation />
        </points>
        {/* The record, between the two panels. Side A faces the cover, side B the back. */}
        <group ref={disc} position={[SLEEVE_X, 0, 0]}>
          <group ref={spinner}>
            <mesh>
              <circleGeometry args={[R, 128]} />
              <meshStandardMaterial map={groove} roughness={0.35} metalness={0.2} side={THREE.DoubleSide} />
            </mesh>
            {labelA && (
              <mesh position={[0, 0, 0.002]}>
                <circleGeometry args={[R * 0.36, 96]} />
                <MapMaterial map={labelA} roughness={0.8} />
              </mesh>
            )}
            {labelB && (
              <mesh position={[0, 0, -0.002]} rotation={[0, Math.PI, 0]}>
                <circleGeometry args={[R * 0.36, 96]} />
                <MapMaterial map={labelB} roughness={0.8} />
              </mesh>
            )}
          </group>
          {[1, -1].map((side) => (
            <mesh key={side} position={[0, 0, side * 0.004]} rotation={[0, side < 0 ? Math.PI : 0, 0]}>
              <circleGeometry args={[R, 128]} />
              <meshBasicMaterial map={sheen} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
            </mesh>
          ))}
          {[1, -1].map((side) => (
            <group key={`holo${side}`} position={[0, 0, side * 0.005]} rotation={[0, side < 0 ? Math.PI : 0, 0]}>
              <mesh ref={side > 0 ? holoA : holoB}>
                <circleGeometry args={[R, 128]} />
                <meshBasicMaterial map={holo} transparent opacity={0.3} depthWrite={false} blending={THREE.AdditiveBlending} />
              </mesh>
            </group>
          ))}
        </group>

        {/* Sleeve: front panel (cover, untouched), back panel, and three closed edges. The right edge is open. */}
        <mesh position={[SLEEVE_X, 0, GAP]} {...flip}>
          <planeGeometry args={[SIZE, SIZE]} />
          <MapMaterial map={cover} color={cover ? '#ffffff' : toHex(palette[2])} roughness={0.55} />
        </mesh>
        <mesh position={[SLEEVE_X, 0, -GAP]} rotation={[0, Math.PI, 0]} {...flip}>
          <planeGeometry args={[SIZE, SIZE]} />
          <MapMaterial map={back} color="#ffffff" roughness={0.9} />
        </mesh>
        <mesh position={[SLEEVE_X - SIZE / 2, 0, 0]}>
          <boxGeometry args={[0.012, SIZE, GAP * 2]} />
          <meshStandardMaterial color={paper} />
        </mesh>
        {[1, -1].map((y) => (
          <mesh key={y} position={[SLEEVE_X, (y * SIZE) / 2, 0]}>
            <boxGeometry args={[SIZE, 0.012, GAP * 2]} />
            <meshStandardMaterial color={paper} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/**
 * The song's name behind the turntable: heavy type fitted edge to edge, cut out of the album cover
 * (the art shows through the letters and drifts), rising in per song and thumping on the tapped beat.
 */
function BigTitle({ track, tempo, paused }) {
  const el = useRef();
  const [size, setSize] = useState(null);
  const cover = track.album?.images?.[0]?.url;

  // Fit to the width: measure at 100px, scale to 94% of the window (capped so short titles don't tower).
  useEffect(() => {
    let live = true;
    const fit = () => {
      const g = document.createElement('canvas').getContext('2d');
      g.font = '600 100px Fraunces, Georgia, serif';
      const w = g.measureText(track.name).width * 0.955 || 1; // letter-spacing -0.045em
      if (live) setSize(Math.max(64, Math.min((innerWidth * 0.94 * 100) / w, innerHeight * 0.42)));
    };
    document.fonts.ready.then(fit);
    addEventListener('resize', fit);
    return () => { live = false; removeEventListener('resize', fit); };
  }, [track.name]);

  // A thump on every tapped beat (and a slow breath without one).
  useEffect(() => {
    let raf;
    const loop = () => {
      const p = paused ? 0 : beatPulse(tempo, positionNow());
      el.current?.style.setProperty('--pulse', p.toFixed(3));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [tempo, paused]);

  return (
    <div className={`np-bigtype ${paused ? 'paused' : ''}`} aria-hidden="true">
      <span ref={el} data-text={track.name} style={{ fontSize: size ? `${size}px` : undefined, visibility: size ? 'visible' : 'hidden', backgroundImage: cover ? `linear-gradient(180deg, rgba(255,255,255,0.16), rgba(255,255,255,0) 60%), url("${cover}")` : undefined }}>
        {track.name}
      </span>
    </div>
  );
}

const isTyping = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;

export default function NowPlaying() {
  const s = useStore();
  const track = currentTrack(s);
  const palette = s.palette ?? DEFAULT_PALETTE;
  const [flipped, setFlipped] = useState(false);
  const taps = useRef([]);
  const tempo = track ? s.tempo[track.id] : null;
  const [card, setCard] = useState(null);       // the share card being previewed: { blob, track }
  const [drawing, setDrawing] = useState(false);
  const shareCard = async () => {
    if (!track || drawing) return;
    setDrawing(true);
    try { setCard({ blob: await makeCard(track, palette, tempo?.bpm), track }); }
    catch { useStore.getState().toast('Couldn’t draw the card this time. Try again?'); }
    finally { setDrawing(false); }
  };
  const shareRef = useRef(shareCard);
  shareRef.current = shareCard;
  const closeCard = useCallback(() => setCard(null), []);

  useEffect(() => { taps.current = []; }, [track?.id]);

  useEffect(() => {
    const onKey = (e) => {
      if (isTyping(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'f' || e.key === 'F') setFlipped((f) => !f);
      if ((e.key === 'c' || e.key === 'C') && !e.repeat) shareRef.current();
      if ((e.key === 't' || e.key === 'T') && track && !e.repeat) { // holding T down isn't tapping
        if (useStore.getState().state?.paused) { useStore.getState().toast('Play the song, then tap along to the beat'); return; }
        taps.current = [...taps.current, positionNow()].slice(-16);
        const tt = tapsToTempo(taps.current);
        if (tt) useStore.getState().setTempo(track.id, tt);
        const el = document.querySelector('.tap');
        el?.classList.remove('hit'); void el?.offsetWidth; el?.classList.add('hit');
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [track]);

  if (!track) {
    return (
      <div className="np-empty">
        <p>Nothing on the turntable yet.</p>
        <button className="cta" onClick={() => s.go('room')}>Go dig through your crates</button>
      </div>
    );
  }

  return (
    <div className="np">
      <Aurora />
      <BigTitle track={track} tempo={tempo} paused={!!s.state?.paused} key={track.id} />
      <Canvas className="np-canvas" camera={{ position: [0, 0, 7], fov: 35 }} dpr={[1, 2]} gl={{ antialias: true }} onCreated={(st) => { if (import.meta.env.DEV) window.__np = st; }}>
        <ambientLight intensity={0.55} />
        <directionalLight position={[-3, 4, 6]} intensity={2.2} color="#fff1dc" />
        <directionalLight position={[4, -2, 3]} intensity={0.9} color={toHex(palette[1])} />
        <Turntable track={track} palette={palette} flipped={flipped} onFlip={() => setFlipped((f) => !f)} />
      </Canvas>
      <div className="np-info">
        <span className="np-title-wrap">
          <a className="np-title" href={openUrl(track.uri)} target="_blank" rel="noreferrer">{track.name}</a>
          {/* Like the song and a sticker slaps onto its name; unlike it and the sticker peels off. */}
          {s.saved[track.uri] && <span className="sticker" key={track.uri} aria-label="In your Liked Songs">♥ Liked</span>}
        </span>
        <p className="np-artist">{artistsOf(track)}</p>
        <div className="np-actions">
          <button onClick={() => setFlipped((f) => !f)}>{flipped ? 'Show the cover' : 'Flip the sleeve'} <kbd>F</kbd></button>
          <button onClick={shareCard} disabled={drawing}>{drawing ? 'Drawing your card…' : 'Share card'} <kbd>C</kbd></button>
          <span className="tap">{tempo ? `${Math.round(tempo.bpm)} BPM · tap again to adjust` : 'Tap along to the beat'} <kbd>T</kbd></span>
          <a href={openUrl(track.album?.uri)} target="_blank" rel="noreferrer">Open in Spotify ↗</a>
        </div>
      </div>
      {card && <ShareCard card={card} onClose={closeCard} />}
    </div>
  );
}

export function useGlobalKeys() {
  useEffect(() => {
    const onKey = (e) => {
      if (isTyping(e) || e.repeat) return;
      if (e.code === 'Space') { e.preventDefault(); controls.toggle(); }
      if (e.key === 'ArrowRight' && e.shiftKey) controls.next();
      if (e.key === 'ArrowLeft' && e.shiftKey) controls.prev();
      if (e.ctrlKey || e.metaKey || e.altKey) return; // leave Ctrl+R (reload) and friends alone
      if (e.key === 's' || e.key === 'S') toggleShuffle();
      if (e.key === 'r' || e.key === 'R') cycleRepeat();
      if (e.key === 'm' || e.key === 'M') toggleMini();
      if (e.key === '?') { const st = useStore.getState(); st.set({ help: !st.help }); }
      if (e.key === 'Escape' && useStore.getState().help) useStore.getState().set({ help: false });
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
}
