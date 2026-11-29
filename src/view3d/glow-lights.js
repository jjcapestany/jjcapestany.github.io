/**
 * Light sources from strongly glowing floors (lava and the like): one point light per patch of a few
 * squares, as light specs for the viewer's light pool ({ x, y, z, color, intensity, distance,
 * priority, flicker, level }).
 */

/** Patches are BUCKET x BUCKET squares; a patch needs MIN_SQUARES glowing squares to light up. */
const BUCKET = 6;
const MIN_SQUARES = 3;
/** Floors glowing less than this (recipe glowK) don't cast light. */
const MIN_GLOW = 1.5;

export function glowLights(world) {
  const buckets = new Map();
  for (const floor of world.floors) {
    const { x, y, z, surface, recipe } = floor;
    if (!recipe.glow || (recipe.glowK ?? 1) < MIN_GLOW || !world.floorShown(x, y, z)) continue;
    const key = `${Math.floor(x / BUCKET)},${Math.floor(y / BUCKET)},${z},${recipe.glow}`;
    const bucket = buckets.get(key) || { x: 0, z: 0, y: 0, n: 0, color: recipe.glow, level: z };
    bucket.x += x + 0.5;
    bucket.z += y + 0.5;
    bucket.y += surface;
    bucket.n++;
    buckets.set(key, bucket);
  }
  const lights = [];
  for (const b of buckets.values()) {
    if (b.n < MIN_SQUARES) continue;
    lights.push({
      x: b.x / b.n,
      y: b.y / b.n + 1.2,
      z: b.z / b.n,
      color: b.color,
      intensity: 4 + Math.min(10, b.n * 0.35),
      distance: 9,
      priority: 1,
      flicker: 0.15,
      level: b.level,
    });
  }
  return lights;
}
