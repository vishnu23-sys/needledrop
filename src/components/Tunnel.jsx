// Hyperspace tunnel: starlight streaks rush past from the centre when you jump to a new
// crate or turn on shuffle. A short full-screen overlay on a 2D canvas.
import { useEffect, useRef } from 'react';
import { useStore } from '../store.js';
import { toHex } from '../lib/palette.js';
import { DEFAULT_PALETTE } from '../hooks/usePalette.js';

const DURATION = 1100;
const N = 520;

export default function Tunnel() {
  const fx = useStore((s) => s.fx);
  const canvas = useRef();

  useEffect(() => {
    if (fx?.type !== 'tunnel' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const c = canvas.current;
    const g = c.getContext('2d');
    const dpr = Math.min(2, devicePixelRatio || 1);
    c.width = innerWidth * dpr; c.height = innerHeight * dpr;
    const pal = (useStore.getState().palette ?? DEFAULT_PALETTE).map(toHex);
    const stars = Array.from({ length: N }, () => ({
      a: Math.random() * Math.PI * 2, r: 0.02 + Math.random() * 0.25, z: 0.2 + Math.random() * 0.8,
      col: Math.random() < 0.7 ? '#fff6e8' : pal[Math.floor(Math.random() * 3)],
    }));
    const t0 = performance.now();
    let raf;
    const draw = (now) => {
      const t = Math.min(1, (now - t0) / DURATION);
      const speed = Math.sin(t * Math.PI) ** 1.5 * 0.06;         // ramps up, then eases out
      const alpha = t < 0.15 ? t / 0.15 : t > 0.75 ? (1 - t) / 0.25 : 1;
      const cx = c.width / 2, cy = c.height / 2, R = Math.hypot(cx, cy);
      g.clearRect(0, 0, c.width, c.height);
      g.fillStyle = `rgba(8,6,5,${0.55 * alpha})`;
      g.fillRect(0, 0, c.width, c.height);
      g.lineCap = 'round';
      for (const s of stars) {
        const prev = s.z;
        s.z -= speed;
        if (s.z <= 0.02) { s.z = 1; continue; }
        const p0 = (s.r / prev) * R * 0.25, p1 = (s.r / s.z) * R * 0.25;
        const x0 = cx + Math.cos(s.a) * p0, y0 = cy + Math.sin(s.a) * p0;
        const x1 = cx + Math.cos(s.a) * p1, y1 = cy + Math.sin(s.a) * p1;
        g.strokeStyle = s.col;
        g.globalAlpha = alpha * Math.min(1, (1 - s.z) * 1.6);
        g.lineWidth = dpr * (0.6 + (1 - s.z) * 2.2);
        g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      }
      g.globalAlpha = 1;
      if (t < 1) raf = requestAnimationFrame(draw);
      else g.clearRect(0, 0, c.width, c.height);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [fx]);

  return <canvas ref={canvas} className="tunnel" aria-hidden="true" />;
}
