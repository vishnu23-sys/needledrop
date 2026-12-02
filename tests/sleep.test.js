import { describe, it, expect } from 'vitest';
import { FADE_MS, sleepLevel, sleepRemaining } from '../src/lib/sleep.js';

describe('sleep timer', () => {
  it('counts down to a set time', () => {
    expect(sleepRemaining({ mode: 'time', at: 10_000 }, 4_000)).toBe(6_000);
    expect(sleepRemaining({ mode: 'time', at: 10_000 }, 12_000)).toBe(0);
  });

  it('at the end of the song, stops just before the next one starts', () => {
    const left = sleepRemaining({ mode: 'track' }, 0, 170_000, 180_000);
    expect(left).toBeGreaterThan(0);
    expect(left).toBeLessThan(10_000);
    expect(sleepRemaining({ mode: 'track' }, 0, 179_900, 180_000)).toBe(0);
  });

  it('is off without a timer, or without a song to time', () => {
    expect(sleepRemaining(null, 0)).toBeNull();
    expect(sleepRemaining({ mode: 'track' }, 0, 0, 0)).toBeNull();
  });

  it('leaves the volume alone until the last few seconds, then fades to silence', () => {
    expect(sleepLevel(null)).toBe(1);
    expect(sleepLevel(60_000)).toBe(1);
    expect(sleepLevel(FADE_MS / 2)).toBeCloseTo(0.5);
    expect(sleepLevel(0)).toBe(0);
  });
});
