// Your listening: top artists and tracks (4 weeks / 6 months / all time), a 24-hour clock of
// when you play music, your genre mix and the decades your favourites come from (ECharts).
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { animate, stagger } from 'animejs';
import * as echarts from 'echarts/core';
import { BarChart, PieChart } from 'echarts/charts';
import { PolarComponent, TooltipComponent, GridComponent, GraphicComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import { useStore } from '../store.js';
import { spotify } from '../spotify/api.js';
import { demoStats } from '../demo.js';
import { artistMix, decades, genreMix, hourHistogram, peakPhrase, raceFrames } from '../lib/stats.js';
import { artistsOf } from '../lib/format.js';
import { pickImage } from '../three/covers.js';
import { playTrack } from '../library.js';
import CoverRibbon from './CoverRibbon.jsx';
import { controls } from '../spotify/player.js';
import { toHex } from '../lib/palette.js';
import { DEFAULT_PALETTE } from '../hooks/usePalette.js';

echarts.use([BarChart, PieChart, PolarComponent, TooltipComponent, GridComponent, GraphicComponent, CanvasRenderer]);

const RANGES = [['short_term', 'Last 4 weeks'], ['medium_term', 'Last 6 months'], ['long_term', 'All time']];
const INK = '#b9b0a3', LINE = 'rgba(243,236,225,0.12)';
const tooltip = { backgroundColor: 'rgba(24,20,18,0.95)', borderColor: LINE, textStyle: { color: '#f3ece1', fontFamily: 'Space Grotesk' } };

function Chart({ option, className }) {
  const el = useRef(), chart = useRef();
  useLayoutEffect(() => {
    chart.current = echarts.init(el.current, null, { renderer: 'canvas' });
    const ro = new ResizeObserver(() => chart.current?.resize());
    ro.observe(el.current);
    return () => { ro.disconnect(); chart.current?.dispose(); };
  }, []);
  useEffect(() => { chart.current?.setOption(option, true); }, [option]);
  return <div ref={el} className={className} />;
}

function clockOption(hist, pal) {
  return {
    tooltip: { ...tooltip, formatter: (p) => `${String(p.dataIndex).padStart(2, '0')}:00 · ${p.value} play${p.value === 1 ? '' : 's'}` },
    polar: { radius: ['22%', '82%'] },
    angleAxis: {
      type: 'category', data: hist.map((_, h) => String(h).padStart(2, '0')), startAngle: 90, clockwise: true,
      axisLine: { lineStyle: { color: LINE } }, axisTick: { show: false },
      axisLabel: { color: INK, fontFamily: 'JetBrains Mono', fontSize: 10, interval: 2 },
    },
    radiusAxis: { show: false },
    series: [{
      type: 'bar', coordinateSystem: 'polar', data: hist, roundCap: true, barWidth: '70%',
      itemStyle: { color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: toHex(pal[0]) }, { offset: 1, color: toHex(pal[1]) }]) },
      emphasis: { itemStyle: { color: '#fff' } },
      animationDelay: (i) => i * 25,
    }],
  };
}

function genreOption(mix, pal) {
  const colors = [pal[0], pal[1], pal[2]].map(toHex).concat(['#e8a54b', '#7d9c8f', '#b56a8a', '#8b7fb8', '#5a5048']);
  return {
    tooltip: { ...tooltip, formatter: '{b}' },
    color: colors,
    series: [{
      type: 'pie', roseType: 'radius', radius: ['18%', '78%'], data: mix, itemStyle: { borderColor: '#0d0b0a', borderWidth: 2, borderRadius: 4 },
      label: { color: INK, fontFamily: 'Space Grotesk', fontSize: 12 }, labelLine: { lineStyle: { color: LINE } },
      animationType: 'scale', animationEasing: 'elasticOut',
    }],
  };
}

function decadeOption(dec, pal) {
  const keys = Object.keys(dec);
  return {
    tooltip: { ...tooltip, trigger: 'axis', axisPointer: { type: 'shadow' } },
    grid: { left: 8, right: 8, top: 10, bottom: 24, containLabel: true },
    xAxis: { type: 'category', data: keys, axisLine: { lineStyle: { color: LINE } }, axisTick: { show: false }, axisLabel: { color: INK, fontFamily: 'JetBrains Mono' } },
    yAxis: { type: 'value', minInterval: 1, splitLine: { lineStyle: { color: LINE } }, axisLabel: { color: INK } },
    series: [{ type: 'bar', data: keys.map((k) => dec[k]), barWidth: '50%', itemStyle: { color: toHex(pal[0]), borderRadius: [6, 6, 0, 0] } }],
  };
}

