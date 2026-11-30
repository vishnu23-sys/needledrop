/** Hover scrubbing: turns mouse movement into whole record steps, carrying the remainder over
 * so slow movements still add up. */
export function createScrub(step = 26) {
  let acc = 0;
  return {
    feed(d) {
      acc += d;
      const n = Math.trunc(acc / step);
      acc -= n * step;
      return n;
    },
    reset() { acc = 0; },
  };
}
