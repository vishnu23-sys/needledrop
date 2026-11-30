/** Hover scrubbing: turns mouse movement into whole record steps, carrying the remainder over
 * so slow movements still add up. */
export function createScrub(step = 26) {
  let acc = 0;
  return {
    /** `d` is the movement along the scrub axis; `across` the sideways part, which cancels it
     * when the move is mostly sideways (e.g. heading for a button). */
    feed(d, across = 0) {
      if (Math.abs(across) > Math.abs(d) * 0.8) return 0;
      acc += d;
      const n = Math.trunc(acc / step);
      acc -= n * step;
      return n;
    },
    reset() { acc = 0; },
  };
}