/** Top artists as big type. Hover a name and their photo floats up by the cursor, tilting as you move. */
function ArtistList({ artists, onPlay }) {
  const [hover, setHover] = useState(null);
  const card = useRef();
  const pos = useRef({ x: 0, y: 0, tx: 0, ty: 0 });
  useEffect(() => {
    let raf;
    const loop = () => {
      const p = pos.current;
      p.x += (p.tx - p.x) * 0.16;
      p.y += (p.ty - p.y) * 0.16;
      const tilt = Math.max(-14, Math.min(14, (p.tx - p.x) * 0.12));
      if (card.current) card.current.style.transform = `translate(${p.x}px, ${p.y}px) translate(34px, -50%) rotate(${tilt}deg)`;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  const move = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    pos.current.tx = e.clientX - r.left;
    pos.current.ty = e.clientY - r.top;
  };
  const [open, setOpen] = useState(null);
  return (
    <div className="st-list" onPointerMove={move} onPointerLeave={() => setHover(null)}>
      {artists.map((a, i) => (
        <div key={a.id} className={`st-item ${open === i ? 'open' : ''}`} onPointerEnter={() => setHover(open === i ? null : i)}>
          <button className={`st-li ${hover === i ? 'on' : ''} ${hover != null && hover !== i ? 'dim' : ''}`} style={{ '--i': i }}
            onFocus={() => setHover(i)} onBlur={() => setHover(null)} aria-expanded={open === i}
            onClick={() => { setOpen(open === i ? null : i); setHover(null); }} data-cursor={open === i ? 'Close' : 'Open'}>
            <span className="st-li-n">{String(i + 1).padStart(2, '0')}</span>
            <img className="st-li-thumb" src={pickImage(a.images)} alt="" loading="lazy" />
            <span className="st-li-name">{a.name}</span>
            <span className="st-li-line" />
            <span className="st-li-play">{open === i ? '−' : '+'}</span>
          </button>
          {/* Opens like a drawer: the photo large, what they sound like, and a play button. */}
          <div className="st-more" inert={open !== i}>
            <div className="st-more-in">
              <img src={pickImage(a.images)} alt="" loading="lazy" />
              <div>
                <p className="st-more-k">Number {i + 1} for you</p>
                {a.genres?.length > 0 && <p className="st-more-g">{[...new Set(a.genres)].slice(0, 3).join(' · ')}</p>}
                {a.followers?.total != null && <p className="st-more-k">{a.followers.total.toLocaleString()} followers</p>}
                <button className="cta small" onClick={() => onPlay(a)}>Play {a.name}</button>
              </div>
            </div>
          </div>
        </div>
      ))}
      <div className={`st-float ${hover != null ? 'show' : ''}`} ref={card} aria-hidden="true">
        {artists.map((a, i) => <img key={a.id} src={pickImage(a.images)} className={hover === i ? 'on' : ''} alt="" />)}
      </div>
    </div>
  );
}

// The race runs from your oldest taste to your newest (racing bars reel).
const RACE = [['long_term', 'All time'], ['medium_term', 'Last 6 months'], ['short_term', 'Last 4 weeks']];

/** Your top artists racing from all time to the last 4 weeks. Starts when it scrolls into view. */
function ArtistRace({ lists, palette }) {
  const el = useRef(), chart = useRef(), timer = useRef();
  const [step, setStep] = useState(-1);
  const { names, frames } = raceFrames(lists, 8);
  const colors = [palette[0], palette[1], palette[2]].map(toHex).concat(['#e8a54b', '#7d9c8f', '#b56a8a', '#8b7fb8', '#c0582c']);

  useLayoutEffect(() => {
    const c = echarts.init(el.current, null, { renderer: 'canvas' });
    chart.current = c;
    const ro = new ResizeObserver(() => c.resize());
    ro.observe(el.current);
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); setStep(0); } }, { threshold: 0.4 });
    io.observe(el.current);
    return () => { ro.disconnect(); io.disconnect(); c.dispose(); };
  }, []);

  useEffect(() => {
    const c = chart.current;
    if (!c || step < 0 || !names.length) return undefined;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const at = still ? frames.length - 1 : Math.min(step, frames.length - 1);
    c.setOption({
      animationDuration: 0, animationDurationUpdate: still ? 0 : 1600, animationEasing: 'linear', animationEasingUpdate: 'cubicInOut',
      grid: { left: 8, right: 30, top: 6, bottom: 6, containLabel: true },
      xAxis: { type: 'value', max: 'dataMax', show: false },
      yAxis: {
        type: 'category', data: names, inverse: true, max: Math.min(names.length, 8) - 1,
        axisLine: { show: false }, axisTick: { show: false },
        axisLabel: { color: '#f3ece1', fontFamily: 'Space Grotesk', fontSize: 13, width: 130, overflow: 'truncate' },
        animationDuration: 300, animationDurationUpdate: 300,
      },
      series: [{
        type: 'bar', realtimeSort: true, data: frames[at], barWidth: '62%',
        itemStyle: { borderRadius: [0, 6, 6, 0], color: (p) => colors[p.dataIndex % colors.length] },
        label: { show: true, position: 'right', color: '#b9b0a3', fontFamily: 'JetBrains Mono', fontSize: 11, formatter: (p) => (p.value ? '' : 'gone') },
      }],
      graphic: [{ type: 'text', right: 36, bottom: 18, style: { text: RACE[at][1], font: '300 30px Fraunces, serif', fill: 'rgba(243,236,225,0.35)' } }],
    });
    if (!still && step < frames.length - 1) timer.current = setTimeout(() => setStep(step + 1), 2300);
    return () => clearTimeout(timer.current);
  }, [step, names.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="st-card st-race">
      <div className="st-race-top">
        <div><h3>How your top artists moved</h3><p className="st-sub">All time, then the last 6 months, then the last 4 weeks</p></div>
        <button className="ghost" onClick={() => { chart.current?.clear(); setStep(0); }} disabled={step < frames.length - 1}>Replay</button>
      </div>
      <div ref={el} className="st-chart race" />
    </div>
  );
}

