import { describe, it, expect } from 'vitest';
import { tapsToTempo, beatPulse, beatIndex } from '../src/lib/tempo.js';

describe('tap tempo', () => {
  it('needs at least 4 taps', () => {
    expect(tapsToTempo([0, 500, 1000])).toBe(null);
  });

  it('finds the bpm from steady taps (song position in ms)', () => {
    const t = tapsToTempo([10_000, 10_500, 11_000, 11_500, 12_000]);
    expect(t.bpm).toBeCloseTo(120, 5);
  });

  it('ignores one sloppy tap', () => {
    const t = tapsToTempo([0, 600, 1200, 1950, 2400, 3000]);
    expect(Math.round(t.bpm)).toBe(100);
  });

  it('remembers where the beats fall in the song', () => {
    const t = tapsToTempo([1_250, 1_750, 2_250, 2_750]);
    expect(t.offset).toBeCloseTo(250, 0); // beats at 250, 750, 1250... ms
  });

  it('only uses the latest run of taps after a long pause', () => {
    const t = tapsToTempo([0, 400, 800, 1200, 9000, 9600, 10200, 10800]);
    expect(Math.round(t.bpm)).toBe(100);
  });
});

describe('beatPulse', () => {
  it('peaks on the beat and fades before the next one', () => {
    const tempo = { bpm: 120, offset: 250 };
    expect(beatPulse(tempo, 250)).toBeCloseTo(1, 5);
    expect(beatPulse(tempo, 750)).toBeCloseTo(1, 5);
    expect(beatPulse(tempo, 600)).toBeLessThan(0.2);
  });

  it('breathes slowly when the tempo is unknown', () => {
    const v = [0, 1000, 2000, 3000].map((ms) => beatPulse(null, ms));
    for (const x of v) expect(x).toBeGreaterThanOrEqual(0);
    for (const x of v) expect(x).toBeLessThanOrEqual(0.35);
  });

  it('never goes above 200 BPM: tapping on every half beat halves back into range', () => {
    const fast = [0, 1, 2, 3, 4, 5].map((i) => i * 187.5); // 320 BPM
    expect(tapsToTempo(fast).bpm).toBeCloseTo(160);
    const veryFast = [0, 1, 2, 3, 4, 5].map((i) => i * 100); // 600 BPM
    expect(tapsToTempo(veryFast).bpm).toBeLessThanOrEqual(200);
    const normal = [0, 1, 2, 3].map((i) => i * 500); // 120 BPM stays as is
    expect(tapsToTempo(normal).bpm).toBeCloseTo(120);
  });

  it('gives up instead of hanging when every tap lands at the same song position (paused)', () => {
    expect(tapsToTempo([5000, 5000, 5000, 5000])).toBeNull();
    expect(tapsToTempo([5000, 5000, 5001, 5001, 5002])).toBeNull(); // too close together to be a beat
  });

  it('counts beats from the tapped grid (120 BPM: a beat every 500ms)', () => {
    const tempo = { bpm: 120, offset: 100 };
    expect(beatIndex(tempo, 100)).toBe(0);
    expect(beatIndex(tempo, 599)).toBe(0);
    expect(beatIndex(tempo, 600)).toBe(1);
    expect(beatIndex(tempo, 2100)).toBe(4);
    expect(beatIndex(tempo, 50)).toBe(-1); // before the first tapped beat
    expect(beatIndex(null, 1000)).toBe(0);
  });
});
