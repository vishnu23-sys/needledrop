// Queue: what's up next and what just played. Rows pinch and get sucked toward the
// spinning record as they scroll off the top (genie scroll).
// Spotify can add to the queue but not reorder or remove, so rows play on click instead.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useStore, currentTrack } from '../store.js';
import { spotify } from '../spotify/api.js';
import { controls } from '../spotify/player.js';
import { artistsOf, mmss } from '../lib/format.js';
import { freshQueue, playRequest } from '../lib/queue.js';
import { pickImage } from '../three/covers.js';

const ease = (t) => 1 - (1 - t) ** 3;

function useGenie(scroller) {
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    let raf = 0;
    const apply = () => {
      raf = 0;
      const box = el.getBoundingClientRect();
      const zone = box.height * 0.28; // rows inside this band at the top get pulled in
      for (const row of el.querySelectorAll('.q-row')) {
        const r = row.getBoundingClientRect();
        const fromTop = r.top + r.height / 2 - box.top;
        const fromBottom = box.bottom - (r.top + r.height / 2);
        const top = ease(Math.min(1, Math.max(0, fromTop / zone)));
        const bottom = ease(Math.min(1, Math.max(0, fromBottom / (zone * 0.6))));
        const k = Math.min(top, 0.35 + 0.65 * bottom);
        // Pinch horizontally toward the left (where the record is), tilt away, fade.
        row.style.transform = `perspective(700px) translateX(${-(1 - top) * 26}%) scaleX(${0.2 + 0.8 * k}) scaleY(${0.55 + 0.45 * k}) rotateX(${(1 - k) * 28}deg)`;
        row.style.opacity = String(0.15 + 0.85 * k);
        row.style.filter = k < 0.98 ? `blur(${(1 - k) * 2.5}px)` : '';
      }
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(apply); };
    apply();
    el.addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', onScroll);
    const mo = new MutationObserver(apply);
    mo.observe(el, { childList: true, subtree: true });
    return () => { el.removeEventListener('scroll', onScroll); removeEventListener('resize', onScroll); mo.disconnect(); cancelAnimationFrame(raf); };
  }, [scroller]);
}

function Row({ track, label, onPlay }) {
  return (
    <button className="q-row" onClick={onPlay}>
      <img src={pickImage(track.album?.images)} alt="" loading="lazy" />
      <span className="q-text">
        <span className="q-name">{track.name}</span>
        <span className="q-artist">{artistsOf(track)}</span>
      </span>
      <span className="q-label">{label}</span>
      <span className="q-dur">{mmss(track.duration_ms)}</span>
    </button>
  );
}

export default function Queue() {
  const s = useStore();
  const track = currentTrack(s);
  const [data, setData] = useState({ next: [], recent: [] });
  const scroller = useRef();
  useGenie(scroller);

  useEffect(() => {
    let live = true;
    (async () => {
      if (s.demo) {
        const tw = s.state?.track_window;
        return live && setData({ next: tw?.next_tracks ?? [], recent: [...(tw?.previous_tracks ?? [])].reverse().map((t) => ({ track: t, from: null })) });
      }
      // Spotify's queue lags behind a song change; freshQueue waits until it's about this song.
      const [next, r] = await Promise.all([
        freshQueue(() => spotify.queue(), track?.id, { live: () => live }),
        spotify.recent().catch(() => null),
      ]);
      if (!live || next === null) return;
      // Each just-played song keeps where it was played, so tapping it plays it there.
      setData({ next, recent: (r?.items ?? []).filter((i) => i.track).map((i) => ({ track: i.track, from: i.context?.uri ?? null })) });
    })();
    return () => { live = false; };
  }, [track?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const context = s.state?.context?.uri;
  const play = (t, where = { current: context }) => {
    if (s.demo) return s.sdk.load([t, ...data.next.filter((x) => x.id !== t.id)], 0, null);
    return controls.play(playRequest(t, where)).catch((e) => s.toast(e.message));
  };

  return (
    <div className="queue">
      <div className="q-now">
        {/* The cover stays square and untouched as the sleeve; the record slides out of it and spins. */}
        <div className={`q-deck ${track ? 'out' : ''} ${s.state && !s.state.paused ? 'spinning' : ''}`}>
          <div className="q-disc" aria-hidden="true">
            <div className="q-vinyl">
              <div className="q-disc-label"><span>{track?.name ?? ''}</span><i /></div>
            </div>
            <div className="q-sheen" />
          </div>
          {track ? <img className="q-sleeve" src={pickImage(track.album?.images)} alt={track.album?.name} /> : <div className="q-sleeve empty" />}
        </div>
        <p className="eyebrow">On the turntable</p>
        <h2>{track?.name ?? 'Nothing yet'}</h2>
        <p className="q-artist">{track ? artistsOf(track) : 'Pick a crate in the record room.'}</p>
      </div>
      <div className="q-list" ref={scroller}>
        <div className="q-spacer" />
        <h3>Up next</h3>
        {data.next.length === 0 && <p className="q-empty">Nothing queued. Press Q on a record while digging to add it.</p>}
        {data.next.map((t, i) => <Row key={`n${i}-${t.id}`} track={t} label={i === 0 ? 'next' : `+${i}`} onPlay={() => play(t)} />)}
        {data.recent.length > 0 && <h3>Just played</h3>}
        {data.recent.map(({ track: t, from }, i) => <Row key={`r${i}-${t.id}`} track={t} label="played" onPlay={() => play(t, { current: context, from })} />)}
        <div className="q-spacer" />
      </div>
    </div>
  );
}
