/**
 * Mouse, touch and keyboard input on the map.
 *
 * editor.drag holds the gesture in progress:
 *   { type: "pan", startX, startY, viewX, viewY }
 *   { type: "pinch", distance, centreX, centreY, startView }
 *   { type: "screenshot", startX, startY, refX, refY }
 *   { type: "paint", last, apply }   brush strokes (paint, erase, elevation); apply(at) edits one spot
 *   { type: "shape", from, to }      room and corridor previews
 *   { type: "idle" }                 a finger lifted mid-pinch; ignore until all are up
 */
import { ROCK } from "../data/terrain.js";
import { editor, view, reference, ZOOM_LIMITS } from "../app/state.js";
import { emit } from "../app/events.js";
import { recordUndo } from "../app/history.js";
import { cellKey, inBounds } from "../map/model.js";
import { clamp, lineCells } from "../map/grid.js";
import {
  paintBrush,
  paintCells,
  paintHeight,
  fillHeight,
  floodFill,
  stampObject,
  toggleRoomNumber,
  objectsAt,
} from "../map/editing.js";
import { showToast } from "./dom.js";
import {
  canvas,
  cellAtPoint,
  invalidateSquares,
  requestRedraw,
  updateStatus,
  zoomAt,
  zoomBy,
} from "./canvas-view.js";
import { setTool, setBrush, setSpaceHeld, shapeCells, toolForShortcut } from "./tools.js";
import { isDialogOpen, closeDialog, showLabelDialog } from "./dialogs.js";
import { finishAutoBuild, isPickingColour, pickFloorColour } from "./autobuild-panel.js";
import { saveScreenshotPlacement } from "./screenshot.js";
import { undoEdit, redoEdit } from "./map-controls.js";
import { stepLevel } from "./levels-panel.js";

const MOUSE = { left: 0, middle: 1, right: 2 };
const WHEEL_ZOOM_SPEED = 0.0015;
const KEY_ZOOM_STEP = 1.2;

/** Active pointers by id: [x, y] in canvas CSS pixels. */
const pointers = new Map();

const paintTerrain = () => (editor.tool === "erase" ? ROCK : editor.terrain);

function startPinch() {
  const [a, b] = [...pointers.values()];
  editor.drag = {
    type: "pinch",
    distance: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1,
    centreX: (a[0] + b[0]) / 2,
    centreY: (a[1] + b[1]) / 2,
    startView: { ...view },
  };
  requestRedraw();
}

/** Removes the object on a square (right-click), with undo. Also used by the 3D view. */
export function removeObjectAt(at) {
  const key = cellKey(at.x, at.y);
  const obj = objectsAt(editor.map, at);
  if (!obj[key]) return;
  recordUndo();
  delete obj[key];
  emit("map");
}

/** The edit a brush stroke makes at each square it passes, or null if the tool isn't a brush. */
export function brushStrokeFor(tool) {
  if (tool === "paint" || tool === "erase") {
    const terrain = paintTerrain();
    return (at) => paintBrush(editor.map, at, editor.brush, terrain);
  }
  if (tool === "elev" && editor.heightMode === "paint") {
    const rise = editor.heightRise;
    // Rises are relative to the current level, so passing over a square twice changes nothing.
    return (at) => paintHeight(editor.map, at, editor.brush, rise) || warnNoLevel(rise);
  }
  return null;
}

