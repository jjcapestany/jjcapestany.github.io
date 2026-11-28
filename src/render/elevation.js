/**
 * Elevation drawing, in the style of printed dungeon maps:
 *  - higher ground is shaded lighter, lower ground darker,
 *  - a cliff line runs wherever two open squares differ in height, with ticks on the low side
 *    (longer ticks for bigger drops),
 *  - stairs and ramps remove the cliff line across their walking direction, marking a way up,
 *  - each raised or sunken area gets a height label such as "+10 ft".
 */
import { CELL, FONT } from "../constants.js";
import { CLIMBING_OBJECTS } from "../data/objects.js";
import { cellKey, parseCellKey, inBounds, isOpen, elevationAt, formatElevation } from "../map/model.js";
import { walkAxis } from "../map/editing.js";
import { connectedRegions } from "../map/grid.js";

const SHADE_PER_LEVEL = { raised: 0.1, sunken: 0.12 };
const MAX_SHADE = 0.3;
const CLIFF_WIDTH = 2;
const TICK_SPACING = 6;
const TICK_LENGTH = 4;

/** Lightens raised squares and darkens sunken ones (drawn over terrain, under the grid). */
export function shadeElevation(ctx, map) {
  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < map.w; x++) {
      const level = elevationAt(map, x, y);
      if (!level) continue;
      const alpha = Math.min(
        MAX_SHADE,
        Math.abs(level) * (level > 0 ? SHADE_PER_LEVEL.raised : SHADE_PER_LEVEL.sunken),
      );
      ctx.fillStyle = level > 0 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`;
      ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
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
  const length = TICK_LENGTH + 2 * (drop - 1);
  for (let t = TICK_SPACING / 2 + 1; t < CELL; t += TICK_SPACING) {
    const px = x1 + (x2 - x1) * (t / CELL);
    const py = y1 + (y2 - y1) * (t / CELL);
    ctx.moveTo(px, py);
    ctx.lineTo(px + nx * length, py + ny * length);
  }
}

/** Cliff lines between open squares of different height, except where stairs or a ramp cross them. */
export function drawCliffs(ctx, map, style) {
  const climbing = climbingSquares(map);
  const crossable = (axis, a, b) =>
    climbing[axis].has(cellKey(a[0], a[1])) || climbing[axis].has(cellKey(b[0], b[1]));

  ctx.strokeStyle = style.wall;
  ctx.lineWidth = CLIFF_WIDTH;
  ctx.lineCap = "butt";
  ctx.beginPath();
  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < map.w; x++) {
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

/**
 * Where to put a region's height label, in map pixels: the region's centre when that point lies on a
 * free square of the region, otherwise the centre of the nearest free square.
 */
function labelPosition(map, cells) {
  const points = cells.map((i) => [i % map.w, (i / map.w) | 0]);
  const centreX = points.reduce((sum, [x]) => sum + x, 0) / points.length + 0.5;
  const centreY = points.reduce((sum, [, y]) => sum + y, 0) / points.length + 0.5;
  const isFree = ([x, y]) => !map.obj[cellKey(x, y)];
  const underCentre = [Math.floor(centreX), Math.floor(centreY)];
  const inRegion = points.some(([x, y]) => x === underCentre[0] && y === underCentre[1]);
  if (inRegion && isFree(underCentre)) return [centreX * CELL, centreY * CELL];

  const distance = ([x, y]) => Math.hypot(x + 0.5 - centreX, y + 0.5 - centreY);
  const byDistance = points.sort((a, b) => distance(a) - distance(b));
  const [x, y] = byDistance.find(isFree) || byDistance[0];
  return [(x + 0.5) * CELL, (y + 0.5) * CELL];
}

/** "+10 ft" style labels, one per connected raised or sunken area. */
export function drawHeightLabels(ctx, map, style) {
  const levels = new Set(map.elev.filter((level, i) => level && map.cells[i]));
  ctx.font = `600 12px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  for (const level of levels) {
    const regions = connectedRegions(map.w, map.h, (i) => map.cells[i] && map.elev[i] === level);
    for (const { cells } of regions) {
      const [x, y] = labelPosition(map, cells);
      const text = formatElevation(map, level);
      ctx.lineWidth = 4;
      ctx.strokeStyle = style.floor;
      ctx.fillStyle = style.ink;
      ctx.strokeText(text, x, y);
      ctx.fillText(text, x, y);
    }
  }
}

/**
 * Which way a ramp at (x, y) rises along its walking axis: +1 towards right/down, -1 towards left/up.
 * Defaults to +1 on flat ground.
 */
export function rampDirection(map, x, y, item) {
  const [dx, dy] = walkAxis(map, x, y, item) === "horizontal" ? [1, 0] : [0, 1];
  const ahead = isOpen(map, x + dx, y + dy) ? elevationAt(map, x + dx, y + dy) : -Infinity;
  const behind = isOpen(map, x - dx, y - dy) ? elevationAt(map, x - dx, y - dy) : -Infinity;
  return behind > ahead ? -1 : 1;
}
