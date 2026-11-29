/**
 * The 2D map, painted once into an offscreen image that each frame just copies.
 *
 * Drawing a big map takes tens of milliseconds, too slow to repeat on every mouse move. The image is
 * repainted (all of it, or only the squares a brush stroke touched) when the map changes, and at a
 * new resolution when zooming crosses a power of two. When zoomed in so far that the image would be
 * too big, only the squares on screen are drawn, straight onto the canvas.
 *
 * Anything that changes the map without emitting "map" must call invalidateSquares (or
 * invalidateMapImage), or the 2D view goes stale.
 */
import { CELL } from "../constants.js";
import { editor } from "../app/state.js";
import { levelView } from "../map/level-view.js";
import { drawMap, styleOf } from "../render/map-renderer.js";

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

/** An area of squares cut down to the map. */
export const clampArea = (map, a) => ({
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

/**
 * Draws the current level onto `ctx` (already transformed to map pixels) at `pixelsPerMapPixel`
 * device pixels per map pixel. `visibleArea()` gives the squares on screen, for when zoomed in too
 * far for an image of the whole map.
 */
export function drawCurrentLevel(ctx, pixelsPerMapPixel, visibleArea) {
  const { map } = editor;
  const scale = imageScaleFor(pixelsPerMapPixel, map);
  if (scale) {
    updateMapImage(map, scale);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(mapImage.canvas, 0, 0, map.w * CELL, map.h * CELL);
    return;
  }
  // Few squares are on screen: draw just those. The image is no longer kept in step, so start over
  // when zooming back out.
  mapImage.stale = "all";
  drawMap(ctx, currentView(), styleOf(map), visibleArea());
}
