// The landing page: what everyone sees first. A liquid-chrome title, a turntable that builds itself as
// you scroll, a marquee of covers, and two doors: the demo (anyone, no account) or your Spotify.
// Spotify only lets accounts its owner has added log in to this app, so the demo door comes first.
import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store.js';
import { login } from '../spotify/auth.js';
import { pixelDissolve } from '../lib/pixelDissolve.js';
import { demoLibrary } from '../demo.js';
import ChromeTitle from './ChromeTitle.jsx';
import LandingScene from './LandingScene.jsx';
import '../landing.css';

const STEPS = [
  ['01', 'Every song is a record.', 'Covers stay exactly as the artist made them. The record slides out of its sleeve and spins while it plays.'],
  ['02', 'Every playlist is a crate.', 'Your library becomes a record room. Walk the aisle, flick through a crate like a shop bin, peek inside without opening it.'],
  ['03', 'Drop the needle.', 'It plays through Spotify, in this tab or on your phone. Tap along to the beat and the whole room pulses with it.'],
];
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const DEMO_URL = `${import.meta.env.BASE_URL}?demo`;

function Doors({ onLogin, leaving }) {
  return (
    <div className="ld-doors">
      <a className="cta" href={DEMO_URL} data-cursor="Enter">Walk in without Spotify</a>
      <button className="ghost ld-login" onClick={onLogin} disabled={leaving}>{leaving ? 'Opening Spotify…' : 'Log in with Spotify'}</button>
    </div>
  );
}

export default function Login() {
  const error = useStore((s) => s.authError);
  const page = useRef(), title = useRef();
  const progress = useRef({ target: still() ? 1 : 0, smooth: still() ? 1 : 0 });
  const [leaving, setLeaving] = useState(false);
  const [covers, setCovers] = useState([]);

  // The demo's covers for the marquee, made once the page has settled.
  useEffect(() => {
    const id = (window.requestIdleCallback ?? setTimeout)(() => {
      try { setCovers(demoLibrary().flatMap((c) => c.tracks).map((t) => ({ id: t.id, url: t.album.images[0].url }))); } catch { /* no marquee */ }
    });
    return () => (window.cancelIdleCallback ?? clearTimeout)(id);
  }, []);

  // Scroll drives the turntable: three screens to build it, then it dims behind the covers.
  useEffect(() => {
    const el = page.current;
    const onScroll = () => {
      const vh = el.clientHeight, y = el.scrollTop;
      if (!still()) progress.current.target = Math.min(1, y / (vh * 3));
      el.style.setProperty('--intro', Math.min(1, y / (vh * 0.6)).toFixed(3));
      el.style.setProperty('--fade', Math.min(1, Math.max(0, (y - vh * 3) / vh)).toFixed(3));
    };
    onScroll();
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, []);

  // On the way out, the title breaks into pixels (if you can see it), then we go to Spotify.
  const start = async () => {
    if (leaving) return;
    setLeaving(true);
    const c = title.current, r = c?.getBoundingClientRect();
    if (c && r && r.bottom > 0 && r.top < innerHeight && !still() && c.tagName === 'CANVAS') {
      const paint = (g) => g.drawImage(c, r.left, r.top, r.width, r.height);
      c.style.visibility = 'hidden';
      await pixelDissolve(paint, { into: page.current });
    }
    login();
  };

  const half = Math.ceil(covers.length / 2);
  const row = (list, reverse) => (
    <div className={`ld-row ${reverse ? 'rev' : ''}`}>
      {[...list, ...list].map((c, i) => <img key={`${c.id}-${i}`} src={c.url} alt="" loading="lazy" />)}
    </div>
  );

  return (
    <main className="landing" ref={page}>
      <LandingScene progress={progress} cover={covers[3]?.url} />

      <section className="ld-hero">
        <p className="eyebrow">A record room for your Spotify</p>
        <h1 className="sr-only">Needledrop</h1>
        <ChromeTitle ref={title} text="Needledrop" />
        <p className="lede">Your playlists become crates. Your songs become records. Drop the needle.</p>
        <Doors onLogin={start} leaving={leaving} />
        {error && <p className="error">{error}</p>}
        <p className="fine">The demo needs nothing. Logging in needs Spotify Premium, and Spotify only lets in accounts added to this app.</p>
        <span className="ld-scroll" aria-hidden="true">Scroll</span>
      </section>

      {STEPS.map(([n, head, body]) => (
        <section className="ld-step" key={n}>
          <div>
            <span className="ld-num">{n}</span>
            <h2>{head}</h2>
            <p>{body}</p>
          </div>
        </section>
      ))}

      <section className="ld-covers">
        <h2>Your covers, untouched.</h2>
        {covers.length > 0 && (<>{row(covers.slice(0, half))}{row(covers.slice(half), true)}</>)}
      </section>

      <section className="ld-end">
        <h2>Drop the needle.</h2>
        <Doors onLogin={start} leaving={leaving} />
      </section>
    </main>
  );
}
