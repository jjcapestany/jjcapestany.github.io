/**
 * Tileable noise for the procedural textures (textures.js): value noise, fractal noise and Voronoi
 * cells, all periodic so a texture repeats seamlessly. u, v run 0..1 across the texture.
 */
export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a, b, t) => a + (b - a) * t;
/** Smoothstep: 0 below a, 1 above b, a smooth curve between. */
export const smooth = (a, b, v) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** A repeatable pseudo-random number in [0, 1) for a lattice point. */
export function hash(x, y, seed) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const wrap = (i, period) => ((i % period) + period) % period;

/** Value noise in [0,1] that repeats every `px` x `py` lattice cells across the texture. */
export function noise(u, v, px, py, seed) {
  const x = u * px;
  const y = v * py;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const xa = wrap(x0, px);
  const xb = wrap(x0 + 1, px);
  const ya = wrap(y0, py);
  const yb = wrap(y0 + 1, py);
  return lerp(
    lerp(hash(xa, ya, seed), hash(xb, ya, seed), sx),
    lerp(hash(xa, yb, seed), hash(xb, yb, seed), sx),
    sy,
  );
}

/** Fractal noise: `octaves` layers of noise, each twice as fine and half as strong. */
export function fbm(u, v, period, seed, octaves = 4, stretch = 1) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise(u, v, period, period * stretch, seed + i * 31);
    norm += amp;
    amp *= 0.5;
    period *= 2;
  }
  return sum / norm;
}

/** Periodic Voronoi: distance to the nearest and second-nearest cell point, and the nearest cell's id. */
export function voronoi(u, v, period, seed, jitter = 0.85) {
  const x = u * period;
  const y = v * period;
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  let d1 = 9;
  let d2 = 9;
  let id = 0;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const gx = wrap(cx + i, period);
      const gy = wrap(cy + j, period);
      const px = cx + i + 0.5 + (hash(gx, gy, seed) - 0.5) * jitter;
      const py = cy + j + 0.5 + (hash(gx, gy, seed + 7) - 0.5) * jitter;
      const d = Math.hypot(px - x, py - y);
      if (d < d1) {
        d2 = d1;
        d1 = d;
        id = hash(gx, gy, seed + 13);
      } else if (d < d2) d2 = d;
    }
  }
  return { d1, d2, edge: d2 - d1, id };
}
