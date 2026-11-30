import { useEffect, useRef, useState } from 'react';
import { useStore, positionNow, currentTrack } from '../store.js';
import { controls } from '../spotify/player.js';
import { checkSaved, setSaved } from '../library.js';
import { mmss, artistsOf, openUrl } from '../lib/format.js';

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

  async function toggleLike() {
    if (!track) return;
    const next = !liked;
    try {
      await setSaved(track, next);
      s.toast(next ? 'Added to Liked Songs' : 'Removed from Liked Songs');
    } catch (e) {
      s.set({ saved: { ...useStore.getState().saved, [track.uri]: !next } });
      s.toast(`Couldn’t update Liked Songs: ${e.message}`);
    }
  }

  const ready = !!s.deviceId || !!s.remote;
  return (
    <footer className="transport">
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
            onClick={() => { const on = !s.state?.shuffle; if (on) s.fire('tunnel'); (s.demo ? Promise.resolve(s.sdk.setShuffle(on)) : controls.shuffle(on)).catch((e) => s.toast(e.message)); }}>⤨</button>
          <button className="icon" onClick={controls.prev} disabled={!track} aria-label="Previous">⏮</button>
          <button className="icon play" onClick={controls.toggle} disabled={!track} aria-label={paused ? 'Play' : 'Pause'}>{paused ? '▶' : '❚❚'}</button>
          <button className="icon" onClick={controls.next} disabled={!track} aria-label="Next">⏭</button>
          <button className={`icon small ${s.state?.repeat_mode ? 'on' : ''}`} disabled={!track} aria-label={['Repeat off', 'Repeat crate', 'Repeat this song'][s.state?.repeat_mode ?? 0]}
            onClick={() => { const next = ((s.state?.repeat_mode ?? 0) + 1) % 3; (s.demo ? Promise.resolve(s.sdk.setRepeat(next)) : controls.repeat(['off', 'context', 'track'][next])).catch((e) => s.toast(e.message)); }}>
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
        <input type="range" min="0" max="1" step="0.01" value={s.volume} onChange={(e) => controls.volume(Number(e.target.value))} aria-label="Volume" />
        <a className="powered" href="https://open.spotify.com" target="_blank" rel="noreferrer">Powered by Spotify</a>
      </div>
    </footer>
  );
}
