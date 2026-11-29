/**
 * What each editing tool does to the map at a square, shared by the 2D map (pointer.js) and the
 * 3D view (src/view3d/input3d.js). Callers record the undo step and redraw.
 */
import { ROCK } from "../data/terrain.js";
import { editor } from "../app/state.js";
import { emit } from "../app/events.js";
import { recordUndo } from "../app/history.js";
import { cellKey } from "../map/squares.js";
import {
  paintBrush,
  paintHeight,
  fillHeight,
  floodFill,
  stampObject,
  toggleRoomNumber,
  objectsAt,
} from "../map/editing.js";
import { showToast } from "./dom.js";

/** The terrain the Paint and Erase brushes put down. */
const brushTerrain = (tool) => (tool === "erase" ? ROCK : editor.terrain);

/** The Height tool never adds levels: say so when it needed one. */
function warnNoLevel(rise) {
  showToast(
    rise < 0 ? "No level below this one. Add one below first." : "No level above. Add one on top first.",
  );
}

/** The edit a brush stroke makes at each square it passes, or null if the tool isn't a brush. */
export function brushStrokeFor(tool) {
  if (tool === "paint" || tool === "erase") {
    const terrain = brushTerrain(tool);
    return (at) => paintBrush(editor.map, at, editor.brush, terrain);
  }
  if (tool === "elev" && editor.heightMode === "paint") {
    const rise = editor.heightRise;
    // Rises are relative to the current level, so passing over a square twice changes nothing.
    return (at) => paintHeight(editor.map, at, editor.brush, rise) || warnNoLevel(rise);
  }
  return null;
}

/** Single-click tools that change the map immediately. */
const CLICK_ACTIONS = {
  elev: (at) => fillHeight(editor.map, at, editor.heightRise) || warnNoLevel(editor.heightRise),
  fill: (at) => floodFill(editor.map, at, editor.terrain),
  stamp: (at) => stampObject(editor.map, at, editor.stamp),
  num: (at) => toggleRoomNumber(editor.map, at),
};

/** The single-click edit for a tool, or undefined. */
export const clickActionFor = (tool) => CLICK_ACTIONS[tool];

/** Tools that drag out a room or corridor shape. */
export const isShapeTool = (tool) => tool === "rect" || tool === "line";

/** Removes the object on a square (right-click), with undo. */
export function removeObjectAt(at) {
  const key = cellKey(at.x, at.y);
  const obj = objectsAt(editor.map);
  if (!obj[key]) return;
  recordUndo();
  delete obj[key];
  emit("map");
}
