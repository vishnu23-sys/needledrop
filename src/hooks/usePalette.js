// Pull colours from the current cover and push them into CSS (--c1..--c3) and the store.
import { useEffect } from 'react';
import { extractPalette, toHex, legible } from '../lib/palette.js';
import { useStore } from '../store.js';

const cache = new Map();
export const DEFAULT_PALETTE = [[232, 165, 75], [184, 69, 47], [43, 58, 85]];

function read(url) {
  if (cache.has(url)) return cache.get(url);
  const p = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = c.height = 48;
        const g = c.getContext('2d', { willReadFrequently: true });
        g.drawImage(img, 0, 0, 48, 48);
        resolve(extractPalette(g.getImageData(0, 0, 48, 48).data));
      } catch { resolve(DEFAULT_PALETTE); } // image wasn't CORS-readable
    };
    img.onerror = () => resolve(DEFAULT_PALETTE);
    img.src = url;
  });
  cache.set(url, p);
  return p;
}

export function usePalette(url) {
  useEffect(() => {
    let live = true;
    (url ? read(url) : Promise.resolve(DEFAULT_PALETTE)).then((pal) => {
      if (!live) return;
      const root = document.documentElement.style;
      pal.forEach((c, i) => root.setProperty(`--c${i + 1}`, toHex(c)));
      root.setProperty('--glow', toHex(legible(pal[0]))); // the cover colour, bright enough for icons and text
      useStore.getState().set({ palette: pal });
    });
    return () => { live = false; };
  }, [url]);
}