/** The Height tool never adds levels: say so when it needed one. */
function warnNoLevel(rise) {
  showToast(
    rise < 0 ? "No level below this one. Add one below first." : "No level above. Add one on top first.",
  );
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

function onPointerDown(event) {
  canvas.setPointerCapture(event.pointerId);
  pointers.set(event.pointerId, [event.offsetX, event.offsetY]);
  if (pointers.size === 2) return startPinch();
  if (pointers.size > 2) return;

  const at = cellAtPoint(event.offsetX, event.offsetY);
  editor.hover = at;
  const { tool } = editor;
  const panning =
    event.button === MOUSE.middle ||
    editor.spaceHeld ||
    tool === "pan" ||
    (tool === "image" && !reference.image);
  if (panning) {
    editor.drag = { type: "pan", startX: event.offsetX, startY: event.offsetY, viewX: view.x, viewY: view.y };
    if (tool === "image" && !reference.image) showToast("Load a screenshot first");
    return;
  }
  if (isPickingColour() && event.button === MOUSE.left) return pickFloorColour(at);

  finishAutoBuild();
  if (event.button === MOUSE.right) return removeObjectAt(at);
  if (tool === "image") {
    editor.drag = {
      type: "screenshot",
      startX: event.offsetX,
      startY: event.offsetY,
      refX: reference.x,
      refY: reference.y,
    };
    return;
  }
  if (!inBounds(editor.map, at.x, at.y)) return;
  if (tool === "text") return showLabelDialog(at);

  recordUndo();
  const brushStroke = brushStrokeFor(tool);
  if (brushStroke) {
    editor.drag = { type: "paint", last: at, apply: brushStroke };
    brushStroke(at);
    invalidateSquares(at, at, editor.brush);
    requestRedraw();
    return;
  }
  if (tool === "rect" || tool === "line") {
    editor.drag = { type: "shape", from: at, to: at };
    requestRedraw();
    return;
  }
  CLICK_ACTIONS[tool]?.(at);
  emit("map");
}

function onPointerMove(event) {
  if (pointers.has(event.pointerId)) pointers.set(event.pointerId, [event.offsetX, event.offsetY]);
  const at = cellAtPoint(event.offsetX, event.offsetY);
  const moved = !editor.hover || at.x !== editor.hover.x || at.y !== editor.hover.y;
  editor.hover = at;
  const { drag } = editor;

  switch (drag?.type) {
    case "pinch": {
      if (pointers.size < 2) break;
      const [a, b] = [...pointers.values()];
      const distance = Math.hypot(a[0] - b[0], a[1] - b[1]);
      const centreX = (a[0] + b[0]) / 2;
      const centreY = (a[1] + b[1]) / 2;
      const start = drag.startView;
      const zoom = clamp((start.z * distance) / drag.distance, ZOOM_LIMITS.min, ZOOM_LIMITS.max);
      view.z = zoom;
      view.x = centreX - ((drag.centreX - start.x) * zoom) / start.z;
      view.y = centreY - ((drag.centreY - start.y) * zoom) / start.z;
      updateStatus();
      break;
    }
    case "pan":
      view.x = drag.viewX + event.offsetX - drag.startX;
      view.y = drag.viewY + event.offsetY - drag.startY;
      break;
    case "screenshot":
      reference.x = drag.refX + (event.offsetX - drag.startX) / view.z;
      reference.y = drag.refY + (event.offsetY - drag.startY) / view.z;
      break;
    case "paint":
      if (moved) {
        for (const [x, y] of lineCells(drag.last, at)) drag.apply({ x, y });
        invalidateSquares(drag.last, at, editor.brush);
        drag.last = at;
      }
      break;
    case "shape":
      drag.to = at;
      break;
  }
  if (moved || drag) requestRedraw();
  if (moved) updateStatus();
}

function onPointerUp(event) {
  pointers.delete(event.pointerId);
  const { drag } = editor;
  if (!drag) return;
  if (drag.type === "pinch" || drag.type === "idle") {
    editor.drag = pointers.size ? { type: "idle" } : null;
    return;
  }
  if (drag.type === "shape") {
    paintCells(editor.map, shapeCells(drag.from, drag.to), editor.terrain);
  }
  editor.drag = null;
  if (drag.type === "paint" || drag.type === "shape") {
    emit("map");
    return;
  }
  if (drag.type === "screenshot") saveScreenshotPlacement();
  requestRedraw();
}

function onKeyDown(event) {
  if (isDialogOpen()) {
    if (event.key === "Escape") closeDialog();
    return;
  }
  if (event.target.matches("input,textarea,select")) return;
  const key = event.key.toLowerCase();
  const command = event.ctrlKey || event.metaKey;
  if (command && key === "z") {
    event.preventDefault();
    if (event.shiftKey) redoEdit();
    else undoEdit();
    return;
  }
  if (command && key === "y") {
    event.preventDefault();
    redoEdit();
    return;
  }
  if (command || event.altKey) return;
  if (event.key === "PageUp" || event.key === "PageDown") {
    event.preventDefault();
    stepLevel(event.key === "PageUp" ? 1 : -1);
    return;
  }
  if (event.key === " ") {
    setSpaceHeld(true);
    event.preventDefault();
    return;
  }
  const tool = toolForShortcut(key);
  if (tool) return setTool(tool);
  if (key >= "1" && key <= "3") setBrush(Number(key));
  if (key === "+" || key === "=") zoomBy(KEY_ZOOM_STEP);
  if (key === "-") zoomBy(1 / KEY_ZOOM_STEP);
}

export function initPointer() {
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  canvas.addEventListener("pointerleave", () => {
    if (editor.drag) return;
    editor.hover = null;
    requestRedraw();
    updateStatus();
  });
  canvas.addEventListener("contextmenu", (event) => event.preventDefault());
  canvas.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      zoomAt(event.offsetX, event.offsetY, Math.exp(-event.deltaY * WHEEL_ZOOM_SPEED));
    },
    { passive: false },
  );
  addEventListener("keydown", onKeyDown);
  addEventListener("keyup", (event) => {
    if (event.key === " ") setSpaceHeld(false);
  });
}
