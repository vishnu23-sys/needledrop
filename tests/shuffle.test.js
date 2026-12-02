import { describe, it, expect } from 'vitest';
import { shuffled } from '../src/lib/shuffle.js';
import { mulberry32 } from '../src/lib/random.js';

describe('shuffled', () => {
  const list = Array.from({ length: 20 }, (_, i) => i);

  it('keeps every record exactly once', () => {
    expect([...shuffled(list)].sort((a, b) => a - b)).toEqual(list);
  });
  it('leaves the original crate in order', () => {
    const copy = [...list];
    shuffled(list);
    expect(list).toEqual(copy);
  });
  it('actually changes the order', () => {
    expect(shuffled(list, mulberry32(7))).not.toEqual(list);
  });
  it('is repeatable with the same random source', () => {
    expect(shuffled(list, mulberry32(3))).toEqual(shuffled(list, mulberry32(3)));
  });
  it('copes with empty and single-record crates', () => {
    expect(shuffled([])).toEqual([]);
    expect(shuffled(['only'])).toEqual(['only']);
  });
});
