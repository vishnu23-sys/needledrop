// Cover textures for the 3D scenes, loaded lazily and cached by URL.
// Covers are shown exactly as Spotify provides them: no cropping, no overlays.
import { useEffect, useState } from 'react';
import * as THREE from 'three';

const cache = new Map(); // url -> Promise<Texture|null>
const loader = new THREE.TextureLoader();
loader.setCrossOrigin('anonymous');

export function coverTexture(url) {
  if (!url) return Promise.resolve(null);
  if (!cache.has(url)) {
    cache.set(url, new Promise((resolve) => {
      loader.load(url, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; resolve(t); }, undefined, () => resolve(null));
    }));
  }
  return cache.get(url);
}

/** Medium-sized image from a Spotify images array (they come largest first). */
export const pickImage = (images) => images?.[1]?.url ?? images?.[0]?.url ?? null;

/** Texture for a cover, loading only once `enabled` (e.g. when it comes near the camera). */
export function useCover(url, enabled = true) {
  const [tex, setTex] = useState(null);
  useEffect(() => {
    if (!enabled || !url) return;
    let live = true;
    coverTexture(url).then((t) => live && setTex(t));
    return () => { live = false; };
  }, [url, enabled]);
  return tex;
}

let wood;
/** Procedural wood grain for the crates. */
export function woodTexture() {
  if (wood) return wood;
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#6b4a2f'; g.fillRect(0, 0, 512, 128);
  for (let i = 0; i < 90; i++) {
    const y = Math.random() * 128;
    g.strokeStyle = `rgba(${40 + Math.random() * 30},${25 + Math.random() * 15},${12},${0.15 + Math.random() * 0.3})`;
    g.lineWidth = 0.5 + Math.random() * 2;
    g.beginPath(); g.moveTo(0, y);
    for (let x = 0; x <= 512; x += 32) g.lineTo(x, y + Math.sin(x * 0.02 + i) * 2 + (Math.random() - 0.5) * 1.5);
    g.stroke();
  }
  wood = new THREE.CanvasTexture(c);
  wood.colorSpace = THREE.SRGBColorSpace;
  wood.wrapS = wood.wrapT = THREE.RepeatWrapping;
  return wood;
}

const textCache = new Map();
/** A plain printed sleeve for things without cover art (like Liked Songs). */
export function printedSleeve(title, hue = 20) {
  const key = `${title}|${hue}`;
  if (textCache.has(key)) return textCache.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = `hsl(${hue} 45% 22%)`; g.fillRect(0, 0, 512, 512);
  g.strokeStyle = `hsl(${hue} 70% 65%)`; g.lineWidth = 3;
  for (let r = 60; r < 360; r += 26) { g.beginPath(); g.arc(256, 300, r, Math.PI, Math.PI * 2); g.stroke(); }
  g.fillStyle = '#f3ece1'; g.font = '300 64px Fraunces'; g.textAlign = 'center';
  g.fillText(title, 256, 140);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  textCache.set(key, t);
  return t;
}
