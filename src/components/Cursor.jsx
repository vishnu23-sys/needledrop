// A cursor of our own, for mouse and trackpad only. A ring trails the pointer and grows over anything
// you can press; over a crate it says "Dig", over a cover "Play", over the seek bar the time you'd jump
// to. Buttons lean towards it (magnetic) and the ring wraps around them. Touch screens keep theirs.
import { useEffect, useRef } from 'react';
import { mmss } from '../lib/format.js';

const MAGNETIC = '.cta, .ghost, .icon, [data-magnetic]';
const CLICKABLE = 'a, button, [role="button"], label, select, summary, input[type="range"], input[type="checkbox"], [data-cursor]';
const TEXT = 'input:not([type="range"]):not([type="checkbox"]), textarea, [contenteditable="true"]';
const PULL = 0.3;   // how far a button follows the pointer
const PAD = 7;      // the ring's gap around a button it's wrapped around

export default function Cursor() {
  const ring = useRef(), dot = useRef(), text = useRef();

  useEffect(() => {
    if (!matchMedia('(pointer: fine)').matches) return undefined;
    const root = document.documentElement;
    root.classList.add('has-cursor');
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const p = { x: -100, y: -100 };
    const r = { x: -100, y: -100, w: 30, h: 30 };
    const pulls = new Map(); // button → its current lean, eased back to 0 after you leave it
    let target = null, mag = null, magRadius = '50%', seen = false, down = false, raf = 0, last = performance.now();

    const label = () => {
      if (!target?.closest) return '';
      if (target.tagName === 'CANVAS') return document.body.dataset.cursor ?? '';
      const seek = target.closest('.t-seek input[type="range"]');
      if (seek && !seek.disabled) {
        const b = seek.getBoundingClientRect();
        return mmss(Math.max(0, Math.min(1, (p.x - b.left) / b.width)) * Number(seek.max));
      }
      return target.closest('[data-cursor]')?.dataset.cursor ?? '';
    };

    const onMove = (e) => {
      if (e.pointerType === 'touch') return;
      p.x = e.clientX; p.y = e.clientY; target = e.target;
      if (!seen) { seen = true; r.x = p.x; r.y = p.y; root.classList.add('cursor-seen'); }
      const m = still ? null : target.closest?.(MAGNETIC);
      const next = m && !m.disabled ? m : null;
      if (next !== mag) {
        mag = next;
        if (mag) {
          if (!pulls.has(mag)) pulls.set(mag, { x: 0, y: 0 });
          magRadius = getComputedStyle(mag).borderRadius || '50%';
        }
      }
    };
    const onOver = (e) => { if (e.target.tagName !== 'CANVAS') delete document.body.dataset.cursor; };
    const onDown = () => { down = true; };
    const onUp = () => { down = false; };
    const onLeave = (e) => { if (!e.relatedTarget) root.classList.remove('cursor-seen'), (seen = false); };
    const onScroll = () => { mag = null; };

    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const ease = (rate) => (still ? 1 : 1 - Math.exp(-dt * rate));
      const el = ring.current, d = dot.current;
      if (!el || !seen) return;

      // Buttons lean towards the pointer, and settle back once it leaves.
      for (const [b, v] of pulls) {
        let tx = 0, ty = 0;
        if (b === mag && b.isConnected) {
          const box = b.getBoundingClientRect();
          tx = (p.x - (box.left - v.x + box.width / 2)) * PULL;
          ty = (p.y - (box.top - v.y + box.height / 2)) * PULL;
        }
        v.x += (tx - v.x) * ease(14); v.y += (ty - v.y) * ease(14);
        if (b !== mag && Math.abs(v.x) < 0.1 && Math.abs(v.y) < 0.1) { b.style.translate = ''; pulls.delete(b); continue; }
        b.style.translate = `${v.x.toFixed(2)}px ${v.y.toFixed(2)}px`;
      }

      const words = label();
      const typing = !!target?.closest?.(TEXT);
      const tip = !!target?.closest?.('.t-seek');
      let gx = p.x, gy = p.y, gw = 30, gh = 30, radius = '50%';
      if (mag && !words) {
        const box = mag.getBoundingClientRect();
        gx = box.left + box.width / 2; gy = box.top + box.height / 2;
        gw = box.width + PAD * 2; gh = box.height + PAD * 2; radius = magRadius;
      } else if (words && tip) { gw = 62; gh = 26; gy = p.y - 30; radius = '13px'; }
      else if (words) { gw = gh = 66; }
      else if (target?.closest?.(CLICKABLE)) { gw = gh = 46; }
      if (down) { gw *= 0.88; gh *= 0.88; }

      const k = ease(mag ? 20 : 16);
      r.x += (gx - r.x) * k; r.y += (gy - r.y) * k;
      r.w += (gw - r.w) * ease(18); r.h += (gh - r.h) * ease(18);
      el.style.transform = `translate3d(${(r.x - r.w / 2).toFixed(1)}px, ${(r.y - r.h / 2).toFixed(1)}px, 0)`;
      el.style.width = `${r.w.toFixed(1)}px`; el.style.height = `${r.h.toFixed(1)}px`;
      el.style.borderRadius = radius;
      el.className = `cursor-ring${words ? ' label' : mag ? ' mag' : target?.closest?.(CLICKABLE) ? ' hover' : ''}${typing ? ' text' : ''}`;
      if (text.current.textContent !== words) text.current.textContent = words;
      d.style.transform = `translate3d(${p.x}px, ${p.y}px, 0)`;
      d.className = `cursor-dot${words || mag || typing ? ' off' : ''}`;
    };
    raf = requestAnimationFrame(frame);

    addEventListener('pointermove', onMove, { passive: true });
    addEventListener('pointerover', onOver, { passive: true });
    addEventListener('pointerdown', onDown);
    addEventListener('pointerup', onUp);
    document.addEventListener('pointerout', onLeave);
    addEventListener('scroll', onScroll, { capture: true, passive: true });
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener('pointermove', onMove);
      removeEventListener('pointerover', onOver);
      removeEventListener('pointerdown', onDown);
      removeEventListener('pointerup', onUp);
      document.removeEventListener('pointerout', onLeave);
      removeEventListener('scroll', onScroll, { capture: true });
      for (const b of pulls.keys()) b.style.translate = '';
      root.classList.remove('has-cursor', 'cursor-seen');
    };
  }, []);

  return (
    <>
      <div ref={ring} className="cursor-ring" aria-hidden="true"><span ref={text} /></div>
      <div ref={dot} className="cursor-dot" aria-hidden="true" />
    </>
  );
}
