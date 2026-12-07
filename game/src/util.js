// util.js — small maths helpers shared by every module, plus a seeded RNG
// so screenshot scenes and crowd layouts are deterministic.

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

// Frame-rate independent approach: move `current` toward `target` with a
// smoothing rate (per second), stable for any dt.
export function damp(current, target, rate, dt) {
  return lerp(current, target, 1 - Math.exp(-rate * dt));
}

export function distance(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

export function length(x, y) {
  return Math.hypot(x, y);
}

// Unit vector for (x, y); returns the fallback when the vector is ~zero.
export function normalize(x, y, fallbackX = 1, fallbackY = 0) {
  const len = Math.hypot(x, y);
  if (len < 0.0001) return { x: fallbackX, y: fallbackY };
  return { x: x / len, y: y / len };
}

export function angleOf(x, y) {
  return Math.atan2(y, x);
}

// Smallest signed difference between two angles, in (-PI, PI].
export function angleDifference(a, b) {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function dot(ax, ay, bx, by) {
  return ax * bx + ay * by;
}

export function formatClock(clockSeconds) {
  const total = Math.max(0, Math.floor(clockSeconds));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

// Mulberry32: tiny deterministic PRNG. Same seed -> same sequence, which is
// what keeps the crowd pattern and screenshot scenes stable frame to frame.
export function createSeededRng(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pickWithRng(rng, items) {
  return items[Math.floor(rng() * items.length) % items.length];
}
