import { describe, it, expect } from 'vitest';
import { createFlick } from '../src/lib/flick.js';

const run = (f, seconds, dt = 1 / 60) => { for (let t = 0; t < seconds; t += dt) f.step(dt); };

describe('flick (momentum scrolling through records)', () => {
  it('keeps moving after a push, then settles exactly on a record', () => {
    const f = createFlick({ count: 50 });
    f.push(8);                       // records per second
    f.step(1 / 60);
    expect(f.pos).toBeGreaterThan(0);
    run(f, 4);
    expect(f.pos).toBe(Math.round(f.pos));
    expect(f.pos).toBeGreaterThan(1);
  });

  it('a harder push travels further', () => {
    const a = createFlick({ count: 100 }), b = createFlick({ count: 100 });
    a.push(5); b.push(15);
    run(a, 5); run(b, 5);
    expect(b.pos).toBeGreaterThan(a.pos);
  });

  it('never leaves the crate', () => {
    const f = createFlick({ count: 10 });
    f.push(200); run(f, 5);
    expect(f.pos).toBe(9);
    f.push(-200); run(f, 5);
    expect(f.pos).toBe(0);
  });

  it('caps how fast a wild flick can go', () => {
    const f = createFlick({ count: 1000, maxSpeed: 30 });
    f.push(5000);
    expect(Math.abs(f.vel)).toBeLessThanOrEqual(30);
  });

  it('dragging follows the finger, and release carries the speed on', () => {
    const f = createFlick({ count: 100 });
    f.grab();
    for (let i = 0; i < 10; i++) { f.drag(0.2, 1 / 60); f.step(1 / 60); }
    expect(f.pos).toBeCloseTo(2, 5);
    f.release();
    expect(f.vel).toBeGreaterThan(5);
    run(f, 4);
    expect(f.pos).toBeGreaterThan(3);
    expect(f.pos).toBe(Math.round(f.pos));
  });

  it('can jump straight to a record', () => {
    const f = createFlick({ count: 20 });
    f.jumpTo(7);
    run(f, 3);
    expect(f.pos).toBe(7);
  });

  it('handles an empty crate', () => {
    const f = createFlick({ count: 0 });
    f.push(10); run(f, 1);
    expect(f.pos).toBe(0);
  });
});
