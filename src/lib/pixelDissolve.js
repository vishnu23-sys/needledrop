// Pixel dissolve: break a picture into square pixels that scatter and fade, sweeping across
// from left to right. `paint(ctx)` draws the picture onto a canvas laid over the page; the
// matching DOM elements should be hidden while it plays. Resolves when it's finished.
// `into`: put the pixel layer inside this element, behind its other content (instead of over the page).
export function pixelDissolve(paint, { cell = 6, duration = 1150, into = null } = {}) {
  return new Promise((resolve) => {
    const W = innerWidth, H = innerHeight;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const canvas = Object.assign(document.createElement('canvas'), { width: W * dpr, height: H * dpr });
    Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', zIndex: into ? '0' : '60', pointerEvents: 'none' });
    if (into) into.prepend(canvas); else document.body.appendChild(canvas);
    const g = canvas.getContext('2d');
    g.scale(dpr, dpr);

    // Draw the picture once off-screen, then sample it in square cells.
    const src = Object.assign(document.createElement('canvas'), { width: W, height: H });
    const sg = src.getContext('2d');
    paint(sg);
    const data = sg.getImageData(0, 0, W, H).data;
    const parts = [];
    let minX = W, maxX = 0;
    for (let y = 0; y < H; y += cell) {
      for (let x = 0; x < W; x += cell) {
        const i = ((y + (cell >> 1)) * W + (x + (cell >> 1))) * 4;
        const a = data[i + 3];
        if (a < 24) continue;
        parts.push({ x, y, c: `rgba(${data[i]},${data[i + 1]},${data[i + 2]},${(a / 255).toFixed(3)})`, r: Math.random() });
        minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      }
    }
    for (const p of parts) {
      const across = (p.x - minX) / Math.max(1, maxX - minX);
      p.delay = across * 0.5 + p.r * 0.18;                 // sweep left → right, a little ragged
      p.vx = 60 + p.r * 160;                                // drift right…
      p.vy = -(40 + Math.random() * 140);                   // …and up, like dust
      p.spin = (Math.random() - 0.5) * 2;
    }

    const start = performance.now();
    const ease = (t) => t * t * (3 - 2 * t);
    const frame = (now) => {
      const t = (now - start) / duration;
      g.clearRect(0, 0, W, H);
      for (const p of parts) {
        const k = Math.min(1, Math.max(0, (t - p.delay) / 0.4));
        if (k >= 1) continue;
        const e = ease(k);
        g.globalAlpha = 1 - k;
        g.fillStyle = p.c;
        const size = cell * (1 - k * 0.6);
        g.fillRect(p.x + p.vx * e + Math.sin(k * 6 + p.spin) * 4 * k, p.y + p.vy * e, size, size);
      }
      g.globalAlpha = 1;
      if (t < 1.1) requestAnimationFrame(frame);
      else { canvas.remove(); resolve(); }
    };
    requestAnimationFrame(frame);
  });
}

// The pixel layer sits behind the page text (see `into`).
