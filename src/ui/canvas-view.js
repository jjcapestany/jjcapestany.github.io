/** The editor canvas: drawing the map with live overlays, pan/zoom, and the status line. */
import { CELL } from "../constants.js";
import { TERRAINS, FLOOR } from "../data/terrain.js";
import { editor, view, reference, ZOOM_LIMITS } from "../app/state.js";
import { inBounds, terrainAt, elevationAt, formatElevation } from "../map/model.js";
import { clamp } from "../map/grid.js";
import { brushCells } from "../map/editing.js";
import { renderMap, styleOf } from "../render/map-renderer.js";
import { byId } from "./dom.js";
import { shapeCells, hoverSize, isNavigationTool } from "./tools.js";

const HIGHLIGHT = "#ffd23f";
const FIT_MARGIN = 32;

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

function render() {
  renderMap(ctx, editor.map, {
    width: canvas.width,
    height: canvas.height,
    scale: devicePixelRatio || 1,
    view,
    background: styleOf(editor.map).out,
  });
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

export function updateStatus() {
  const { map, hover } = editor;
  let square = "";
  if (hover && inBounds(map, hover.x, hover.y)) {
    const terrain = terrainAt(map, hover.x, hover.y);
    const note = terrain > FLOOR ? `${TERRAINS[terrain].note} · ` : "";
    const level = elevationAt(map, hover.x, hover.y);
    const height = level ? `Height ${formatElevation(map, level)} · ` : "";
    square = `Square ${hover.x + 1}, ${hover.y + 1} · ${height}${note}`;
  }
  byId("status").textContent =
    `${square}${map.w}×${map.h} (${map.w * 5}×${map.h * 5} ft) · ${Math.round(view.z * 100)}%`;
}

/** Grid square under a point given in canvas CSS pixels. */
export const cellAtPoint = (px, py) => ({
  x: Math.floor((px - view.x) / view.z / CELL),
  y: Math.floor((py - view.y) / view.z / CELL),
});

const clampZoom = (zoom) => clamp(zoom, ZOOM_LIMITS.min, ZOOM_LIMITS.max);

/** Zooms by `factor` keeping the point (px, py) still. */
export function zoomAt(px, py, factor) {
  const zoom = clampZoom(view.z * factor);
  view.x = px - ((px - view.x) * zoom) / view.z;
  view.y = py - ((py - view.y) * zoom) / view.z;
  view.z = zoom;
  requestRedraw();
  updateStatus();
}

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

  byId("zoom-in").onclick = () => zoomBy(1.25);
  byId("zoom-out").onclick = () => zoomBy(1 / 1.25);
  byId("zoom-fit").onclick = fitView;
}