/** The holo card as a 750×1050 PNG: photo, rainbow foil, the dark fade and the type, like on screen. */
async function holoPng(artist, label) {
  const W = 750, H = 1050, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  await document.fonts.load('600 80px Fraunces').catch(() => {});
  g.beginPath(); g.roundRect(0, 0, W, H, 44); g.clip();
  g.fillStyle = '#1a1411'; g.fillRect(0, 0, W, H);
  const src = pickImage(artist.images);
  if (src) {
    try {
      const img = await new Promise((ok, no) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = no; i.src = src; });
      const k = Math.max(W / img.width, H / img.height);
      g.drawImage(img, (W - img.width * k) / 2, (H - img.height * k) / 2, img.width * k, img.height * k);
    } catch { /* no photo: the foil and type still make a card */ }
  }
  // Foil: rainbow bands dodged into the photo, fading in from the top third.
  const foil = document.createElement('canvas'); foil.width = W; foil.height = H;
  const f = foil.getContext('2d');
  const band = f.createLinearGradient(0, 0, W, H * 0.6);
  ['#ff6fa8', '#ffd36e', '#6ff3c0', '#6ec4ff', '#c46fff', '#ff6fa8', '#ffd36e', '#6ff3c0'].forEach((col, i, a) => band.addColorStop(i / (a.length - 1), col));
  f.fillStyle = band; f.fillRect(0, 0, W, H);
  f.globalCompositeOperation = 'destination-in';
  const mask = f.createLinearGradient(0, H * 0.1, 0, H * 0.45);
  mask.addColorStop(0, 'rgba(0,0,0,0)'); mask.addColorStop(1, 'rgba(0,0,0,1)');
  f.fillStyle = mask; f.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'color-dodge'; g.globalAlpha = 0.55; g.drawImage(foil, 0, 0);
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  const glare = g.createRadialGradient(W * 0.3, H * 0.25, 0, W * 0.3, H * 0.25, W * 0.7);
  glare.addColorStop(0, 'rgba(255,255,255,0.22)'); glare.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = glare; g.fillRect(0, 0, W, H);
  const fade = g.createLinearGradient(0, H * 0.55, 0, H);
  fade.addColorStop(0, 'rgba(10,8,7,0)'); fade.addColorStop(1, 'rgba(10,8,7,0.9)');
  g.fillStyle = fade; g.fillRect(0, 0, W, H);
  // Type
  g.fillStyle = '#e8a54b'; g.font = '500 26px "JetBrains Mono", monospace';
  g.fillText('N O .  1', 48, H - 200);
  g.fillStyle = '#fff'; let size = 84;
  do { g.font = `600 ${size}px Fraunces, Georgia, serif`; size -= 4; } while (g.measureText(artist.name).width > W - 96 && size > 36);
  g.fillText(artist.name, 48, H - 112);
  g.fillStyle = 'rgba(243,236,225,0.75)'; g.font = '400 28px "Space Grotesk", sans-serif';
  g.fillText(`${label}${artist.genres?.[0] ? ` · ${artist.genres[0]}` : ''}`, 48, H - 62);
  g.font = '500 20px "JetBrains Mono", monospace'; g.fillStyle = 'rgba(243,236,225,0.45)'; g.textAlign = 'right';
  g.fillText('NEEDLEDROP', W - 44, 62);
  g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 3; g.beginPath(); g.roundRect(1.5, 1.5, W - 3, H - 3, 43); g.stroke();
  return new Promise((ok, no) => {
    try { c.toBlob((b) => (b ? ok(b) : no(new Error('empty'))), 'image/png'); } catch (e) { no(e); } // a photo without CORS taints the canvas
  });
}

