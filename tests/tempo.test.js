import { describe, it, expect } from 'vitest';
import { tapsToTempo, beatPulse } from '../src/lib/tempo.js';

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
});
