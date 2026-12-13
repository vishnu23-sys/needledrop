import { useEffect, useRef, useState } from 'react';
import { useStore, positionNow, currentTrack } from '../store.js';
import { controls } from '../spotify/player.js';
import { checkSaved, cycleRepeat, toggleLiked, toggleShuffle } from '../library.js';
import { canPopOut, toggleMini } from './MiniPlayer.jsx';
import { mmss, artistsOf, openUrl } from '../lib/format.js';
import { sleepLevel, sleepRemaining } from '../lib/sleep.js';

function useTicker(on) {
  const [, force] = useState(0);
  useEffect(() => {
    if (!on) return;
    let raf;
    const loop = () => { force((n) => n + 1); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [on]);
}

const SLEEP_CHOICES = [['15 minutes', 15], ['30 minutes', 30], ['45 minutes', 45], ['1 hour', 60]];

/** Sleep timer: lift the needle after a while (or at the end of this song), fading out first. */
function SleepTimer({ hasTrack }) {
  const sleep = useStore((s) => s.sleep);
  const set = useStore((s) => s.set);
  const [open, setOpen] = useState(false);
  const [, tick] = useState(0);
  const box = useRef();

  useEffect(() => {
    if (!open) return;
    const close = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    addEventListener('pointerdown', close);
    return () => removeEventListener('pointerdown', close);
  }, [open]);

  // Count down, fade the last few seconds, then pause and put the volume back.
  useEffect(() => {
    if (!sleep) return undefined;
    let faded = false;
    const id = setInterval(() => {
      tick((n) => n + 1);
      const s = useStore.getState();
      const left = sleepRemaining(s.sleep, Date.now(), positionNow(s), s.state?.duration ?? 0);
      if (left == null) return;
      const level = sleepLevel(left);
      if (level < 1 && s.state && !s.state.paused) { controls.level(s.volume * level); faded = true; }
      if (left <= 0) {
        clearInterval(id);
        Promise.resolve(controls.pause()).finally(() => setTimeout(() => controls.level(useStore.getState().volume), 900));
        faded = false;
        s.set({ sleep: null });
        s.toast('The needle lifted. Sleep well ☾');
      }
    }, 300);
    return () => { clearInterval(id); if (faded) controls.level(useStore.getState().volume); };
  }, [sleep]);

  const s = useStore.getState();
  const left = sleepRemaining(sleep, Date.now(), positionNow(s), s.state?.duration ?? 0);
  const pick = (timer, text) => { set({ sleep: timer }); setOpen(false); useStore.getState().toast(text); };
  return (
    <div className="sleep" ref={box}>
      <button className={`sleep-btn ${sleep ? 'on' : ''}`} onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open}
        title="Sleep timer" aria-label={sleep ? `Sleep timer: ${mmss(left ?? 0)} left` : 'Sleep timer'}>
        ☾{sleep && left != null && <span>{mmss(left)}</span>}
      </button>
      {open && (
        <div className="sleep-menu" role="menu">
          <p className="eyebrow">Lift the needle in…</p>
          {SLEEP_CHOICES.map(([label, min]) => (
            <button key={min} role="menuitem" onClick={() => pick({ mode: 'time', at: Date.now() + min * 60000 }, `Sleep timer: ${label}`)}>{label}</button>
          ))}
          <button role="menuitem" disabled={!hasTrack} onClick={() => pick({ mode: 'track' }, 'Stopping at the end of this song')}>End of this song</button>
          {sleep && <button role="menuitem" className="off" onClick={() => pick(null, 'Sleep timer off')}>Turn off</button>}
        </div>
      )}
    </div>
  );
}

export default function Transport() {
  const s = useStore();
  const track = currentTrack(s);
  const paused = s.state?.paused ?? true;
  useTicker(!paused);
  const dur = s.state?.duration ?? 0;
  const pos = positionNow(s);
  const [scrub, setScrub] = useState(null);
  const scrubRef = useRef(null); // the latest drag value, for the release handler
  const commitScrub = () => {
    if (scrubRef.current == null) return;
    controls.seek(scrubRef.current);
    scrubRef.current = null;
    setScrub(null);
  };
  // Let go anywhere (even off the bar) and the seek still happens.
  useEffect(() => {
    addEventListener('pointerup', commitScrub);
    return () => removeEventListener('pointerup', commitScrub);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const liked = track ? s.saved[track.uri] : false;
  const seekRef = useRef(null);

  // Know whether the current track is in your library.
  useEffect(() => {
    if (track) checkSaved(track).catch(() => {});
  }, [track?.uri]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleLike = () => toggleLiked(track);

  const ready = !!s.deviceId || !!s.remote;
  return (
    <footer className="transport" onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); e.currentTarget.style.setProperty('--mx', `${((e.clientX - r.left) / r.width) * 100}%`); }}>
      <div className="t-track">
        {track ? (
          <>
            <a href={openUrl(track.album?.uri)} target="_blank" rel="noreferrer" className="t-art">
              <img src={track.album?.images?.at(-1)?.url} alt={track.album?.name} />
            </a>
            <div className="t-meta">
              <a href={openUrl(track.uri)} target="_blank" rel="noreferrer" className="t-title">{track.name}</a>
              <span className="t-artist">{artistsOf(track)}</span>
            </div>
            <button className={`icon like ${liked ? 'on' : ''}`} onClick={toggleLike} aria-label={liked ? 'Remove from Liked Songs' : 'Save to Liked Songs'}>♥</button>
          </>
        ) : (
          <span className="t-idle">{ready ? 'Pick a crate and drop the needle.' : 'Connecting the turntable…'}</span>
        )}
      </div>
      <div className="t-controls">
        <div className="t-buttons">
          <button className={`icon small ${s.state?.shuffle ? 'on' : ''}`} disabled={!track} aria-label="Shuffle" aria-pressed={!!s.state?.shuffle}
            onClick={toggleShuffle} title="Shuffle (S)">⤨</button>
          <button className="icon" onClick={controls.prev} disabled={!track} aria-label="Previous">⏮</button>
          <button className="icon play" onClick={controls.toggle} disabled={!track} aria-label={paused ? 'Play' : 'Pause'}>{paused ? '▶' : '❚❚'}</button>
          <button className="icon" onClick={controls.next} disabled={!track} aria-label="Next">⏭</button>
          <button className={`icon small ${s.state?.repeat_mode ? 'on' : ''}`} disabled={!track} aria-label={['Repeat off', 'Repeat crate', 'Repeat this song'][s.state?.repeat_mode ?? 0]}
            onClick={cycleRepeat} title="Repeat (R)">
            {s.state?.repeat_mode === 2 ? '⟲¹' : '⟲'}
          </button>
        </div>
        <div className="t-seek">
          <span>{mmss(scrub ?? pos)}</span>
          <input ref={seekRef} type="range" min="0" max={dur || 1} value={scrub ?? pos} disabled={!track}
            onChange={(e) => { scrubRef.current = Number(e.target.value); setScrub(scrubRef.current); }}
            onKeyUp={commitScrub}
            aria-label="Seek" />
          <span>{mmss(dur)}</span>
        </div>
      </div>
      <div className="t-right">
        {canPopOut() && (
          <button className={`icon small ${s.mini ? 'on' : ''}`} onClick={toggleMini} aria-pressed={!!s.mini}
            aria-label={s.mini ? 'Close the mini player' : 'Pop out a mini player'} title="Mini player (M)">
            <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden="true">
              <rect x="1.5" y="4.5" width="10" height="10" rx="2" /><path d="M9 1.5h5.5V7M14.5 1.5 8 8" />
            </svg>
          </button>
        )}
        <SleepTimer hasTrack={!!track} />
        <input type="range" min="0" max="1" step="0.01" value={s.volume} onChange={(e) => controls.volume(Number(e.target.value))} aria-label="Volume" />
        <a className="powered" href="https://open.spotify.com" target="_blank" rel="noreferrer">Powered by Spotify</a>
      </div>
    </footer>
  );
}
