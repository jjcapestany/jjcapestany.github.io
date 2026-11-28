/**
 * Draws a whole map in map pixels (CELL per square), in layers:
 * rock, rock grid/hatching, terrain, elevation shading, floor grid, cliffs, walls, objects,
 * height labels, then room numbers and text labels on top.
 * Walls are not stored: they are drawn wherever an open square meets rock.
 */
import { CELL, FONT } from "../constants.js";
import { MAP_STYLES, DEFAULT_STYLE } from "../data/map-styles.js";
import { ROOM_NUMBER, TEXT_LABEL } from "../data/objects.js";
import { isOpen, terrainAt, parseCellKey, inBounds } from "../map/model.js";
import { isVertical } from "../map/editing.js";
import { drawTerrainCell } from "./terrain.js";
import { drawObject } from "./objects.js";
import { shadeElevation, drawCliffs, drawHeightLabels, rampDirection } from "./elevation.js";

export const styleOf = (map) => MAP_STYLES[map.style] || MAP_STYLES[DEFAULT_STYLE];

function strokeGrid(ctx, map) {
  const width = map.w * CELL;
  const height = map.h * CELL;
  ctx.beginPath();
  for (let i = 0; i <= map.w; i++) {
    ctx.moveTo(i * CELL, 0);
    ctx.lineTo(i * CELL, height);
  }
  for (let j = 0; j <= map.h; j++) {
    ctx.moveTo(0, j * CELL);
    ctx.lineTo(width, j * CELL);
  }
  ctx.stroke();
}

const touchesOpenSquare = (map, x, y) => {
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) if (isOpen(map, x + dx, y + dy)) return true;
  }
  return false;
};

/** Diagonal hatching on rock squares next to open ones, like old printed dungeon maps. */
function drawHatching(ctx, map, style) {
  const width = map.w * CELL;
  const height = map.h * CELL;
  ctx.save();
  ctx.beginPath();
  let any = false;
  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < map.w; x++) {
      if (isOpen(map, x, y) || !touchesOpenSquare(map, x, y)) continue;
      ctx.rect(x * CELL, y * CELL, CELL, CELL);
      any = true;
    }
  }
  if (any) {
    ctx.clip();
    ctx.strokeStyle = style.hatch;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let k = -height; k < width; k += 7) {
      ctx.moveTo(k, height);
      ctx.lineTo(k + height, 0);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawTerrainAndFloorGrid(ctx, map, style) {
  ctx.save();
  ctx.beginPath();
  let any = false;
  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < map.w; x++) {
      const terrain = terrainAt(map, x, y);
      if (terrain) drawTerrainCell(ctx, style, x, y, terrain);
    }
  }
  shadeElevation(ctx, map);
  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < map.w; x++) {
      if (!isOpen(map, x, y)) continue;
      ctx.rect(x * CELL, y * CELL, CELL, CELL);
      any = true;
    }
  }
  if (any) {
    ctx.clip();
    ctx.strokeStyle = style.grid;
    ctx.lineWidth = 1;
    strokeGrid(ctx, map);
  }
  ctx.restore();
}

function drawWalls(ctx, map, style) {
  ctx.strokeStyle = style.wall;
  ctx.lineWidth = 3.5;
  ctx.lineCap = "square";
  if (style.glow) {
    ctx.shadowColor = style.glow;
    ctx.shadowBlur = 8;
  }
  ctx.beginPath();
  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < map.w; x++) {
      if (!isOpen(map, x, y)) continue;
      const px = x * CELL;
      const py = y * CELL;
      const edge = (x1, y1, x2, y2) => {
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
      };
      if (!isOpen(map, x, y - 1)) edge(px, py, px + CELL, py);
      if (!isOpen(map, x, y + 1)) edge(px, py + CELL, px + CELL, py + CELL);
      if (!isOpen(map, x - 1, y)) edge(px, py, px, py + CELL);
      if (!isOpen(map, x + 1, y)) edge(px + CELL, py, px + CELL, py + CELL);
    }
  }
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.lineCap = "butt";
}

function drawObjectsAndLabels(ctx, map, style) {
  const labels = [];
  for (const key in map.obj) {
    const { x, y } = parseCellKey(key);
    if (!inBounds(map, x, y)) continue;
    const item = map.obj[key];
    if (item.t === ROOM_NUMBER || item.t === TEXT_LABEL) {
      labels.push([item, x, y]);
      continue;
    }
    const uphill = item.t === "ramp" ? rampDirection(map, x, y, item) : 1;
    drawObject(ctx, style, item, x, y, isVertical(map, x, y, item), uphill);
  }
  drawHeightLabels(ctx, map, style);

  // Labels go last so nothing covers them; the floor-coloured outline keeps them readable.
  ctx.lineJoin = "round";
  ctx.textBaseline = "middle";
  for (const [item, x, y] of labels) {
    ctx.lineWidth = 4;
    ctx.strokeStyle = style.floor;
    ctx.fillStyle = style.ink;
    if (item.t === ROOM_NUMBER) {
      ctx.font = `700 19px ${FONT}`;
      ctx.textAlign = "center";
      ctx.strokeText(item.n, x * CELL + CELL / 2, y * CELL + CELL / 2 + 1);
      ctx.fillText(item.n, x * CELL + CELL / 2, y * CELL + CELL / 2 + 1);
    } else {
      ctx.font = `500 13px ${FONT}`;
      ctx.textAlign = "left";
      ctx.strokeText(item.text, x * CELL + 3, y * CELL + CELL / 2);
      ctx.fillText(item.text, x * CELL + 3, y * CELL + CELL / 2);
    }
  }
}

/** Draws the map in map-pixel coordinates using the context's current transform. */
export function drawMap(ctx, map, style = styleOf(map)) {
  ctx.fillStyle = style.rock;
  ctx.fillRect(0, 0, map.w * CELL, map.h * CELL);
  if (style.rgrid) {
    ctx.strokeStyle = style.rgrid;
    ctx.lineWidth = 1;
    strokeGrid(ctx, map);
  }
  if (style.hatch) drawHatching(ctx, map, style);
  drawTerrainAndFloorGrid(ctx, map, style);
  drawCliffs(ctx, map, style);
  drawWalls(ctx, map, style);
  drawObjectsAndLabels(ctx, map, style);
}

/**
 * Clears a canvas to `background` and draws the map with the given view:
 * scale = device pixels per screen pixel, view = { x, y, z } screen offset and zoom.
 */
export function renderMap(ctx, map, { width, height, scale, view, background }) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);
  ctx.setTransform(scale * view.z, 0, 0, scale * view.z, scale * view.x, scale * view.y);
  drawMap(ctx, map);
}
