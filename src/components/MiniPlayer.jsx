// Pop-out mini player: a small window with the record spinning, so Needledrop can sit on top of
// whatever else you're doing. Chrome and Edge keep it above every other window (Document
// Picture-in-Picture); other browsers get an ordinary pop-up. One React tree drives both windows.
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useStore, positionNow, currentTrack } from '../store.js';
import { controls } from '../spotify/player.js';
import { checkSaved, toggleLiked, toggleShuffle } from '../library.js';
import { mmss, artistsOf } from '../lib/format.js';
import { toHex, legible } from '../lib/palette.js';
import { DEFAULT_PALETTE } from '../hooks/usePalette.js';
import '../mini.css';

const SIZE = { width: 320, height: 420 };
const hasPip = () => typeof window !== 'undefined' && 'documentPictureInPicture' in window;
export const canPopOut = () => hasPip() || (typeof window !== 'undefined' && typeof window.open === 'function');

/** Copy every stylesheet into the new window (readable ones inline, cross-origin ones as links). */
function copyStyles(from, to) {
  for (const sheet of from.styleSheets) {
    try {
      const style = to.createElement('style');
      style.textContent = [...sheet.cssRules].map((r) => r.cssText).join('\n');
      to.head.appendChild(style);
    } catch {
      if (!sheet.href) continue;
      const link = to.createElement('link');
      link.rel = 'stylesheet';
      link.href = sheet.href;
      to.head.appendChild(link);
    }
  }
}

/** Put the mini player into a window (a Picture-in-Picture window, a pop-up, or a test frame). */
export function mountIn(win) {
  const doc = win.document;
  doc.title = 'Needledrop';
  doc.documentElement.classList.add('mini-doc');
  doc.head.replaceChildren();
  copyStyles(document, doc);
  const root = doc.createElement('div');
  root.className = 'mini-root';
  doc.body.replaceChildren(root);
  win.addEventListener('pagehide', () => {
    if (useStore.getState().mini?.win === win) useStore.getState().set({ mini: null });
  });
  useStore.getState().set({ mini: { win, root } });
}

/** Open it. Call from a click or key press: browsers only allow new windows then. */
export async function openMini() {
  const s = useStore.getState();
  if (s.mini) { s.mini.win.focus?.(); return; }
  let win = null;
  try {
    win = hasPip()
      ? await window.documentPictureInPicture.requestWindow(SIZE)
      : window.open('', 'needledrop-mini', `popup,width=${SIZE.width},height=${SIZE.height}`);
  } catch { win = null; }
  if (!win) { s.toast('The browser blocked the mini player. Allow pop-ups for Needledrop, then try again.'); return; }
  mountIn(win);
}

export function closeMini() {
  const m = useStore.getState().mini;
  if (!m) return;
  useStore.getState().set({ mini: null });
  m.win.close();
}
export const toggleMini = () => (useStore.getState().mini ? closeMini() : openMini());

