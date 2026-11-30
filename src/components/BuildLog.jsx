// First visit: the room builds itself from your library, with a typed log of what it's
// doing and your real numbers (self-building site). Shown once; add ?rebuild to see it again.
import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store.js';
import { api, spotify } from '../spotify/api.js';
import { loadCrates } from '../library.js';
import { demoLibrary } from '../demo.js';

const KEY = 'needledrop.built';
export const shouldBuild = () => new URLSearchParams(location.search).has('rebuild') || !localStorage.getItem(KEY);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fmt = (n) => Number(n).toLocaleString('en');

export default function BuildLog({ onDone }) {
  const [lines, setLines] = useState([]);
  const [progress, setProgress] = useState(0);
  const root = useRef();
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    let live = true;
    const say = async (text, done = 1) => {
      // Type the line out, then tick it off.
      for (let i = 1; i <= text.length && live; i += 2) {
        setLines((ls) => [...ls.slice(0, -1), { text: text.slice(0, i), ok: false }]);
        await sleep(12);
      }
      if (live) setLines((ls) => [...ls.slice(0, -1), { text, ok: true }]);
      if (live) setProgress(done);
    };
    const line = async (text, p) => {
      if (!live) return; // a cancelled run (e.g. React's dev double-mount) must not keep writing
      setLines((ls) => [...ls, { text: '', ok: false }]);
      await say(text, p);
      await sleep(160);
    };

    (async () => {
      await sleep(0); // let React's dev double-mount cancel the first run before it writes anything
      if (!live) return;
      const s = useStore.getState();
      try {
        await line(`Hello, ${s.me?.display_name ?? 'listener'}. Unlocking the shop…`, 0.12);
        const crates = s.demo ? demoLibrary() : await loadCrates();
        await line(`Found ${fmt(crates.length)} playlists. Building ${fmt(crates.length)} crates…`, 0.35);
        const liked = s.demo ? { total: 214 } : await api('/me/tracks', { query: { limit: 1 } }).catch(() => null);
        if (liked?.total != null) await line(`Pressing ${fmt(liked.total)} liked songs into vinyl…`, 0.55);
        const top = s.demo ? { items: [{ name: 'Paper Moons' }] } : await spotify.top('artists', 'short_term').catch(() => null);
        if (top?.items?.[0]) await line(`Filing ${top.items[0].name} at the front, where you keep reaching…`, 0.72);
        await line('Sweeping the floor. Hanging the lights…', 0.86);
        for (let i = 0; i < 30 && live && !useStore.getState().deviceId && !useStore.getState().remote; i++) await sleep(200);
        const st = useStore.getState();
        await line(st.deviceId ? 'Turntable connected. Dropping the needle.' : st.remote ? 'This browser can’t play, so I’ll drive your Spotify app instead.' : 'Turntable still warming up. Come in anyway.', 1);
        await sleep(500);
      } catch (e) {
        await line(`Something jammed (${e.message}). Opening the shop anyway.`, 1);
      }
      if (!live) return;
      localStorage.setItem(KEY, '1');
      root.current?.classList.add('leaving');
      await sleep(700);
      if (live) done.current();
    })();
    return () => { live = false; };
  }, []);

  return (
    <div className="build" ref={root} role="status" aria-live="polite">
      <div className="build-box">
        <p className="eyebrow">Needledrop · setting up your room</p>
        <ol className="build-lines">
          {lines.map((l, i) => (
            <li key={i} className={l.ok ? 'ok' : ''}><span className="build-mark">{l.ok ? '✓' : '›'}</span>{l.text}</li>
          ))}
        </ol>
        <div className="build-bar"><span style={{ width: `${progress * 100}%` }} /></div>
      </div>
    </div>
  );
}
