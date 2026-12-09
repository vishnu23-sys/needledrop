// "Now spinning" share card: a 1080×1350 picture of what's on the turntable (the cover as a sleeve
// with our record sliding out, the song in big type, the cover's colours), ready to post or send.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useStore } from '../store.js';
import { artistsOf } from '../lib/format.js';
import { toHex, legible } from '../lib/palette.js';
import { fitTitle, cardFileName } from '../lib/card.js';
import '../card.css';

const W = 1080, H = 1350, M = 110;           // canvas size and side margin
const SLEEVE = { x: M, y: 140, s: 600 };      // the cover
const DISC = { x: 745, y: 440, r: 285 };      // our record, slid out far enough to show its label
const FOOT = H - 92;                          // footer baseline
const INK = '#f3ece1';

const rgba = ([r, g, b], a) => `rgba(${r},${g},${b},${a})`;
const loadImage = (src) => new Promise((resolve, reject) => {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => resolve(img);
  img.onerror = reject;
  img.src = src;
});

function drawRecord(g, img, palette) {
  const { x, y, r } = DISC;
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.55)'; g.shadowBlur = 50; g.shadowOffsetY = 18;
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = '#0c0c0c'; g.fill();
  g.restore();
  for (let rr = r - 6; rr > r * 0.36; rr -= 3.2) {           // grooves
    g.beginPath(); g.arc(x, y, rr, 0, Math.PI * 2);
    g.strokeStyle = rr % 19 < 3.2 ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.028)';
    g.lineWidth = 1.2; g.stroke();
  }
  if (g.createConicGradient) {                                // the light catching the grooves
    const sheen = g.createConicGradient(0.4, x, y);
    [[0, 0], [0.07, 0.16], [0.14, 0], [0.5, 0], [0.57, 0.12], [0.64, 0], [1, 0]].forEach(([at, a]) => sheen.addColorStop(at, `rgba(255,255,255,${a})`));
    g.beginPath(); g.arc(x, y, r - 4, 0, Math.PI * 2); g.fillStyle = sheen; g.fill();
  }
  const lr = r * 0.34;                                        // label: the cover again, round
  g.save();
  g.beginPath(); g.arc(x, y, lr, 0, Math.PI * 2); g.clip();
  if (img) g.drawImage(img, x - lr, y - lr, lr * 2, lr * 2);
  else { const lg = g.createLinearGradient(x - lr, y - lr, x + lr, y + lr); lg.addColorStop(0, toHex(palette[0])); lg.addColorStop(1, toHex(palette[2])); g.fillStyle = lg; g.fillRect(x - lr, y - lr, lr * 2, lr * 2); }
  g.restore();
  g.beginPath(); g.arc(x, y, lr, 0, Math.PI * 2); g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 6; g.stroke();
  g.beginPath(); g.arc(x, y, 9, 0, Math.PI * 2); g.fillStyle = '#0d0b0a'; g.fill();
}

function drawSleeve(g, img, palette) {
  const { x, y, s } = SLEEVE;
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 70; g.shadowOffsetY = 26;
  if (img) g.drawImage(img, x, y, s, s);
  else {
    const lg = g.createLinearGradient(x, y, x + s, y + s);
    palette.forEach((c, i) => lg.addColorStop(i / 2, toHex(c)));
    g.fillStyle = lg; g.fillRect(x, y, s, s);
  }
  g.restore();
  const edge = g.createLinearGradient(x, y, x + s, y + s);  // a glossy edge, like card stock
  edge.addColorStop(0, 'rgba(255,255,255,0.14)'); edge.addColorStop(0.5, 'rgba(255,255,255,0)'); edge.addColorStop(1, 'rgba(0,0,0,0.18)');
  g.fillStyle = edge; g.fillRect(x, y, s, s);
  g.strokeStyle = 'rgba(255,255,255,0.1)'; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, s - 2, s - 2);
}

