/** Colours for the 3D view as [r, g, b] arrays with channels 0-1. */
import { lerp } from "./noise.js";

/** "#rgb", "#rrggbb", "rgb(...)" or "rgba(...)" as [r, g, b] (alpha is dropped). */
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

/** The colour t of the way from a to b. */
export const mixRgb = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
/** A colour with every channel multiplied by k. */
export const scale = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
