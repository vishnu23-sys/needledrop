// Keyboard media keys, headphone buttons and the Windows / macOS media controls drive Needledrop,
// and show the current cover, song and artist.
import { useEffect } from 'react';
import { useStore, currentTrack, positionNow } from '../store.js';
import { controls } from '../spotify/player.js';
import { mediaMetadata, positionState } from '../lib/mediaSession.js';

const session = typeof navigator !== 'undefined' && 'mediaSession' in navigator ? navigator.mediaSession : null;

function handle(action, fn) {
  try { session.setActionHandler(action, fn); } catch { /* this browser doesn't know the action */ }
}

export function useMediaSession() {
  const track = useStore(currentTrack);
  const state = useStore((s) => s.state);
  const paused = state?.paused ?? true;

  useEffect(() => {
    if (!session || typeof MediaMetadata === 'undefined') return;
    const m = mediaMetadata(track);
    session.metadata = m ? new MediaMetadata(m) : null;
  }, [track?.uri]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!session) return;
    session.playbackState = !track ? 'none' : paused ? 'paused' : 'playing';
    const ps = positionState(state, positionNow());
    try { if (ps) session.setPositionState(ps); } catch { /* not supported */ }
  }, [state, paused, track]);

  useEffect(() => {
    if (!session) return undefined;
    const skipBy = (sec) => controls.seek(positionNow() + sec * 1000);
    handle('play', () => { if (useStore.getState().state?.paused !== false) controls.toggle(); });
    handle('pause', () => controls.pause());
    handle('stop', () => controls.pause());
    handle('previoustrack', () => controls.prev());
    handle('nexttrack', () => controls.next());
    handle('seekbackward', (d) => skipBy(-(d?.seekOffset ?? 10)));
    handle('seekforward', (d) => skipBy(d?.seekOffset ?? 10));
    handle('seekto', (d) => { if (d?.seekTime != null) controls.seek(d.seekTime * 1000); });
    return () => {
      for (const a of ['play', 'pause', 'stop', 'previoustrack', 'nexttrack', 'seekbackward', 'seekforward', 'seekto']) handle(a, null);
      session.metadata = null;
    };
  }, []);
}