/** Draws the card. Without a readable cover (or with withCover false) it uses the cover's colours. */
export async function drawCard(track, palette, { withCover = true, bpm = null } = {}) {
  await Promise.all(['600 112px Fraunces', '500 30px "Space Grotesk"', '400 24px "JetBrains Mono"']
    .map((f) => document.fonts?.load(f).catch(() => {})));
  const url = track.album?.images?.[0]?.url;
  const img = withCover && url ? await loadImage(url).catch(() => null) : null;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d');
  const glow = legible(palette[0]);

  // Background: the cover blown up and blurred (shrunk to a few pixels, then stretched), washed dark.
  g.fillStyle = '#0d0b0a'; g.fillRect(0, 0, W, H);
  if (img) {
    const tiny = document.createElement('canvas');
    tiny.width = 12; tiny.height = 15;
    tiny.getContext('2d').drawImage(img, 0, 0, 12, 15);
    g.imageSmoothingQuality = 'high';
    g.globalAlpha = 0.75; g.drawImage(tiny, -60, -60, W + 120, H + 120); g.globalAlpha = 1;
  }
  const wash = g.createLinearGradient(0, 0, 0, H);
  wash.addColorStop(0, rgba(palette[1], 0.3)); wash.addColorStop(0.5, 'rgba(13,11,10,0.55)'); wash.addColorStop(1, 'rgba(13,11,10,0.96)');
  g.fillStyle = wash; g.fillRect(0, 0, W, H);
  const halo = g.createRadialGradient(DISC.x, DISC.y, 40, DISC.x, DISC.y, 640);
  halo.addColorStop(0, rgba(glow, 0.22)); halo.addColorStop(1, rgba(glow, 0));
  g.fillStyle = halo; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 2600; i++) {                            // a little grain
    g.fillStyle = `rgba(255,255,255,${Math.random() * 0.045})`;
    g.fillRect(Math.random() * W, Math.random() * H, 1.5, 1.5);
  }

  drawRecord(g, img, palette);
  drawSleeve(g, img, palette);

  // Words, centred in the space between the sleeve and the footer.
  const measureAt = (s, size) => { g.font = `600 ${size}px Fraunces, Georgia, serif`; return g.measureText(s).width; };
  const { size, lines } = fitTitle(track.name, measureAt, W - M * 2, [112, 98, 86, 74, 64], 2);
  const year = (track.album?.release_date ?? '').slice(0, 4);
  const details = [track.album?.name, year, bpm ? `${Math.round(bpm)} BPM` : null].filter(Boolean).join('  ·  ');
  const block = 26 + 22 + lines.length * size * 0.98 + 58 + (details ? 48 : 0);
  const top = SLEEVE.y + SLEEVE.s + 40, bottom = FOOT - 90;
  let y = top + Math.max(0, (bottom - top - block) / 2) + 26;
  g.textBaseline = 'alphabetic';
  g.fillStyle = toHex(glow);
  g.font = '500 26px "Space Grotesk", system-ui, sans-serif';
  if ('letterSpacing' in g) g.letterSpacing = '6px';
  g.fillText('NOW SPINNING', M, y);
  if ('letterSpacing' in g) g.letterSpacing = '0px';

  g.font = `600 ${size}px Fraunces, Georgia, serif`;
  g.fillStyle = INK;
  y += 22;
  for (const line of lines) { y += size * 0.98; g.fillText(line, M - 4, y); }

  y += 58;
  g.font = '500 38px "Space Grotesk", system-ui, sans-serif';
  g.fillStyle = 'rgba(243,236,225,0.82)';
  const artist = artistsOf(track);
  const artistLine = g.measureText(artist).width > W - M * 2 ? fitTitle(artist, (s) => g.measureText(s).width, W - M * 2, [38], 1).lines[0] : artist;
  g.fillText(artistLine, M, y);

  if (details) {
    y += 48;
    g.font = '400 24px "JetBrains Mono", ui-monospace, monospace';
    g.fillStyle = 'rgba(243,236,225,0.5)';
    g.fillText(fitTitle(details, (s) => g.measureText(s).width, W - M * 2, [24], 1).lines[0] ?? '', M, y);
  }

  // Footer.
  const fy = FOOT;
  g.fillStyle = 'rgba(243,236,225,0.12)'; g.fillRect(M, fy - 50, W - M * 2, 1.5);
  g.font = '600 34px Fraunces, Georgia, serif'; g.fillStyle = INK;
  g.fillText('Needledrop', M, fy);
  g.font = '400 21px "JetBrains Mono", ui-monospace, monospace'; g.fillStyle = 'rgba(243,236,225,0.45)';
  const site = `${location.host}${import.meta.env.BASE_URL}`.replace(/\/$/, '');
  g.textAlign = 'right'; g.fillText(site, W - M, fy); g.textAlign = 'left';

  return canvas;
}

const toBlob = (canvas) => new Promise((resolve, reject) => {
  try { canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('empty'))), 'image/png'); } catch (e) { reject(e); }
});

/** Makes the card as a PNG; if the cover can't be read back (cross-origin), makes it without. */
export async function makeCard(track, palette, bpm) {
  try { return await toBlob(await drawCard(track, palette, { bpm })); }
  catch { return toBlob(await drawCard(track, palette, { bpm, withCover: false })); }
}

/** The preview with Share / Download / Copy. `card` is { blob, track }. */
export default function ShareCard({ card, onClose }) {
  const [url, setUrl] = useState(null);
  const toast = useStore((s) => s.toast);
  const name = cardFileName(card.track);
  const file = typeof File !== 'undefined' ? new File([card.blob], name, { type: 'image/png' }) : null;
  const canShare = !!(file && navigator.canShare?.({ files: [file] }));
  const canCopy = typeof ClipboardItem !== 'undefined' && !!navigator.clipboard?.write;

  useEffect(() => {
    const u = URL.createObjectURL(card.blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [card.blob]);
  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    addEventListener('keydown', esc, true);
    return () => removeEventListener('keydown', esc, true);
  }, [onClose]);

  const download = () => {
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    toast('Saved the card to your downloads');
  };
  const copy = async () => {
    try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': card.blob })]); toast('Card copied. Paste it anywhere.'); }
    catch { toast('Couldn’t copy the picture here. Try Download instead.'); }
  };
  const share = async () => {
    try { await navigator.share({ files: [file], title: card.track.name, text: `Now spinning: ${card.track.name} by ${artistsOf(card.track)}` }); }
    catch (e) { if (e?.name !== 'AbortError') toast('Couldn’t open sharing. Try Download instead.'); }
  };

  return createPortal(
    <div className="card-overlay" role="dialog" aria-modal="true" aria-label="Your now-spinning card" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <figure className="card-preview">
        {url && <img src={url} alt={`Now spinning: ${card.track.name} by ${artistsOf(card.track)}`} />}
      </figure>
      <div className="card-side">
        <p className="eyebrow">Your card</p>
        <h2>Now spinning</h2>
        <p className="card-note">1080 × 1350, sized for stories and feeds.</p>
        <div className="card-actions">
          {canShare && <button className="cta" onClick={share}>Share…</button>}
          <button className={canShare ? 'ghost' : 'cta'} onClick={download} autoFocus={!canShare}>Download PNG</button>
          {canCopy && <button className="ghost" onClick={copy}>Copy image</button>}
          <button className="ghost" onClick={onClose}>Close <kbd>Esc</kbd></button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
