/**
 * Procedural, tileable surface textures for the 3D view (no image files). Each recipe paints a
 * colour map, a height map (used as a bump map) and optionally a glow map, from periodic value
 * noise and Voronoi cells so the result tiles seamlessly across squares.
 *
 * A texture covers TEXTURE_SQUARES grid squares; UVs in the 3D meshes are world position / that.
 */
export const TEXTURE_SQUARES = 2;
const SIZE = 256;

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

function hash(x, y, seed) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const wrap = (i, period) => ((i % period) + period) % period;

/** Value noise in [0,1] that repeats every `px` x `py` lattice cells across the texture. */
function noise(u, v, px, py, seed) {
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
function fbm(u, v, period, seed, octaves = 4, stretch = 1) {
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
function voronoi(u, v, period, seed, jitter = 0.85) {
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

export function hexToRgb(hex) {
  const value = String(hex).trim();
  const rgba = value.match(/rgba?\(([^)]+)\)/);
  if (rgba)
    return rgba[1]
      .split(",")
      .slice(0, 3)
      .map((n) => Number(n) / 255);
  let h = value.replace("#", "");
  if (h.length === 3) h = [...h].map((c) => c + c).join("");
  const n = parseInt(h, 16) || 0;
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export const mixRgb = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const scale = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

/**
 * Pixel painters. Each gets (u, v, recipe) and returns [r, g, b, height, glow] with colours 0-1.
 * recipe.c1 / c2 are the main colours (rgb arrays), recipe.glowColor tints the glow map.
 */
const PAINTERS = {
  /** Irregular flagstones with dark grout. */
  flag(u, v, r) {
    const cell = voronoi(u, v, 4, r.seed, 0.7);
    const grain = fbm(u, v, 8, r.seed + 3, 5);
    const tint = 0.82 + cell.id * 0.3;
    const grout = smooth(0.015, 0.06, cell.edge);
    const stone = mixRgb(r.c1, r.c2, smooth(0.35, 0.75, grain));
    const wear = 0.85 + 0.25 * fbm(u, v, 32, r.seed + 9, 2);
    const c = scale(stone, tint * wear * lerp(0.5, 1, grout));
    return [...c, grout * (0.6 + 0.4 * grain), 0];
  },
  /** Square worked-stone tiles, two per square. */
  tile(u, v, r) {
    const n = 4;
    const tx = u * n;
    const ty = v * n;
    const ix = Math.floor(tx);
    const iy = Math.floor(ty);
    const ex = Math.min(tx - ix, 1 - (tx - ix));
    const ey = Math.min(ty - iy, 1 - (ty - iy));
    const grout = smooth(0.02, 0.06, Math.min(ex, ey));
    const id = hash(wrap(ix, n), wrap(iy, n), r.seed);
    const grain = fbm(u, v, 16, r.seed + 2, 4);
    const c = scale(mixRgb(r.c1, r.c2, grain), (0.85 + id * 0.22) * lerp(0.4, 1, grout));
    return [...c, grout * 0.9 + grain * 0.1, 0];
  },
  /** Rounded cobblestones. */
  cobble(u, v, r) {
    const cell = voronoi(u, v, 10, r.seed, 0.9);
    const round = smooth(0.0, 0.3, cell.edge);
    const grain = fbm(u, v, 16, r.seed + 4, 3);
    const c = scale(mixRgb(r.c1, r.c2, cell.id), (0.35 + 0.75 * round) * (0.85 + 0.3 * grain));
    return [...c, round, 0];
  },
  /** Wooden planks running east-west with grain and staggered butt joints. */
  plank(u, v, r) {
    const rows = 6;
    const row = Math.floor(v * rows);
    const inRow = v * rows - row;
    const offset = hash(row, 0, r.seed);
    const along = (u + offset) % 1;
    const seam = Math.min(inRow, 1 - inRow);
    const joint = Math.abs(along - 0.5) * 2;
    const gap = smooth(0.02, 0.07, seam) * smooth(0.0, 0.015, 1 - joint);
    const grain = fbm(u + offset, v, 2, r.seed + row, 4, 16);
    const rings = 0.5 + 0.5 * Math.sin((grain * 9 + inRow * 2) * Math.PI);
    const tone = 0.8 + 0.3 * hash(row, 1, r.seed);
    const c = scale(mixRgb(r.c1, r.c2, rings * 0.7 + grain * 0.3), tone * lerp(0.3, 1, gap));
    return [...c, gap * (0.7 + 0.3 * rings), 0];
  },
  /** Natural ground: two colours mixed by noise plus fine speckle (dirt, sand, snow, moss, ash...). */
  ground(u, v, r) {
    const big = fbm(u, v, r.period || 4, r.seed, 5);
    const fine = noise(u, v, 128, 128, r.seed + 5);
    const speck = fine > 1 - (r.speck ?? 0.08) ? (r.speckK ?? 0.7) : 1;
    const c = scale(mixRgb(r.c1, r.c2, smooth(0.3, 0.7, big)), (0.85 + fine * 0.25) * speck);
    let glow = 0;
    if (r.embers) glow = noise(u, v, 64, 64, r.seed + 9) > 0.93 ? 1 : 0;
    return [...c, big * 0.7 + fine * 0.3, glow];
  },
  /** Grass and moss: tufted blades over soil. */
  grass(u, v, r) {
    const big = fbm(u, v, 4, r.seed, 4);
    const blades = fbm(u, v, 64, r.seed + 3, 2, 0.5);
    const dense = smooth(0.25, 0.75, big * 0.6 + blades * 0.6);
    const c = scale(mixRgb(r.c2, r.c1, dense), 0.75 + 0.4 * blades);
    return [...c, dense * 0.6 + blades * 0.4, 0];
  },
  /** Water and other liquids: smooth colour drift and gentle ripples. */
  liquid(u, v, r) {
    const drift = fbm(u, v, 3, r.seed, 4);
    const ripple = fbm(u, v, 8, r.seed + 1, 3);
    const c = mixRgb(r.c1, r.c2, smooth(0.3, 0.8, drift * 0.7 + ripple * 0.3));
    let glow = 0;
    if (r.bubbles) {
      const b = voronoi(u, v, 12, r.seed + 4, 0.9);
      const ring = smooth(0.12, 0.08, b.d1) * (b.id > 0.6 ? 1 : 0);
      glow = ring * 0.6;
      c[0] += ring * 0.15;
      c[1] += ring * 0.15;
      c[2] += ring * 0.15;
    }
    if (r.glowAll) glow = Math.max(glow, r.glowAll * smooth(0.3, 0.9, ripple));
    return [...c, ripple, glow];
  },
  /** Molten rock: a dark crust broken by glowing seams (lava, fel fire, cooled lava). */
  lava(u, v, r) {
    const cell = voronoi(u, v, r.period || 5, r.seed, 0.95);
    const heat = fbm(u, v, 4, r.seed + 2, 4);
    const seam = 1 - smooth(0.0, r.seamWidth ?? 0.14, cell.edge);
    const hot = clamp01(seam + smooth(0.6, 0.85, heat) * (r.pools ?? 0.8));
    const crust = scale(r.c1, 0.7 + 0.6 * fbm(u, v, 16, r.seed + 5, 3));
    const c = mixRgb(crust, r.c2, hot);
    return [...c, 1 - hot, hot];
  },
  /** Ice and dried mud: a smooth sheet with thin cracks. */
  cracks(u, v, r) {
    const cell = voronoi(u, v, 5, r.seed, 0.9);
    const crack = 1 - smooth(0.0, 0.025, cell.edge);
    const frost = fbm(u, v, 6, r.seed + 1, 5);
    const c = scale(mixRgb(r.c1, r.c2, frost), 1 - crack * 0.35);
    return [...c, 1 - crack * 0.8, crack * (r.crackGlow || 0)];
  },
  /** Woven carpet with a gold lozenge pattern repeating every square. */
  carpet(u, v, r) {
    const weave = 0.9 + 0.1 * Math.sin(u * SIZE * Math.PI) * Math.sin(v * SIZE * Math.PI);
    const fu = (u * TEXTURE_SQUARES) % 1;
    const fv = (v * TEXTURE_SQUARES) % 1;
    const diamond = Math.abs(fu - 0.5) + Math.abs(fv - 0.5);
    const line = 1 - smooth(0.015, 0.035, Math.abs(diamond - 0.32));
    const dirt = 0.85 + 0.2 * fbm(u, v, 6, r.seed, 3);
    const c = scale(mixRgb(r.c1, r.c2, line * 0.85), weave * dirt);
    return [...c, 0.5 + line * 0.3, 0];
  },
  /** Iron grating over a dark drop. */
  grate(u, v, r) {
    const n = 8;
    const fx = (u * n) % 1;
    const fy = (v * n) % 1;
    const toBar = Math.min(fx, 1 - fx, fy, 1 - fy);
    const solid = 1 - smooth(0.14, 0.2, toBar);
    const rust = fbm(u, v, 8, r.seed, 4);
    const metal = scale(mixRgb(r.c1, r.c2, rust), 0.8 + 0.3 * rust);
    return [...mixRgb([0.02, 0.02, 0.025], metal, solid), solid, 0];
  },
  /** Flagstones with a glowing rune circle per square (arcane and holy ground). */
  rune(u, v, r) {
    const [sr, sg, sb, height] = PAINTERS.flag(u, v, r);
    const fu = (u * TEXTURE_SQUARES) % 1;
    const fv = (v * TEXTURE_SQUARES) % 1;
    const d = Math.hypot(fu - 0.5, fv - 0.5);
    const angle = Math.atan2(fv - 0.5, fu - 0.5);
    const ring = 1 - smooth(0.008, 0.022, Math.abs(d - 0.36));
    const inner = 1 - smooth(0.006, 0.018, Math.abs(d - 0.28));
    const marks = (1 - smooth(0.01, 0.03, Math.abs(d - 0.32))) * (Math.sin(angle * 8) > 0.6 ? 1 : 0);
    const glow = clamp01(ring + inner * 0.8 + marks);
    return [...mixRgb([sr, sg, sb], r.c2, glow), height, glow];
  },
  /** Void: swirling shadow with faint violet light. */
  swirl(u, v, r) {
    const warp = fbm(u, v, 3, r.seed, 3);
    const s = fbm(u + warp * 0.35, v - warp * 0.35, 4, r.seed + 5, 5);
    const glow = smooth(0.55, 0.8, s);
    return [...mixRgb(r.c1, r.c2, glow), s, glow * 0.8];
  },
  /** Rough natural rock for walls and cliffs: noise with faint horizontal strata. */
  rock(u, v, r) {
    const warp = fbm(u, v, 4, r.seed + 1, 3);
    const strata = 0.5 + 0.5 * Math.sin((v * 10 + warp * 2.5) * Math.PI);
    const grain = fbm(u, v, 6, r.seed, 6);
    const cracks = 1 - smooth(0.0, 0.02, voronoi(u, v, 5, r.seed + 2, 0.9).edge);
    const t = clamp01(grain * 0.75 + strata * 0.25);
    const c = scale(mixRgb(r.c1, r.c2, t), (0.75 + 0.45 * grain) * (1 - cracks * 0.25));
    return [...c, t * (1 - cracks * 0.7), 0];
  },
  /** Dense leaves: clumps of lit leaves with dark gaps (thick woods and hedges standing in for rock). */
  foliage(u, v, r) {
    const clump = smooth(0.3, 0.75, fbm(u, v, 4, r.seed, 4));
    const leaf = voronoi(u, v, 18, r.seed + 3, 0.95);
    const lit = smooth(0.0, 0.22, leaf.edge);
    const c = scale(mixRgb(r.c1, r.c2, leaf.id * 0.6 + clump * 0.4), (0.4 + 0.7 * lit) * (0.7 + 0.4 * clump));
    return [...c, lit * 0.6 + clump * 0.4, 0];
  },
  /** Leaf litter on soil (forest floors). */
  leaves(u, v, r) {
    const soil = fbm(u, v, 4, r.seed, 4);
    const leaf = voronoi(u, v, 22, r.seed + 3, 0.95);
    const on = smooth(0.0, 0.12, leaf.edge) * (leaf.id > 0.15 ? 1 : 0);
    const tone = mixRgb(r.c1, r.c2, leaf.id);
    const c = scale(mixRgb(scale(r.c1, 0.5), tone, on), 0.8 + 0.3 * soil);
    return [...c, on * 0.7 + soil * 0.3, 0];
  },
  /** Overlapping roof tiles in staggered rows (rooftops of built-up squares). */
  shingle(u, v, r) {
    const n = 8;
    const row = Math.floor(v * n);
    const fv = v * n - row;
    const x = u * n + (row % 2) * 0.5;
    const col = Math.floor(x);
    const fu = x - col;
    const gap = smooth(0.02, 0.08, Math.min(fu, 1 - fu));
    const overlap = smooth(0.0, 0.3, fv);
    const id = hash(wrap(col, n), row, r.seed);
    const grain = fbm(u, v, 16, r.seed + 2, 3);
    const c = scale(mixRgb(r.c1, r.c2, id * 0.7 + grain * 0.3), lerp(0.35, 1, gap) * lerp(0.5, 1, overlap));
    return [...c, gap * (0.3 + 0.7 * fv), 0];
  },
  /** Timber framing: plaster (c1) between dark posts and rails (c2), one panel per square and level. */
  timber(u, v, r) {
    const fu = (u * TEXTURE_SQUARES) % 1;
    const fv = (v * TEXTURE_SQUARES) % 1;
    const beam = 1 - smooth(0.05, 0.07, Math.min(fu, 1 - fu, fv, 1 - fv));
    const plaster = scale(r.c1, 0.82 + 0.22 * fbm(u, v, 8, r.seed, 5));
    const wood = scale(r.c2, 0.7 + 0.4 * fbm(u, v, 3, r.seed + 5, 4, 8));
    return [...mixRgb(plaster, wood, beam), 0.35 + 0.15 * fbm(u, v, 16, r.seed + 2, 2) + beam * 0.5, 0];
  },
  /** Dressed stone blocks for built walls. */
  bricks(u, v, r) {
    const rows = 8;
    const row = Math.floor(v * rows);
    const fv = v * rows - row;
    const fu = (u * 4 + (row % 2) * 0.5) % 1;
    const mortar = smooth(0.03, 0.07, Math.min(fv, 1 - fv)) * smooth(0.015, 0.04, Math.min(fu, 1 - fu));
    const id = hash(Math.floor(u * 4 + (row % 2) * 0.5) % 4, row, r.seed);
    const grain = fbm(u, v, 8, r.seed, 5);
    const c = scale(mixRgb(r.c1, r.c2, grain), (0.78 + 0.3 * id) * lerp(0.35, 1, mortar));
    return [...c, mortar * (0.7 + 0.3 * grain), 0];
  },
};

/** Optional overlays painted on top of a base painter (web, bones, roots, thorns...). */
const OVERLAYS = {
  web(u, v, px, r) {
    const fu = (u * TEXTURE_SQUARES) % 1;
    const fv = (v * TEXTURE_SQUARES) % 1;
    const d = Math.hypot(fu - 0.5, fv - 0.5);
    const a = Math.atan2(fv - 0.5, fu - 0.5);
    const spoke = 1 - smooth(0.004, 0.012, Math.abs(Math.sin(a * 4)) * d);
    const ring = 1 - smooth(0.005, 0.014, Math.abs(((d * 9) % 1) - 0.5) * 0.11);
    const w = clamp01((spoke + ring * (d < 0.48 ? 1 : 0)) * 0.8);
    return blend(px, r.c3, w);
  },
  bones(u, v, px, r) {
    const cell = voronoi(u, v, 6, r.seed + 40, 0.9);
    const a = cell.id * Math.PI;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    const x = (u * 6) % 1;
    const y = (v * 6) % 1;
    const along = Math.abs((x - 0.5) * dx + (y - 0.5) * dy);
    const across = Math.abs((x - 0.5) * dy - (y - 0.5) * dx);
    const bone = cell.id > 0.45 && along < 0.3 && across < 0.035 + (along > 0.24 ? 0.03 : 0) ? 1 : 0;
    return blend(px, r.c3, bone, 0.6);
  },
  roots(u, v, px, r) {
    const w = fbm(u, v, 3, r.seed + 50, 4);
    const line = 1 - smooth(0.01, 0.035, Math.abs(w - 0.5));
    const line2 = 1 - smooth(0.008, 0.025, Math.abs(fbm(u, v, 5, r.seed + 60, 3) - 0.5));
    return blend(px, r.c3, clamp01(line + line2 * 0.8), 0.7);
  },
  thorns(u, v, px, r) {
    const cell = voronoi(u, v, 14, r.seed + 70, 0.9);
    const spike = cell.id > 0.5 ? 1 - smooth(0.04, 0.12, cell.d1) : 0;
    const vine = 1 - smooth(0.01, 0.03, Math.abs(fbm(u, v, 3, r.seed + 71, 4) - 0.5));
    return blend(px, r.c3, clamp01(spike + vine), 0.6);
  },
  reeds(u, v, px, r) {
    const cell = voronoi(u, v, 16, r.seed + 80, 0.9);
    const reed = cell.id > 0.55 ? 1 - smooth(0.02, 0.07, cell.d1) : 0;
    return blend(px, r.c3, reed, 0.5);
  },
  rings(u, v, px, r) {
    const cell = voronoi(u, v, 3, r.seed + 90, 0.8);
    const ring = 1 - smooth(0.02, 0.06, Math.abs(((cell.d1 * 6) % 1) - 0.5));
    return blend(px, r.c3, ring * 0.5 * smooth(0.6, 0.2, cell.d1), 0);
  },
  shards(u, v, px, r) {
    const cell = voronoi(u, v, 9, r.seed + 95, 0.9);
    const shard = cell.id > 0.7 ? 1 - smooth(0.05, 0.16, cell.d1) : 0;
    const out = blend(px, r.c3, shard, 0.8);
    out[4] = Math.max(out[4], shard * 0.8);
    return out;
  },
};

/** Mixes overlay colour `c` into a painted pixel with weight `w`, raising its height by `lift`. */
function blend(px, c, w, lift = 0.4) {
  return [lerp(px[0], c[0], w), lerp(px[1], c[1], w), lerp(px[2], c[2], w), clamp01(px[3] + w * lift), px[4]];
}

const toByte = (v) => Math.round(clamp01(v) * 255);

/** Paints a recipe into three canvases: colour, height and (when anything glows) glow. */
export function paintRecipe(recipe) {
  const painter = PAINTERS[recipe.kind];
  const overlay = recipe.overlay && OVERLAYS[recipe.overlay];
  const color = new ImageData(SIZE, SIZE);
  const height = new ImageData(SIZE, SIZE);
  const glow = new ImageData(SIZE, SIZE);
  let glows = false;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE;
      const v = y / SIZE;
      let px = painter(u, v, recipe);
      if (overlay) px = overlay(u, v, px, recipe);
      const i = (y * SIZE + x) * 4;
      color.data[i] = toByte(px[0]);
      color.data[i + 1] = toByte(px[1]);
      color.data[i + 2] = toByte(px[2]);
      color.data[i + 3] = 255;
      const h = toByte(px[3]);
      height.data[i] = height.data[i + 1] = height.data[i + 2] = h;
      height.data[i + 3] = 255;
      const g = toByte(px[4]);
      if (g) glows = true;
      glow.data[i] = glow.data[i + 1] = glow.data[i + 2] = g;
      glow.data[i + 3] = 255;
    }
  }
  const toCanvas = (image) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SIZE;
    canvas.getContext("2d").putImageData(image, 0, 0);
    return canvas;
  };
  return { color: toCanvas(color), height: toCanvas(height), glow: glows ? toCanvas(glow) : null };
}