/** Your #1 artist as a holographic trading card: it tilts towards the pointer and the foil shifts. */
function HoloCard({ artist, label }) {
  const card = useRef();
  const toast = useStore((s) => s.toast);
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    try {
      const url = URL.createObjectURL(await holoPng(artist, label));
      const a = document.createElement('a');
      a.href = url; a.download = `needledrop-no1-${artist.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      toast('Saved the card to your downloads');
    } catch { toast('Couldn’t make the card image this time'); }
    setSaving(false);
  };
  const move = (e) => {
    const r = card.current.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    card.current.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
    card.current.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
    card.current.style.setProperty('--rx', `${((x - 0.5) * 22).toFixed(2)}deg`);
    card.current.style.setProperty('--ry', `${((0.5 - y) * 22).toFixed(2)}deg`);
  };
  const leave = () => { for (const k of ['--mx', '--my', '--rx', '--ry']) card.current.style.removeProperty(k); };
  return (
    <div className="holo" onPointerMove={move} onPointerLeave={leave}>
      <div className="holo-card" ref={card}>
        <img src={pickImage(artist.images)} alt="" />
        <div className="holo-foil" />
        <div className="holo-text">
          <span className="holo-no">No. 1</span>
          <strong>{artist.name}</strong>
          <span>{label}{artist.genres?.[0] ? ` · ${artist.genres[0]}` : ''}</span>
        </div>
        <div className="holo-glare" />
      </div>
      <button className="ghost holo-save" onClick={save} disabled={saving}>{saving ? 'Making it…' : 'Save card'}</button>
    </div>
  );
}

export default function Stats() {
  const { demo, toast, go } = useStore();
  const palette = useStore((s) => s.palette) ?? DEFAULT_PALETTE;
  const [range, setRange] = useState('short_term');
  const [data, setData] = useState(null);
  const [recent, setRecent] = useState(null);
  const grid = useRef();
  const [race, setRace] = useState(null); // top artists for each period, oldest first

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const lists = demo
          ? RACE.map(([r]) => demoStats(r).artists.items)
          : await Promise.all(RACE.map(([r]) => spotify.top('artists', r).then((x) => x?.items ?? [])));
        if (live) setRace(lists);
      } catch { /* the race just doesn't show */ }
    })();
    return () => { live = false; };
  }, [demo]);

  useEffect(() => {
    let live = true;
    setData(null);
    (async () => {
      try {
        if (demo) {
          const d = demoStats(range);
          if (live) { setData({ tracks: d.tracks.items, artists: d.artists.items }); setRecent(d.recent.items); }
          return;
        }
        const [t, a] = await Promise.all([spotify.top('tracks', range), spotify.top('artists', range)]);
        if (live) setData({ tracks: t?.items ?? [], artists: a?.items ?? [] });
      } catch (e) { toast(`Couldn’t load your stats: ${e.message}`); }
    })();
    return () => { live = false; };
  }, [range, demo, toast]);

  useEffect(() => {
    if (demo) return;
    spotify.recent().then((r) => setRecent(r?.items ?? [])).catch(() => setRecent([]));
  }, [demo]);

  useEffect(() => {
    if (!data || !grid.current) return;
    animate(grid.current.querySelectorAll('.st-cover'), { opacity: [0, 1], scale: [0.85, 1], delay: stagger(30), duration: 600, ease: 'outBack' });
  }, [data]);

  // The 3D cover ribbon on roomy screens; the plain grid on phones or with reduced motion.
  const ribbonOk = matchMedia('(min-width: 721px)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hist = hourHistogram(recent);
  const genres = data ? genreMix(data.artists) : [];
  const byGenre = genres.length > 0; // Spotify no longer sends genres to most apps; fall back to artists
  const mix = byGenre ? genres : data ? artistMix(data.tracks) : [];
  const dec = data ? decades(data.tracks) : {};

  return (
    <div className="stats">
      <header className="st-head">
        <div>
          <p className="eyebrow">Your listening</p>
          <h2>{data?.artists?.[0] ? <>Lately it’s been a lot of <em>{data.artists[0].name}</em>.</> : 'Reading your records…'}</h2>
        </div>
        <div className="st-ranges" role="tablist">
          {RANGES.map(([id, label]) => (
            <button key={id} role="tab" aria-selected={range === id} className={range === id ? 'on' : ''} onClick={() => setRange(id)}>{label}</button>
          ))}
        </div>
      </header>

      {data?.artists?.[0] && (
        <section className="st-top">
          <HoloCard artist={data.artists[0]} label={RANGES.find(([id]) => id === range)[1]} />
          {race?.some((l) => l.length) && <ArtistRace lists={race} palette={palette} />}
        </section>
      )}

      <section className="st-charts">
        <div className="st-card">
          <h3>When you listen</h3>
          <p className="st-sub">{recent ? peakPhrase(hist) : '…'} <span>(last 50 plays)</span></p>
          {recent && <Chart className="st-chart" option={clockOption(hist, palette)} />}
        </div>
        {mix.length > 0 && (
          <div className="st-card">
            <h3>{byGenre ? 'Your genre mix' : 'Who fills your top songs'}</h3>
            <p className="st-sub">{byGenre ? 'From your top artists, weighted by rank' : 'Your top 20 songs, weighted by rank'}</p>
            <Chart className="st-chart" option={genreOption(mix, palette)} />
          </div>
        )}
        {Object.keys(dec).length > 0 && (
          <div className="st-card">
            <h3>Which decades</h3>
            <p className="st-sub">Release years of your top songs</p>
            <Chart className="st-chart short" option={decadeOption(dec, palette)} />
          </div>
        )}
      </section>

      <section ref={grid}>
        <h3 className="st-h">Top artists</h3>
        {data?.artists?.length > 0 && (
          <ArtistList artists={data.artists.slice(0, 10)}
            onPlay={(a) => (demo ? toast('Demo artists can’t be played') : controls.play({ context: a.uri }).then(() => go('now')).catch((e) => toast(e.message)))} />
        )}
        <h3 className="st-h">Top songs</h3>
        {data?.tracks?.length > 2 && ribbonOk && (
          <CoverRibbon tracks={data.tracks.slice(0, 20)} onPick={(t) => playTrack(t).then(() => go('now')).catch((e) => toast(e.message))} />
        )}
        <div className={`st-row ${ribbonOk ? 'st-row-hidden' : ''}`}>
          {data?.tracks?.slice(0, 10).map((t, i) => (
            <button key={t.id} className="st-cover" onClick={() => playTrack(t).then(() => go('now')).catch((e) => toast(e.message))}>
              <img src={pickImage(t.album?.images)} alt="" loading="lazy" />
              <span className="st-rank">{i + 1}</span>
              <span className="st-name">{t.name}</span>
              <span className="st-by">{artistsOf(t)}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
