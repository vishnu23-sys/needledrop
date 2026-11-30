// The colour field behind every view, made from the current cover's colours.
// Your cursor stirs it like ink in water, revealing a brighter second palette underneath
// (liquid cursor reveal). Low-res 2D canvas, blurred and upscaled by CSS for the liquid look.
import { useEffect, useRef } from 'react';
import { useStore } from '../store.js';
import { DEFAULT_PALETTE } from '../hooks/usePalette.js';

const W = 240, H = 140;
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const brighten = (c, k) => c.map((v) => Math.min(255, Math.round(v + (255 - v) * k)));

function paintField(g, pal, t, alt) {
  const [a, b, c] = alt ? [brighten(pal[2], 0.35), brighten(pal[0], 0.25), brighten(pal[1], 0.3)] : pal;
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = '#0d0b0a';
  g.fillRect(0, 0, W, H);
  const blob = (col, x, y, r, al) => {
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, rgba(col, al)); grad.addColorStop(1, rgba(col, 0));
    g.fillStyle = grad; g.fillRect(0, 0, W, H);
  };
  blob(a, W * (0.22 + 0.04 * Math.sin(t * 0.13)), H * (0.32 + 0.05 * Math.cos(t * 0.11)), W * 0.55, alt ? 0.55 : 0.26);
  blob(c, W * (0.85 + 0.03 * Math.cos(t * 0.09)), H * (0.76 + 0.05 * Math.sin(t * 0.12)), W * 0.5, alt ? 0.6 : 0.32);
  blob(b, W * (0.55 + 0.06 * Math.sin(t * 0.07)), H * (0.95 + 0.04 * Math.cos(t * 0.1)), W * 0.35, alt ? 0.45 : 0.14);
}

export default function LiquidField() {
  const canvas = useRef();

  useEffect(() => {
    const c = canvas.current;
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    const alt = Object.assign(document.createElement('canvas'), { width: W, height: H });
    const ag = alt.getContext('2d');
    const mask = Object.assign(document.createElement('canvas'), { width: W, height: H });
    const mg = mask.getContext('2d');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

    let px = null, py = null, lastMove = 0, raf;
    const onMove = (e) => {
      const r = c.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
      const x = ((e.clientX - r.left) / r.width) * W, y = ((e.clientY - r.top) / r.height) * H;
      if (px != null) {
        const sp = Math.min(1, Math.hypot(x - px, y - py) / 12);
        const steps = Math.ceil(Math.hypot(x - px, y - py) / 3) || 1;
        for (let i = 1; i <= steps; i++) {
          const ix = px + ((x - px) * i) / steps, iy = py + ((y - py) * i) / steps;
          const rad = 10 + sp * 12;
          const grad = mg.createRadialGradient(ix, iy, 0, ix, iy, rad);
          grad.addColorStop(0, 'rgba(255,255,255,0.5)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
          mg.fillStyle = grad; mg.fillRect(ix - rad, iy - rad, rad * 2, rad * 2);
        }
      }
      px = x; py = y; lastMove = performance.now();
    };
    addEventListener('pointermove', onMove);

    const frame = (now) => {
      const t = now / 1000;
      const pal = useStore.getState().palette ?? DEFAULT_PALETTE;
      // The stirred ink slowly settles.
      mg.globalCompositeOperation = 'destination-out';
      mg.fillStyle = 'rgba(0,0,0,0.035)';
      mg.fillRect(0, 0, W, H);
      mg.globalCompositeOperation = 'source-over';
      if (now - lastMove > 4000) px = py = null;

      paintField(g, pal, reduced ? 0 : t, false);
      paintField(ag, pal, reduced ? 0 : t, true);
      ag.globalCompositeOperation = 'destination-in';
      ag.drawImage(mask, 0, 0);
      ag.globalCompositeOperation = 'source-over';
      g.drawImage(alt, 0, 0);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); removeEventListener('pointermove', onMove); };
  }, []);

  return <canvas ref={canvas} className="field" aria-hidden="true" />;
}
