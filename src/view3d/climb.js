/**
 * Stairs and ramps in 3D: a square that climbs one level along its walk axis (walkAxis in
 * src/map/orientation.js), from its own floor to the higher neighbour, or down to a lower one.
 */
import { isOpen } from "../map/squares.js";
import { walkAxis } from "../map/orientation.js";
import { TEXTURE_SQUARES as T } from "./textures.js";

/** Height of one stair step, in levels; a climb gets 3 to 14 steps. */
const STEP_RISE = 0.2;
const stepCount = (info) => Math.max(3, Math.min(14, Math.round((info.high - info.low) / STEP_RISE)));

/**
 * Which axis a climbing square runs along and the heights at its low and high ends:
 * { eastWest, low, high, dir } where dir is +1 when it rises towards +x (or +z).
 * `view` is the level view it stands in; `floorHeight(x, y)` is the world height of a square's floor.
 */
export function climbInfo(view, x, y, item, floorHeight) {
  const eastWest = walkAxis(view, x, y, item) === "horizontal";
  const [dx, dy] = eastWest ? [1, 0] : [0, 1];
  const here = floorHeight(x, y);
  const ahead = isOpen(view, x + dx, y + dy) ? floorHeight(x + dx, y + dy) : null;
  const behind = isOpen(view, x - dx, y - dy) ? floorHeight(x - dx, y - dy) : null;
  const highest = Math.max(ahead ?? -Infinity, behind ?? -Infinity);
  const lowest = Math.min(ahead ?? Infinity, behind ?? Infinity);
  if (highest > here) return { eastWest, low: here, high: highest, dir: highest === ahead ? 1 : -1 };
  if (lowest < here) return { eastWest, low: lowest, high: here, dir: lowest === ahead ? -1 : 1 };
  return { eastWest, low: here, high: here + 0.3, dir: 1 };
}

/** The height of a climbing square under world point (px, pz). */
export function climbHeightAt(info, x, y, px, pz) {
  const t = info.eastWest ? px - x : pz - y;
  const fraction = Math.max(0, Math.min(1, info.dir > 0 ? t : 1 - t));
  return info.low + (info.high - info.low) * fraction;
}

/**
 * Adds stair steps (or a ramp's slope) for one square: treads in `treadMaterial`, the sides and
 * risers in `sideMaterial`.
 */
export function addClimb(batches, x, y, info, isRamp, treadMaterial, sideMaterial) {
  const tread = batches(treadMaterial);
  const side = batches(sideMaterial);
  const bottom = info.low - 0.02;
  // Local frame: s runs 0..1 from the low end to the high end, w runs 0..1 across.
  const point = (s, w, h) => {
    const along = info.dir > 0 ? s : 1 - s;
    return info.eastWest ? [x + along, h, y + w] : [x + w, h, y + along];
  };
  const alongNormal = (sign) => {
    const n = sign * info.dir;
    return info.eastWest ? [n, 0, 0] : [0, 0, n];
  };
  const acrossNormal = (sign) => (info.eastWest ? [0, 0, sign] : [sign, 0, 0]);
  const uvTop = (p) => [p[0] / T, p[2] / T];
  const uvSide = (p) => [(p[0] + p[2]) / T, p[1] / T];
  const quad = (batch, corners, normal, uv) => batch.add(corners, normal, corners.map(uv));
  /** The two side walls of the strip from s0 to s1, from the bottom up to h0 (low end) / h1 (high end). */
  const sideWalls = (s0, s1, h0, h1) => {
    for (const w of [0, 1]) {
      quad(
        side,
        [point(s0, w, bottom), point(s1, w, bottom), point(s1, w, h1), point(s0, w, h0)],
        acrossNormal(w ? 1 : -1),
        uvSide,
      );
    }
  };
  /** The wall closing the high end. */
  const backWall = () =>
    quad(
      side,
      [point(1, 0, bottom), point(1, 1, bottom), point(1, 1, info.high), point(1, 0, info.high)],
      alongNormal(1),
      uvSide,
    );

  if (isRamp) {
    const top = [
      point(0, 0, info.low),
      point(1, 0, info.high),
      point(1, 1, info.high),
      point(0, 1, info.low),
    ];
    const rise = info.high - info.low;
    const length = Math.hypot(1, rise);
    const slopeNormal = alongNormal(-rise / length).map((v, i) => (i === 1 ? 1 / length : v));
    quad(tread, top, slopeNormal, uvTop);
    sideWalls(0, 1, info.low, info.high);
    backWall();
    return;
  }

  const n = stepCount(info);
  const rise = (info.high - info.low) / n;
  for (let i = 0; i < n; i++) {
    const s0 = i / n;
    const s1 = (i + 1) / n;
    const h = info.low + rise * (i + 1);
    quad(tread, [point(s0, 0, h), point(s1, 0, h), point(s1, 1, h), point(s0, 1, h)], [0, 1, 0], uvTop);
    quad(
      side,
      [point(s0, 0, h - rise), point(s0, 1, h - rise), point(s0, 1, h), point(s0, 0, h)],
      alongNormal(-1),
      uvSide,
    );
    sideWalls(s0, s1, h, h);
  }
  backWall();
}
