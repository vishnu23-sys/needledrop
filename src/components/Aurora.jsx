// The sky behind the turntable: a starfield and aurora curtains that rise like equalizer bars.
// Spotify won't let a page hear the music, so the curtains move to the beat you tap in (T):
// every beat they surge into a new shape, harder on the first beat of each bar. Before you tap,
// they just drift. Colours come from the cover, blended with aurora greens.
import { useEffect, useRef } from 'react';
import { useStore, currentTrack, positionNow } from '../store.js';
import { beatIndex, beatPulse } from '../lib/tempo.js';
import { mulberry32 } from '../lib/random.js';
import { DEFAULT_PALETTE } from '../hooks/usePalette.js';

const RAYS = 56;
const AURORA = [[62, 242, 166], [56, 200, 220], [140, 110, 255]];
const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
const seedOf = (str = '') => [...str].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) | 0, 7);

/** A smooth random "spectrum" across the rays for one beat: a few humps, like EQ bands. */
function shapeFor(seed) {
  const rnd = mulberry32(seed);
  const knots = Array.from({ length: 7 }, () => 0.15 + rnd() * 0.85);
  return Array.from({ length: RAYS }, (_, i) => {
    const x = (i / (RAYS - 1)) * (knots.length - 1);
    const k = Math.floor(x), f = x - k;
    const a = knots[k], b = knots[Math.min(k + 1, knots.length - 1)];
    return a + (b - a) * (1 - Math.cos(f * Math.PI)) / 2;
  });
}

export default function Aurora() {
  const sky = useRef(), stars = useRef();

  useEffect(() => {
    const auroraCanvas = sky.current, starCanvas = stars.current;
    const g = auroraCanvas.getContext('2d'), sg = starCanvas.getContext('2d');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let W = 0, H = 0, raf, field = [];

    const resize = () => {
      const r = auroraCanvas.getBoundingClientRect();
      W = Math.max(1, Math.round(r.width / 2)); H = Math.max(1, Math.round(r.height / 2)); // aurora is blurred anyway
      auroraCanvas.width = W; auroraCanvas.height = H;
      const dpr = Math.min(2, devicePixelRatio || 1);
      starCanvas.width = Math.round(r.width * dpr); starCanvas.height = Math.round(r.height * dpr);
      const rnd = mulberry32(42);
      field = Array.from({ length: Math.round((r.width * r.height) / 5200) }, () => ({
        x: rnd(), y: rnd() * 0.78, r: (0.35 + rnd() * 1.1) * dpr, tw: rnd() * Math.PI * 2, sp: 0.6 + rnd() * 1.6, id: rnd(),
      }));
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(auroraCanvas);

    const heights = new Float32Array(RAYS).fill(0.2);
    let lastBeat = null, shape = shapeFor(1), trackSeed = 0, lastTrack = null;

    const frame = (now) => {
      const t = reduced ? 0 : now / 1000;
      const s = useStore.getState();
      const track = currentTrack(s);
      if (track?.id !== lastTrack) { lastTrack = track?.id; trackSeed = seedOf(track?.id); lastBeat = null; }
      const tempo = track ? s.tempo[track.id] : null;
      const playing = s.state && !s.state.paused;
      const ms = positionNow(s);
      const pal = s.palette ?? DEFAULT_PALETTE;

      // Beat: a new shape every beat (bigger on the bar's first beat); without a tempo, a slow drift.
      let pulse, amp;
      if (tempo && playing && !reduced) {
        const idx = beatIndex(tempo, ms);
        if (idx !== lastBeat) { lastBeat = idx; shape = shapeFor(trackSeed + idx * 9973); }
        pulse = beatPulse(tempo, ms);
        amp = ((idx % 4) + 4) % 4 === 0 ? 1 : 0.68;
      } else {
        const slow = Math.floor(t / 3);
        if (slow !== lastBeat) { lastBeat = slow; shape = shapeFor(trackSeed + slow * 31); }
        pulse = 0.35 + 0.15 * Math.sin(t * 0.8);
        amp = playing ? 0.5 : 0.3;
      }
      for (let i = 0; i < RAYS; i++) {
        const target = 0.14 + shape[i] * pulse * amp + 0.04 * Math.sin(t * 1.3 + i * 0.7);
        // Fast attack, slow release, like a meter.
        heights[i] += (target - heights[i]) * (target > heights[i] ? 0.45 : 0.07);
      }

      // Aurora curtains rising from a soft horizon.
      g.globalCompositeOperation = 'source-over';
      g.clearRect(0, 0, W, H);
      g.globalCompositeOperation = 'lighter';
      const horizon = H * 0.74;
      const step = W / RAYS;
      for (let i = 0; i < RAYS; i++) {
        const k = i / (RAYS - 1);
        const tint = k < 0.5 ? mix(AURORA[0], pal[0], k * 1.4) : mix(pal[0], k > 0.75 ? AURORA[2] : AURORA[1], (k - 0.5) * 1.8);
        const x = (i + 0.5) * step + Math.sin(t * 0.35 + i * 0.45) * step * 0.25;
        const h = H * (0.1 + heights[i] * 0.62);
        const base = horizon + Math.sin(t * 0.5 + k * 6) * H * 0.015;
        const grad = g.createLinearGradient(0, base, 0, base - h);
        grad.addColorStop(0, `rgba(${tint},0)`);
        grad.addColorStop(0.08, `rgba(${tint},${0.42 + 0.3 * heights[i]})`);
        grad.addColorStop(0.45, `rgba(${tint},${0.16 + 0.12 * heights[i]})`);
        grad.addColorStop(1, `rgba(${tint},0)`);
        g.fillStyle = grad;
        g.fillRect(x - step * 0.32, base - h, step * 0.64, h + 4);
      }

      // Stars: a gentle twinkle, and a scattering that flashes on each beat.
      const SW = starCanvas.width, SH = starCanvas.height;
      sg.clearRect(0, 0, SW, SH);
      const beatSeed = lastBeat ?? 0;
      for (const st of field) {
        const flash = tempo && playing && ((st.id * 997 + beatSeed * 0.618) % 1) < 0.12 ? pulse : 0;
        const a = Math.min(1, 0.22 + 0.25 * (0.5 + 0.5 * Math.sin(t * st.sp + st.tw)) + flash * 0.85);
        sg.fillStyle = `rgba(255,248,235,${a})`;
        sg.beginPath();
        sg.arc(st.x * SW, st.y * SH, st.r * (1 + flash * 0.9), 0, Math.PI * 2);
        sg.fill();
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, []);

  return (
    <div className="sky" aria-hidden="true">
      <canvas ref={stars} className="sky-stars" />
      <canvas ref={sky} className="sky-aurora" />
    </div>
  );
}
