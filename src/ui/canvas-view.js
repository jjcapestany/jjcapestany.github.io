/**
 * The editor canvas: drawing the map with live overlays, pan/zoom, and the status line.
 *
 * Drawing a big map takes tens of milliseconds, too slow to repeat on every mouse move, so the map
 * is painted once into an offscreen image and each frame just copies it and adds the overlays.
 * The image is repainted (all of it, or only the squares a brush stroke touched) when the map
 * changes, and at a new resolution when zooming crosses a power of two. When zoomed in so far that
 * the image would be too big, only the squares on screen are drawn, straight onto the canvas.
 */
import { CELL } from "../constants.js";
import { on } from "../app/events.js";
import { TERRAINS, FLOOR, ROCK } from "../data/terrain.js";
import { editor, view, reference, ZOOM_LIMITS } from "../app/state.js";
import { inBounds } from "../map/model.js";
import { clamp } from "../map/grid.js";
import { brushCells } from "../map/editing.js";
import { levelView, surfaceAt, levelLabel, levelCount, formatRise } from "../map/levels.js";
import { drawMap, styleOf } from "../render/map-renderer.js";
import { strokeLevelOutline } from "../render/elevation.js";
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

/** Largest offscreen map image, in device pixels. */
const IMAGE_LIMIT = { side: 8192, area: 32e6 };
/** Extra squares repainted around a change: walls, hatching and object turns depend on neighbours. */
const REPAINT_MARGIN = 2;

const mapImage = {
  canvas: document.createElement("canvas"),
  /** The level view the image shows (see levelView); null when the map changed. */
  view: null,
  map: null,
  scale: 0,
  /** null = up to date, "all", or an area of squares { x0, y0, x1, y1 } to repaint. */
  stale: "all",
};

/** Marks the whole map image for repainting. */
export function invalidateMapImage() {
  mapImage.stale = "all";
  mapImage.view = null;
}

/** Marks the squares between a and b (inclusive, grown by `size`) for repainting. */
export function invalidateSquares(a, b, size = 1) {
  mapImage.view = null;
  if (mapImage.stale === "all") return;
  const area = {
    x0: Math.min(a.x, b.x) - size,
    y0: Math.min(a.y, b.y) - size,
    x1: Math.max(a.x, b.x) + size + 1,
    y1: Math.max(a.y, b.y) + size + 1,
  };
  const old = mapImage.stale;
  mapImage.stale = old
    ? {
        x0: Math.min(old.x0, area.x0),
        y0: Math.min(old.y0, area.y0),
        x1: Math.max(old.x1, area.x1),
        y1: Math.max(old.y1, area.y1),
      }
    : area;
}

/** Image scale for a zoom: the next power of two up, or 0 if that image would be too big. */
function imageScaleFor(pixelsPerMapPixel, map) {
  const scale = 2 ** Math.ceil(Math.log2(pixelsPerMapPixel));
  const width = map.w * CELL * scale;
  const height = map.h * CELL * scale;
  const fits = width <= IMAGE_LIMIT.side && height <= IMAGE_LIMIT.side && width * height <= IMAGE_LIMIT.area;
  return fits ? scale : 0;
}

const clampArea = (map, a) => ({
  x0: Math.max(0, a.x0),
  y0: Math.max(0, a.y0),
  x1: Math.min(map.w, a.x1),
  y1: Math.min(map.h, a.y1),
});

/** The current level as a flat map (what the 2D map shows), rebuilt after any change. */
export function currentView() {
  const { map } = editor;
  if (!mapImage.view || mapImage.view.source !== map || mapImage.view.level !== map.level) {
    mapImage.view = levelView(map, map.level);
    mapImage.view.source = map;
  }
  return mapImage.view;
}

function updateMapImage(map, scale) {
  const image = mapImage.canvas;
  const g = image.getContext("2d");
  if (mapImage.map !== map || mapImage.scale !== scale) mapImage.stale = "all";
  const flat = currentView();
  if (mapImage.stale === "all") {
    image.width = Math.ceil(map.w * CELL * scale);
    image.height = Math.ceil(map.h * CELL * scale);
    g.setTransform(scale, 0, 0, scale, 0, 0);
    drawMap(g, flat);
  } else if (mapImage.stale) {
    const area = clampArea(map, mapImage.stale);
    const m = REPAINT_MARGIN;
    g.save();
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.beginPath();
    g.rect(area.x0 * CELL, area.y0 * CELL, (area.x1 - area.x0) * CELL, (area.y1 - area.y0) * CELL);
    g.clip();
    drawMap(
      g,
      flat,
      styleOf(map),
      clampArea(map, { x0: area.x0 - m, y0: area.y0 - m, x1: area.x1 + m, y1: area.y1 + m }),
    );
    g.restore();
  }
  mapImage.map = map;
  mapImage.scale = scale;
  mapImage.stale = null;
}

/** Squares visible in the canvas, plus a margin. */
function visibleArea(map) {
  const rect = canvas.getBoundingClientRect();
  const a = cellAtPoint(0, 0);
  const b = cellAtPoint(rect.width, rect.height);
  return clampArea(map, { x0: a.x - 1, y0: a.y - 1, x1: b.x + 2, y1: b.y + 2 });
}

function render() {
  const { map } = editor;
  const dpr = devicePixelRatio || 1;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = styleOf(map).out;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(dpr * view.z, 0, 0, dpr * view.z, dpr * view.x, dpr * view.y);

  const scale = imageScaleFor(dpr * view.z, map);
  if (scale) {
    updateMapImage(map, scale);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(mapImage.canvas, 0, 0, map.w * CELL, map.h * CELL);
  } else {
    // Zoomed in too far for an image of the whole map: few squares are on screen, draw just those.
    // The image is no longer kept in step, so start over when zooming back out.
    mapImage.stale = "all";
    drawMap(ctx, currentView(), styleOf(map), visibleArea(map));
  }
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
    const surface = surfaceAt(map, hover.x, hover.y, map.level);
    const { terrain, rise } = surface;
    const note = terrain > FLOOR ? `${TERRAINS[terrain].note} · ` : "";
    const height = terrain !== ROCK && rise ? `${rise > 0 ? "Up" : "Down"} ${formatRise(rise)} · ` : "";
    square = `Square ${hover.x + 1}, ${hover.y + 1} · ${height}${note}`;
  }
  const level = `Level ${levelLabel(map)} (${map.level + 1}/${levelCount(map)}) · `;
  byId("status").textContent =
    `${level}${square}${map.w}×${map.h} (${map.w * 5}×${map.h * 5} ft) · ${Math.round(view.z * 100)}%`;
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

  byId("zoom-in").onclick = () => zoomBy(1.25);
  byId("zoom-out").onclick = () => zoomBy(1 / 1.25);
  byId("zoom-fit").onclick = fitView;
}
