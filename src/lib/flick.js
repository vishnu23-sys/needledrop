// Momentum for flicking through records: push or drag it, it coasts, slows down,
// and settles exactly on a record. Position is in records (0 = front of the crate).

export function createFlick({ count, maxSpeed = 40, friction = 2.2, snapBelow = 1.5 } = {}) {
  const max = () => Math.max(0, f.count - 1);
  const clampPos = (p) => Math.min(max(), Math.max(0, p));
  const clampVel = (v) => Math.max(-maxSpeed, Math.min(maxSpeed, v));

  const f = {
    count,
    pos: 0,
    vel: 0,
    held: false,
    target: null,

    push(v) { f.vel = clampVel(f.vel + v); f.target = null; },
    grab() { f.held = true; f.vel = 0; f.target = null; },
    drag(dPos, dt) {
      f.pos = clampPos(f.pos + dPos);
      if (dt > 0) f.vel = f.vel * 0.5 + (dPos / dt) * 0.5;
    },
    release() { f.held = false; f.vel = clampVel(f.vel); },
    jumpTo(i) { f.target = clampPos(Math.round(i)); f.vel = 0; },

    step(dt) {
      if (f.held) return;
      if (f.target == null) {
        f.pos += f.vel * dt;
        f.vel *= Math.exp(-friction * dt);
        if (f.pos <= 0 || f.pos >= max()) { f.pos = clampPos(f.pos); f.vel = 0; }
        if (Math.abs(f.vel) < snapBelow) { f.vel = 0; f.target = Math.round(f.pos); }
      }
      if (f.target != null) {
        f.pos += (f.target - f.pos) * (1 - Math.exp(-dt * 10));
        if (Math.abs(f.target - f.pos) < 1e-3) { f.pos = f.target; }
      }
    },
  };
  return f;
}
