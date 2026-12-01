/**
 * Draws a whole map in map pixels (CELL per square), in layers:
 * rock, rock grid/hatching, terrain, floor grid, objects, shading over other levels' floors, cliffs,
 * walls, then room numbers and text labels on top.
 * Walls are not stored: they are drawn wherever an open square meets rock. Empty sky under a map
 * (the view's `sky` squares) is rock to the walls, but painted in the style's surroundings colour
 * with no hatching, so floors float over it.
 */
import { CELL, FONT } from "../constants.js";
import { MAP_STYLES, DEFAULT_STYLE } from "../data/map-styles.js";
import { ROOM_NUMBER, TEXT_LABEL } from "../data/objects.js";
import { isOpen, terrainAt, parseCellKey, inBounds } from "../map/squares.js";
import { objectPose } from "../map/orientation.js";
import { strokeHatching } from "./canvas-utils.js";
import { drawTerrainCell } from "./terrain.js";
import { drawObject } from "./objects.js";
import { shadeElevation, drawCliffs, strokeLevelOutline } from "./elevation.js";

/** Pixels between hatching lines on rock. */
export const HATCH_SPACING = 7;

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

const isSky = (map, x, y) => Boolean(map.sky?.[y * map.w + x]);

/** Paints the empty-sky squares in the style's surroundings colour, over the rock. */
function drawSky(ctx, map, style, area) {
  if (!map.sky?.some(Boolean)) return;
  ctx.fillStyle = style.out;
  for (let y = area.y0; y < area.y1; y++) {
    for (let x = area.x0; x < area.x1; x++)
      if (isSky(map, x, y)) ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
  }
}

const touchesOpenSquare = (map, x, y) => {
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) if (isOpen(map, x + dx, y + dy)) return true;
  }
  return false;
};

/** Diagonal hatching on rock squares next to open ones, like old printed dungeon maps. */
function drawHatching(ctx, map, style, area) {
  const width = map.w * CELL;
  const height = map.h * CELL;
  ctx.save();
  ctx.beginPath();
  let any = false;
  for (let y = area.y0; y < area.y1; y++) {
    for (let x = area.x0; x < area.x1; x++) {
      if (isOpen(map, x, y) || isSky(map, x, y) || !touchesOpenSquare(map, x, y)) continue;
      ctx.rect(x * CELL, y * CELL, CELL, CELL);
      any = true;
    }
  }
  if (any) {
    ctx.clip();
    ctx.strokeStyle = style.hatch;
    ctx.lineWidth = 1.2;
    strokeHatching(ctx, width, height, HATCH_SPACING);
  }
  ctx.restore();
}

function drawTerrainAndFloorGrid(ctx, map, style, area) {
  ctx.save();
  ctx.beginPath();
  let any = false;
  for (let y = area.y0; y < area.y1; y++) {
    for (let x = area.x0; x < area.x1; x++) {
      const terrain = terrainAt(map, x, y);
      if (terrain) drawTerrainCell(ctx, style, x, y, terrain);
    }
  }
  for (let y = area.y0; y < area.y1; y++) {
    for (let x = area.x0; x < area.x1; x++) {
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

function drawWalls(ctx, map, style, area) {
  ctx.strokeStyle = style.wall;
  ctx.lineWidth = 3.5;
  ctx.lineCap = "square";
  if (style.glow) {
    ctx.shadowColor = style.glow;
    ctx.shadowBlur = 8;
  }
  ctx.beginPath();
  for (let y = area.y0; y < area.y1; y++) {
    for (let x = area.x0; x < area.x1; x++) {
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

function drawObjects(ctx, map, style, area) {
  for (const key in map.obj) {
    const { x, y } = parseCellKey(key);
    if (!inBounds(map, x, y)) continue;
    const item = map.obj[key];
    if (item.t === ROOM_NUMBER || item.t === TEXT_LABEL) continue;
    if (x < area.x0 - 1 || x > area.x1 || y < area.y0 - 1 || y > area.y1) continue;
    drawObject(ctx, style, item, x, y, objectPose(map, x, y, item));
  }
}

function drawLabels(ctx, map, style) {
  const labels = [];
  for (const key in map.obj) {
    const { x, y } = parseCellKey(key);
    const item = map.obj[key];
    if (inBounds(map, x, y) && (item.t === ROOM_NUMBER || item.t === TEXT_LABEL)) labels.push([item, x, y]);
  }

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

/** Width of the current-level outline in exports, in map pixels. */
const EXPORT_OUTLINE_WIDTH = 2.5;

/** The whole map as an area of squares: x0..x1, y0..y1 (end exclusive). */
export const wholeMap = (map) => ({ x0: 0, y0: 0, x1: map.w, y1: map.h });

/**
 * Draws the map in map-pixel coordinates using the context's current transform. `area` limits the
 * per-square work to the squares that will be seen (anything outside it may be left undrawn).
 */
export function drawMap(ctx, map, style = styleOf(map), area = wholeMap(map), { shade = true } = {}) {
  ctx.fillStyle = style.rock;
  ctx.fillRect(0, 0, map.w * CELL, map.h * CELL);
  if (style.rgrid) {
    ctx.strokeStyle = style.rgrid;
    ctx.lineWidth = 1;
    strokeGrid(ctx, map);
  }
  drawSky(ctx, map, style, area);
  if (style.hatch) drawHatching(ctx, map, style, area);
  drawTerrainAndFloorGrid(ctx, map, style, area);
  drawObjects(ctx, map, style, area);
  // The editor darkens floors on other levels; exports keep every floor equally bright.
  if (shade) shadeElevation(ctx, map, area);
  drawCliffs(ctx, map, style, area);
  drawWalls(ctx, map, style, area);
  drawLabels(ctx, map, style);
}

/**
 * Clears a canvas to `background` and draws the map with the given view:
 * scale = device pixels per screen pixel, view = { x, y, z } screen offset and zoom.
 */
export function renderMap(
  ctx,
  map,
  { width, height, scale, view, background, shade = true, outline = false },
) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);
  ctx.setTransform(scale * view.z, 0, 0, scale * view.z, scale * view.x, scale * view.y);
  drawMap(ctx, map, styleOf(map), wholeMap(map), { shade });
  if (outline) strokeLevelOutline(ctx, map, EXPORT_OUTLINE_WIDTH);
}