function Mini({ win }) {
  const track = useStore(currentTrack);
  const paused = useStore((s) => s.state?.paused ?? true);
  const shuffle = useStore((s) => !!s.state?.shuffle);
  const liked = useStore((s) => (track ? !!s.saved[track.uri] : false));
  const pal = useStore((s) => s.palette) ?? DEFAULT_PALETTE;
  const bar = useRef(), now = useRef(), left = useRef();

  // The progress line ticks on the mini window's own frames: the main tab's stop while it's hidden.
  useEffect(() => {
    let raf;
    const tick = () => {
      const st = useStore.getState();
      const dur = st.state?.duration ?? 0, pos = positionNow(st);
      if (bar.current) bar.current.style.transform = `scaleX(${dur ? Math.min(1, pos / dur) : 0})`;
      if (now.current) now.current.textContent = mmss(pos);
      if (left.current) left.current.textContent = `-${mmss(Math.max(0, dur - pos))}`;
      raf = win.requestAnimationFrame(tick);
    };
    raf = win.requestAnimationFrame(tick);
    return () => win.cancelAnimationFrame(raf);
  }, [win]);

  // Keys work inside the mini window too.
  useEffect(() => {
    const onKey = (e) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'Space') { e.preventDefault(); controls.toggle(); }
      else if (e.key === 'ArrowRight') controls.next();
      else if (e.key === 'ArrowLeft') controls.prev();
      else if (e.key === 's' || e.key === 'S') toggleShuffle();
      else if (e.key === 'l' || e.key === 'L') toggleLiked(currentTrack(useStore.getState()));
    };
    win.addEventListener('keydown', onKey);
    return () => win.removeEventListener('keydown', onKey);
  }, [win]);

  useEffect(() => {
    if (track) checkSaved(track).catch(() => {});
    win.document.title = track ? `${track.name} · ${artistsOf(track)}` : 'Needledrop';
  }, [track?.uri, win]); // eslint-disable-line react-hooks/exhaustive-deps

  const seek = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const dur = useStore.getState().state?.duration ?? 0;
    if (dur && r.width) controls.seek(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * dur);
  };
  const images = track?.album?.images ?? [];
  const big = images[0]?.url, label = (images[1] ?? images[0])?.url;
  const vars = { '--c1': toHex(pal[0]), '--c2': toHex(pal[1]), '--c3': toHex(pal[2]), '--glow': toHex(legible(pal[0])) };

  return (
    <div className={`mini ${paused ? 'paused' : 'playing'}`} style={vars}>
      {big && <div className="mini-bg" style={{ backgroundImage: `url("${big}")` }} />}
      <div className="mini-deck" aria-hidden="true">
        <div className="mini-disc">
          <div className="mini-label" style={label ? { backgroundImage: `url("${label}")` } : undefined} />
        </div>
        <div className="mini-arm" />
      </div>
      <div className="mini-meta">
        <b title={track?.name}>{track ? track.name : 'Nothing on the turntable'}</b>
        <span>{track ? artistsOf(track) : 'Pick a crate in Needledrop.'}</span>
      </div>
      <div className="mini-controls">
        <button className={`icon small ${shuffle ? 'on' : ''}`} onClick={toggleShuffle} disabled={!track}
          aria-label="Shuffle" aria-pressed={shuffle} title="Shuffle (S)">⤨</button>
        <button className="icon" onClick={controls.prev} disabled={!track} aria-label="Previous" title="Previous (←)">⏮</button>
        <button className="icon play" onClick={controls.toggle} disabled={!track} aria-label={paused ? 'Play' : 'Pause'}
          title="Play / pause (Space)">{paused ? '▶' : '❚❚'}</button>
        <button className="icon" onClick={controls.next} disabled={!track} aria-label="Next" title="Next (→)">⏭</button>
        <button className={`icon small like ${liked ? 'on' : ''}`} onClick={() => toggleLiked(track)} disabled={!track}
          aria-label={liked ? 'Remove from Liked Songs' : 'Save to Liked Songs'} aria-pressed={liked} title="Like (L)">♥</button>
      </div>
      <div className="mini-seek" onClick={seek} aria-hidden="true">
        <span className="mini-time" ref={now}>0:00</span>
        <div className="mini-line"><i ref={bar} /></div>
        <span className="mini-time" ref={left}>-0:00</span>
      </div>
    </div>
  );
}

/** Rendered by the shell; draws into the mini window while it's open. */
export default function MiniPortal() {
  const mini = useStore((s) => s.mini);
  // A pop-up (unlike Picture-in-Picture) would outlive the page: close it when the page goes.
  useEffect(() => {
    const bye = () => useStore.getState().mini?.win.close();
    addEventListener('pagehide', bye);
    return () => removeEventListener('pagehide', bye);
  }, []);
  return mini ? createPortal(<Mini win={mini.win} />, mini.root) : null;
}
