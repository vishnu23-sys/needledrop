// Demo mode (?demo): made-up crates and tracks with covers drawn in code,
// plus a fake turntable that behaves like the Spotify player. No login, no audio.
import { mulberry32 } from './lib/random.js';

const CRATES = [
  { name: 'Late Night Drive', hue: 18, tracks: ['Sodium Lights', 'Exit 41', 'Tail Lights in Rain', 'Overpass', 'Night Shift Radio', 'Blue Hour Merge', 'Mile Marker', 'Toll Booth Lullaby', 'Low Fuel', 'Home by Four'] },
  { name: 'Sunday Kitchen', hue: 95, tracks: ['Basil & Smoke', 'Window Open', 'Slow Rise', 'Cast Iron', 'Lemon Peel', 'Second Coffee', 'Radio on the Shelf', 'Flour Dust', 'Simmer', 'Plates Away'] },
  { name: 'Focus Room', hue: 210, tracks: ['Grid Paper', 'Quiet Fan', 'Margin Notes', 'Long Exposure', 'Tab Stop', 'White Noise Garden', 'Index', 'Draft Seven', 'Graphite', 'Done for Today'] },
  { name: 'Gym Floor', hue: 340, tracks: ['Chalk', 'Last Rep', 'Iron Lung', 'Pressure Plate', 'Redline', 'Spotter', 'Burnout', 'Second Wind', 'Cooldown', 'Locker 12'] },
];
const ARTISTS = ['Paper Moons', 'Velvet Static', 'Kito & the Tides', 'Marrow', 'Neon Orchard', 'Ada Lune', 'The Quiet Hours', 'Sol Arcade'];

function drawCover(seed, hue) {
  const r = mulberry32(seed);
  const c = document.createElement('canvas');
  c.width = c.height = 300;
  const g = c.getContext('2d');
  const h = (hue + r() * 50 - 25 + 360) % 360;
  g.fillStyle = `hsl(${h} ${40 + r() * 30}% ${18 + r() * 20}%)`;
  g.fillRect(0, 0, 300, 300);
  const style = Math.floor(r() * 3);
  for (let i = 0; i < 7; i++) {
    g.fillStyle = `hsl(${(h + r() * 80 - 40 + 360) % 360} ${50 + r() * 40}% ${35 + r() * 40}% / ${0.5 + r() * 0.5})`;
    if (style === 0) { g.beginPath(); g.arc(r() * 300, r() * 300, 20 + r() * 110, 0, Math.PI * 2); g.fill(); }
    else if (style === 1) g.fillRect(0, r() * 300, 300, 8 + r() * 40);
    else { g.save(); g.translate(150, 150); g.rotate(r() * Math.PI); g.fillRect(-150, -10 - r() * 30, 300, 20 + r() * 60); g.restore(); }
  }
  return c.toDataURL('image/jpeg', 0.85);
}

let library = null;
export function demoLibrary() {
  if (library) return library;
  library = CRATES.map((crate, ci) => {
    const tracks = crate.tracks.map((name, ti) => {
      const seed = ci * 100 + ti + 1;
      const r = mulberry32(seed);
      const art = drawCover(seed, crate.hue);
      const artist = ARTISTS[Math.floor(r() * ARTISTS.length)];
      return {
        id: `demo${seed}`, uri: `spotify:track:demo${seed}`, type: 'track', name,
        duration_ms: 150_000 + Math.floor(r() * 120_000),
        artists: [{ name: artist, uri: 'spotify:artist:demo' }],
        album: { name: `${name} (Single)`, uri: `spotify:album:demo${seed}`, images: [{ url: art, width: 300, height: 300 }], release_date: `20${14 + Math.floor(r() * 12)}` },
      };
    });
    return { id: `crate${ci}`, uri: `spotify:playlist:demo${ci}`, name: crate.name, owned: true, images: tracks[0].album.images, items: { total: tracks.length }, tracks };
  });
  return library;
}

/** A fake turntable with the same state shape as the Spotify Web Playback SDK. */
export function createDemoPlayer(onState) {
  let list = [], index = 0, paused = true, position = 0, at = performance.now(), context = null;
  const emit = () => {
    const now = performance.now();
    if (!paused) position += now - at;
    at = now;
    const cur = list[index];
    if (cur && position >= cur.duration_ms) { index = (index + 1) % list.length; position = 0; }
    onState(cur ? {
      paused, position, duration: list[index].duration_ms, timestamp: Date.now(), context: { uri: context },
      track_window: { current_track: list[index], previous_tracks: list.slice(Math.max(0, index - 2), index), next_tracks: list.slice(index + 1, index + 6) },
    } : null);
  };
  setInterval(() => { if (!paused) emit(); }, 1000);
  return {
    load(tracks, start = 0, ctx = null) { list = tracks; index = start; position = 0; paused = false; context = ctx; emit(); },
    togglePlay() { emit(); paused = !paused; emit(); },
    nextTrack() { if (list.length) { index = (index + 1) % list.length; position = 0; emit(); } },
    previousTrack() { if (list.length) { if (position > 3000) position = 0; else index = (index - 1 + list.length) % list.length; position = 0; emit(); } },
    seek(ms) { position = ms; at = performance.now(); emit(); },
    setVolume() {},
    queue(track) { list.splice(index + 1, 0, track); emit(); },
  };
}
