/** Small canvas drawing helpers shared by the renderers. */

/** Filled circle. */
export function dot(ctx, x, y, radius) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

/** Star path with `points` points (call fill/stroke afterwards). */
export function star(ctx, cx, cy, radius, points) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / points;
    const r = i % 2 ? radius * 0.45 : radius;
    ctx.lineTo(cx + Math.cos(angle) * r, cy + Math.sin(angle) * r);
  }
  ctx.closePath();
}

/**
 * Strokes diagonal hatching (rising to the right) across a width x height area from the origin,
 * one line every `spacing` pixels, as on old printed dungeon maps. Set the stroke style first.
 */
export function strokeHatching(ctx, width, height, spacing) {
  ctx.beginPath();
  for (let k = -height; k < width; k += spacing) {
    ctx.moveTo(k, height);
    ctx.lineTo(k + height, 0);
  }
  ctx.stroke();
}

/** Stable pseudo-random hash of a square, so each square's decoration looks varied but never changes. */
export const cellHash = (x, y) => ((x * 73856093) ^ (y * 19349663)) >>> 0;
