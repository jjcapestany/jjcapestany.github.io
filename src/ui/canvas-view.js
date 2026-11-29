/**
 * The editor canvas: the map (cached by map-image.js) with live overlays on top (the screenshot,
 * the current level's outline, shape previews, the brush outline), and pan/zoom.
 */
import { CELL } from "../constants.js";
import { on } from "../app/events.js";
import { editor, view, reference, ZOOM_LIMITS } from "../app/state.js";
import { inBounds } from "../map/squares.js";
import { clamp } from "../map/grid.js";
import { brushCells } from "../map/editing.js";
import { styleOf } from "../render/map-renderer.js";
import { strokeLevelOutline } from "../render/elevation.js";
import { byId } from "./dom.js";
import { shapeCells, hoverSize, isNavigationTool } from "./tools.js";
import { currentView, clampArea, drawCurrentLevel, invalidateMapImage } from "./map-image.js";
import { updateStatus } from "./status-bar.js";

const HIGHLIGHT = "#ffd23f";
const FIT_MARGIN = 32;
const BUTTON_ZOOM_STEP = 1.25;

export const canvas = byId("map-canvas");
const ctx = canvas.getContext("2d");

function drawOverlays() {
  const { map, drag, hover, tool } = editor;
  if (reference.image && reference.visible) {
    ctx.globalAlpha = reference.opacity;
    const { image, x, y, scale } = reference;
    ctx.drawImage(image, x, y, image.width * scale, image.height * scale);
    ctx.globalAlpha = 1;
  }

  ctx.lineWidth = 1 / view.z;
  ctx.strokeStyle = "rgba(0,0,0,.4)";
  ctx.strokeRect(0, 0, map.w * CELL, map.h * CELL);
  // Yellow edge around the current level's floors, 2 screen pixels wide at any zoom.
  strokeLevelOutline(ctx, currentView(), 2 / view.z);

  if (drag?.type === "shape") {
    ctx.fillStyle = "rgba(255,210,63,.5)";
    for (const [x, y] of shapeCells(drag.from, drag.to)) {
      if (inBounds(map, x, y)) ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
    }
  }

  const gestureInProgress = drag && drag.type !== "paint";
  if (hover && !isNavigationTool(tool) && !gestureInProgress) {
    const size = hoverSize();
    const [[left, top]] = brushCells(hover, size);
    ctx.strokeStyle = HIGHLIGHT;
    ctx.lineWidth = 2.5 / view.z;
    ctx.strokeRect(left * CELL, top * CELL, size * CELL, size * CELL);
  }
}

/** Squares visible in the canvas, plus a margin. */
function visibleArea() {
  const rect = canvas.getBoundingClientRect();
  const a = cellAtPoint(0, 0);
  const b = cellAtPoint(rect.width, rect.height);
  return clampArea(editor.map, { x0: a.x - 1, y0: a.y - 1, x1: b.x + 2, y1: b.y + 2 });
}

function render() {
  const dpr = devicePixelRatio || 1;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = styleOf(editor.map).out;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(dpr * view.z, 0, 0, dpr * view.z, dpr * view.x, dpr * view.y);
  drawCurrentLevel(ctx, dpr * view.z, visibleArea);
  drawOverlays();
}

let frame = 0;
/** Schedules a redraw on the next animation frame (several requests share one frame). */
export function requestRedraw() {
  if (!frame) {
    frame = requestAnimationFrame(() => {
      frame = 0;
      render();
    });
  }
}

/** Grid square under a point given in canvas CSS pixels. */
export const cellAtPoint = (px, py) => ({
  x: Math.floor((px - view.x) / view.z / CELL),
  y: Math.floor((py - view.y) / view.z / CELL),
});

export const clampZoom = (zoom) => clamp(zoom, ZOOM_LIMITS.min, ZOOM_LIMITS.max);

/** Zooms by `factor` keeping the point (px, py) still. */
export function zoomAt(px, py, factor) {
  const zoom = clampZoom(view.z * factor);
  view.x = px - ((px - view.x) * zoom) / view.z;
  view.y = py - ((py - view.y) * zoom) / view.z;
  view.z = zoom;
  requestRedraw();
  updateStatus();
}

/** Zooms by `factor` around the middle of the canvas. */
export function zoomBy(factor) {
  const rect = canvas.getBoundingClientRect();
  zoomAt(rect.width / 2, rect.height / 2, factor);
}

/** Centres the whole map in the canvas. */
export function fitView() {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width) return;
  const { map } = editor;
  const mapWidth = map.w * CELL;
  const mapHeight = map.h * CELL;
  view.z = clampZoom(Math.min((rect.width - FIT_MARGIN) / mapWidth, (rect.height - FIT_MARGIN) / mapHeight));
  view.x = (rect.width - mapWidth * view.z) / 2;
  view.y = (rect.height - mapHeight * view.z) / 2;
  requestRedraw();
  updateStatus();
}

/** Keeps the canvas backing store matched to its size and fits the map on first layout. */
export function initCanvasView() {
  on("map", invalidateMapImage);
  let fitted = false;
  new ResizeObserver(() => {
    const rect = canvas.getBoundingClientRect();
    const scale = devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(rect.width * scale));
    canvas.height = Math.max(1, Math.round(rect.height * scale));
    if (!fitted && rect.width) {
      fitted = true;
      fitView();
    }
    requestRedraw();
  }).observe(byId("stage"));

  byId("zoom-in").onclick = () => zoomBy(BUTTON_ZOOM_STEP);
  byId("zoom-out").onclick = () => zoomBy(1 / BUTTON_ZOOM_STEP);
  byId("zoom-fit").onclick = fitView;
}
