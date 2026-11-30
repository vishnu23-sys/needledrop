import { describe, it, expect } from 'vitest';
import { createScrub } from '../src/lib/scrub.js';

describe('hover scrub', () => {
  it('turns every `step` pixels of movement into one record', () => {
    const s = createScrub(26);
    expect(s.feed(10)).toBe(0);
    expect(s.feed(20)).toBe(1); // 30px so far: one record, 4px carried over
    expect(s.feed(22)).toBe(1); // 26 more: another
  });

  it('goes backwards when moving the other way', () => {
    const s = createScrub(26);
    expect(s.feed(-60)).toBe(-2);
  });

  it('can flip several records in one fast move', () => {
    expect(createScrub(26).feed(80)).toBe(3);
  });

  it('forgets leftover movement after a reset (e.g. when the mouse leaves the crate)', () => {
    const s = createScrub(26);
    s.feed(20);
    s.reset();
    expect(s.feed(10)).toBe(0);
  });

  it('ignores mostly sideways movement, so heading for the buttons does not flip records', () => {
    const s = createScrub(26);
    expect(s.feed(40, 120)).toBe(0); // diagonal-ish, mostly sideways
    expect(s.feed(30, 5)).toBe(1); // mostly up/down still counts
  });
});
