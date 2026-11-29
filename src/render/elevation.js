/**
 * Height drawing, in the style of printed dungeon maps:
 *  - floors on other levels (seen through open air, or ledges) are all darkened the same, so the
 *    level being edited stands out,
 *  - a cliff line runs wherever two open squares differ in height, with ticks on the low side
 *    (longer ticks for bigger drops),
 *  - stairs and ramps remove the cliff line across their walking direction, marking a way up.
 * Heights are not written on the map; the editor's status bar shows them. The map drawn is a flat
 * view of one level (see levelView in src/map/levels.js), where elev is the rise in 5 ft levels.
 */
import { CELL } from "../constants.js";
import { CLIMBING_OBJECTS } from "../data/objects.js";
import { cellKey, parseCellKey, inBounds, isOpen, elevationAt } from "../map/model.js";
import { walkAxis } from "../map/orientation.js";

/** Darkness over every floor that is not on the current level. */
const OTHER_LEVEL_SHADE = "rgba(0,0,0,.38)";
const CLIFF_WIDTH = 2;
const TICK_SPACING = 6;
const TICK_LENGTH = 4;
/** Drops deeper than this (in levels) get no longer ticks. */
const MAX_TICK_DROP = 4;

/** Darkens every open square whose floor is on another level (drawn over its terrain and objects). */
export function shadeElevation(ctx, map, area) {
  ctx.fillStyle = OTHER_LEVEL_SHADE;
  for (let y = area.y0; y < area.y1; y++) {
    for (let x = area.x0; x < area.x1; x++) {
      if (elevationAt(map, x, y)) ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
    }
  }
}

/** Squares whose stairs or ramp is walked along each axis. */
function climbingSquares(map) {
  const byAxis = { horizontal: new Set(), vertical: new Set() };
  for (const key in map.obj) {
    const item = map.obj[key];
    if (!CLIMBING_OBJECTS.has(item.t)) continue;
    const { x, y } = parseCellKey(key);
    if (inBounds(map, x, y)) byAxis[walkAxis(map, x, y, item)].add(key);
  }
  return byAxis;
}

/**
 * Draws one cliff segment along a square edge. (x1,y1)-(x2,y2) is the edge; (nx, ny) points to the
 * lower side; `drop` is the height difference in levels.
 */
function drawCliff(ctx, x1, y1, x2, y2, nx, ny, drop) {
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  const length = TICK_LENGTH + 2 * (Math.min(drop, MAX_TICK_DROP) - 1);
  for (let t = TICK_SPACING / 2 + 1; t < CELL; t += TICK_SPACING) {
    const px = x1 + (x2 - x1) * (t / CELL);
    const py = y1 + (y2 - y1) * (t / CELL);
    ctx.moveTo(px, py);
    ctx.lineTo(px + nx * length, py + ny * length);
  }
}

/** Cliff lines between open squares of different height, except where stairs or a ramp cross them. */
export function drawCliffs(ctx, map, style, area) {
  const climbing = climbingSquares(map);
  const crossable = (axis, a, b) =>
    climbing[axis].has(cellKey(a[0], a[1])) || climbing[axis].has(cellKey(b[0], b[1]));

  ctx.strokeStyle = style.wall;
  ctx.lineWidth = CLIFF_WIDTH;
  ctx.lineCap = "butt";
  ctx.beginPath();
  for (let y = area.y0; y < area.y1; y++) {
    for (let x = area.x0; x < area.x1; x++) {
      if (!isOpen(map, x, y)) continue;
      const here = elevationAt(map, x, y);
      // Each edge is handled once: from the square on its left or top.
      if (isOpen(map, x + 1, y)) {
        const right = elevationAt(map, x + 1, y);
        if (right !== here && !crossable("horizontal", [x, y], [x + 1, y])) {
          const edgeX = (x + 1) * CELL;
          drawCliff(
            ctx,
            edgeX,
            y * CELL,
            edgeX,
            (y + 1) * CELL,
            here > right ? 1 : -1,
            0,
            Math.abs(here - right),
          );
        }
      }
      if (isOpen(map, x, y + 1)) {
        const below = elevationAt(map, x, y + 1);
        if (below !== here && !crossable("vertical", [x, y], [x, y + 1])) {
          const edgeY = (y + 1) * CELL;
          drawCliff(
            ctx,
            x * CELL,
            edgeY,
            (x + 1) * CELL,
            edgeY,
            0,
            here > below ? 1 : -1,
            Math.abs(here - below),
          );
        }
      }
    }
  }
  ctx.stroke();
}
