import { describe, expect, it } from 'vitest';
import { raceSteps } from '../src/lib/stats.js';

const a = (id) => ({ id, name: id.toUpperCase() });
const ids = (step) => step.map((r) => r.id);

describe('raceSteps', () => {
  it('shows each period its own top N, best first', () => {
    const steps = raceSteps([['x', 'y', 'z'].map(a), ['z', 'q'].map(a)], 2);
    expect(steps.map(ids)).toEqual([['x', 'y'], ['z', 'q']]);
  });
  it('says how each artist moved since the period before', () => {
    const steps = raceSteps([['x', 'y', 'z'].map(a), ['z', 'x', 'q', 'y'].map(a)], 4);
    expect(steps[0].map((r) => r.move)).toEqual(['', '', '']);
    expect(steps[1].map((r) => r.move)).toEqual(['▲2', '▼1', 'new', '▼2']);
  });
  it('marks an artist who held their place', () => {
    const steps = raceSteps([['x', 'y'].map(a), ['x', 'z'].map(a)], 2);
    expect(steps[1][0].move).toBe('–');
  });
  it('counts someone outside the earlier top N as new', () => {
    const steps = raceSteps([['x', 'y', 'z'].map(a), ['z'].map(a)], 2);
    expect(steps[1][0].move).toBe('new');
  });
  it('gives each artist one colour slot across every period', () => {
    const steps = raceSteps([['x', 'y'].map(a), ['y', 'z'].map(a)], 2);
    expect(steps[1][0].slot).toBe(steps[0][1].slot);
    expect(new Set(steps.flat().map((r) => r.slot)).size).toBe(3);
  });
  it('copes with empty periods', () => {
    expect(raceSteps([[], null], 8)).toEqual([[], []]);
  });
});
