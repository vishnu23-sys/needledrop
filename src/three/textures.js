// Canvas-drawn textures for our own objects (record, label, sleeve back).
// The album cover is only ever shown as-is on the sleeve front.
import * as THREE from 'three';
import { readableOn, toHex } from '../lib/palette.js';
import { artistsOf, mmss } from '../lib/format.js';

const canvasTex = (draw, w = 1024, h = w) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};

let groove;
export function grooveTexture() {
  groove ??= canvasTex((g, s) => {
    const r = s / 2;
    g.fillStyle = '#0c0b0b';
    g.beginPath(); g.arc(r, r, r, 0, Math.PI * 2); g.fill();
    for (let i = r * 0.36; i < r * 0.985; i += 1.6) {
      g.strokeStyle = `rgba(255,255,255,${0.025 + Math.random() * 0.035})`;
      g.lineWidth = 0.8;
      g.beginPath(); g.arc(r, r, i, 0, Math.PI * 2); g.stroke();
    }
    // a couple of track gaps
    for (const k of [0.55, 0.7, 0.86]) {
      g.strokeStyle = 'rgba(0,0,0,0.9)'; g.lineWidth = 3;
      g.beginPath(); g.arc(r, r, r * k, 0, Math.PI * 2); g.stroke();
    }
  });
  return groove;
}

function wrapText(g, text, x, y, maxW, lh, maxLines = 2) {
  const words = String(text).split(' ');
  let line = '', lines = 0;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (g.measureText(test).width > maxW && line) {
      g.fillText(line, x, y); y += lh; line = w;
      if (++lines >= maxLines - 1) { line = words.slice(words.indexOf(w)).join(' '); break; }
    } else line = test;
  }
  if (g.measureText(line).width > maxW) { while (line.length && g.measureText(line + '…').width > maxW) line = line.slice(0, -1); line += '…'; }
  g.fillText(line, x, y);
}

export function labelTexture(track, palette, side = 'A') {
  return canvasTex((g, s) => {
    const r = s / 2;
    const [a, b] = palette;
    const grad = g.createLinearGradient(0, 0, s, s);
    grad.addColorStop(0, toHex(a)); grad.addColorStop(1, toHex(b));
    g.fillStyle = grad;
    g.beginPath(); g.arc(r, r, r, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 6;
    g.beginPath(); g.arc(r, r, r * 0.93, 0, Math.PI * 2); g.stroke();
    const ink = readableOn(a);
    g.fillStyle = ink; g.textAlign = 'center';
    g.font = '600 30px "Space Grotesk"';
    g.fillText(`SIDE ${side} · 33⅓ RPM`, r, r * 0.42);
    g.font = '300 96px Fraunces';
    wrapText(g, track?.name ?? '', r, r * 1.25, s * 0.74, 98);
    g.font = '500 40px "Space Grotesk"';
    g.fillText(artistsOf(track), r, r * 1.62, s * 0.7);
    // spindle hole
    g.fillStyle = '#0c0b0b';
    g.beginPath(); g.arc(r, r, s * 0.025, 0, Math.PI * 2); g.fill();
  }, 1024);
}

export function sleeveBackTexture(track, palette) {
  return canvasTex((g, s) => {
    const [a, , c] = palette;
    g.fillStyle = '#efe6d6'; g.fillRect(0, 0, s, s);
    g.fillStyle = toHex(a); g.fillRect(0, 0, s, 18);
    g.fillStyle = toHex(c); g.fillRect(0, s - 18, s, 18);
    g.fillStyle = '#1a1512';
    g.font = '500 26px "JetBrains Mono"';
    g.fillText('SIDE A', 80, 120);
    g.font = '300 92px Fraunces';
    wrapText(g, track?.name ?? '', 80, 230, s - 160, 96, 2);
    g.font = '500 42px "Space Grotesk"';
    g.fillText(artistsOf(track), 80, 440);
    g.font = '400 30px "Space Grotesk"';
    g.fillStyle = '#5a5048';
    const album = track?.album;
    const rows = [
      ['From', album?.name ?? '—'],
      ['Released', album?.release_date?.slice(0, 4) ?? '—'],
      ['Length', mmss(track?.duration_ms ?? 0)],
      ['Pressed by', 'Needledrop · powered by Spotify'],
    ];
    rows.forEach(([k, v], i) => {
      g.fillStyle = '#8a7f74'; g.fillText(k.toUpperCase(), 80, 560 + i * 80);
      g.fillStyle = '#1a1512'; g.fillText(String(v).slice(0, 38), 330, 560 + i * 80);
    });
    // barcode, for the vibe
    for (let x = 0, i = 0; x < 260; i++) {
      const w = 2 + ((i * 7919) % 5);
      if (i % 2 === 0) { g.fillStyle = '#1a1512'; g.fillRect(s - 360 + x, s - 170, w, 90); }
      x += w;
    }
  }, 1024);
}

export function loadCover(url) {
  return new Promise((resolve) => {
    if (!url) return resolve(null);
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    loader.load(url, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; resolve(t); }, undefined, () => resolve(null));
  });
}
