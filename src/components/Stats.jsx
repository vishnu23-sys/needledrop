// Your listening: top artists and tracks (4 weeks / 6 months / all time), a 24-hour clock of
// when you play music, your genre mix and the decades your favourites come from (ECharts).
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { animate, stagger } from 'animejs';
import * as echarts from 'echarts/core';
import { BarChart, PieChart } from 'echarts/charts';
import { PolarComponent, TooltipComponent, GridComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import { useStore } from '../store.js';
import { spotify } from '../spotify/api.js';
import { demoStats } from '../demo.js';
import { artistMix, decades, genreMix, hourHistogram, peakPhrase } from '../lib/stats.js';
import { artistsOf } from '../lib/format.js';
import { pickImage } from '../three/covers.js';
import { playTrack } from '../library.js';
import CoverRibbon from './CoverRibbon.jsx';
import { controls } from '../spotify/player.js';
import { toHex } from '../lib/palette.js';
import { DEFAULT_PALETTE } from '../hooks/usePalette.js';

echarts.use([BarChart, PieChart, PolarComponent, TooltipComponent, GridComponent, CanvasRenderer]);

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
  return (
    <div className="st-list" onPointerMove={move} onPointerLeave={() => setHover(null)}>
      {artists.map((a, i) => (
        <button key={a.id} className={`st-li ${hover === i ? 'on' : ''} ${hover != null && hover !== i ? 'dim' : ''}`} style={{ '--i': i }}
          onPointerEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} onClick={() => onPlay(a)}>
          <span className="st-li-n">{String(i + 1).padStart(2, '0')}</span>
          <img className="st-li-thumb" src={pickImage(a.images)} alt="" loading="lazy" />
          <span className="st-li-name">{a.name}</span>
          <span className="st-li-line" />
          <span className="st-li-play">Play ↗</span>
        </button>
      ))}
      <div className={`st-float ${hover != null ? 'show' : ''}`} ref={card} aria-hidden="true">
        {artists.map((a, i) => <img key={a.id} src={pickImage(a.images)} className={hover === i ? 'on' : ''} alt="" />)}
      </div>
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
