import { useRef, useState } from 'react';
import { useStore } from '../store.js';
import { login } from '../spotify/auth.js';
import { pixelDissolve } from '../lib/pixelDissolve.js';

/** Paint the hero (the big record and the glowing title) where they sit, so it can break into pixels.
 * The pixels play behind the rest of the page, so the text stays crisp while the hero crumbles. */
function paintHero(record, title) {
  const css = getComputedStyle(document.documentElement);
  const c1 = css.getPropertyValue('--c1').trim() || '#e8a54b';
  const c2 = css.getPropertyValue('--c2').trim() || '#b8452f';
  return (g) => {
    const r = record.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2, R = r.width / 2;
    g.save();
    g.globalAlpha = 0.85;
    for (let rr = R; rr > R * 0.11; rr -= 4) {           // grooves
      g.beginPath(); g.arc(cx, cy, rr, 0, Math.PI * 2);
      g.fillStyle = Math.round(rr / 4) % 2 ? '#1b1715' : '#141110';
      g.fill();
    }
    const label = g.createConicGradient(0.35, cx, cy);   // the label
    label.addColorStop(0, c2); label.addColorStop(0.5, c1); label.addColorStop(1, c2);
    g.globalAlpha = 0.4;
    g.beginPath(); g.arc(cx, cy, R * 0.22, 0, Math.PI * 2);
    g.fillStyle = label; g.fill();
    g.restore();

    const t = title.getBoundingClientRect();
    const ts = getComputedStyle(title);
    g.save();
    g.font = `${ts.fontStyle} ${ts.fontWeight} ${ts.fontSize} ${ts.fontFamily}`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = 'rgba(255,196,120,0.6)'; g.shadowBlur = 22;
    g.fillStyle = '#fff6e8';
    g.fillText(title.textContent, t.left + t.width / 2, t.top + t.height / 2);
    g.restore();
  };
}

export default function Login() {
  const error = useStore((s) => s.authError);
  const record = useRef(), title = useRef();
  const [leaving, setLeaving] = useState(false);

  // On the way out, the record and the title break into pixels, then we go to Spotify.
  const start = async () => {
    if (leaving) return;
    setLeaving(true);
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches && record.current && title.current) {
      const paint = paintHero(record.current, title.current);
      record.current.style.visibility = 'hidden';
      title.current.style.visibility = 'hidden';
      await pixelDissolve(paint, { into: record.current.parentElement });
    }
    login();
  };
  if (import.meta.env.DEV) window.__dissolveLogin = () => pixelDissolve(paintHero(record.current, title.current), { into: record.current.parentElement });

  return (
    <main className="login">
      <div className="login-record" ref={record} aria-hidden="true"><span /></div>
      <p className="eyebrow">A record room for your Spotify</p>
      <h1 className="glow" ref={title}>Needledrop</h1>
      <p className="lede">Your playlists become crates. Your songs become records. Drop the needle.</p>
      <button className="cta" onClick={start} disabled={leaving}>{leaving ? 'Opening Spotify…' : 'Log in with Spotify'}</button>
      {error && <p className="error">{error}</p>}
      <p className="fine">Needs Spotify Premium. Only accounts added to this app can log in.</p>
    </main>
  );
}
