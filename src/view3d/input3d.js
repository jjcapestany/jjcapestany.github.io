/**
 * Mouse, touch and keyboard input on the 3D canvas.
 *
 * Looking: right-drag (or the Pan tool / Space + left-drag, or a touch drag with a navigation tool)
 * turns the camera, middle-drag pans, the wheel or a pinch zooms. WASD / arrows move (camera-rig.js).
 * Editing: left click/drag applies the current tool to the square under the cursor, on the current
 * level only (as in 2D). Right-click removes an object. Every edit goes through the normal undo and
 * "map" event, so the 2D map and autosave stay in step.
 *
 * session.drag holds the gesture in progress:
 *   { type: "look", button, moved, startX, startY, lastX, lastY }
 *   { type: "pan", startX, startY, lastX, lastY }
 *   { type: "pinch", distance, start }    start: the orbit distance when it began
 *   { type: "paint", last, apply }        brush strokes; apply(at) edits one square
 *   { type: "shape", from, to }           room and corridor previews
 *   { type: "idle" }                      a finger lifted mid-pinch; ignore until all are up
 */
import * as THREE from "three";
import { editor } from "../app/state.js";
import { emit } from "../app/events.js";
import { recordUndo } from "../app/history.js";
import { inBounds } from "../map/squares.js";
import { lineCells } from "../map/grid.js";
import { paintCells } from "../map/editing.js";
import { MOUSE, byId, showToast } from "../ui/dom.js";
import { shapeCells, isNavigationTool } from "../ui/tools.js";
import { updateStatus } from "../ui/status-bar.js";
import { isDialogOpen } from "../ui/dialogs.js";
import { finishAutoBuild } from "../ui/autobuild-panel.js";
import { brushStrokeFor, clickActionFor, isShapeTool, removeObjectAt } from "../ui/tool-actions.js";
import { session, orbit, isWalking } from "./viewer-state.js";
import { camera, MOVE_KEYS, turnView, panView, setOrbitDistance } from "./camera-rig.js";
import { updateOverlay } from "./overlay3d.js";

/** Pixels a right-drag may move and still count as a click (which removes an object). */
const CLICK_SLOP = 4;

export const canvas = byId("view3d-canvas");
const raycaster = new THREE.Raycaster();
/** Movement keys held down. */
export const keys = new Set();
/** Active pointers by id: [clientX, clientY]. */
const pointers = new Map();

/** The square under a point on the canvas, or null: { x, y } (edits go to the current level). */
function cellAtPointer(clientX, clientY) {
  const { built } = session;
  if (!built) return null;
  const rect = canvas.getBoundingClientRect();
  const ndc = new THREE.Vector2(
    ((clientX - rect.left) / rect.width) * 2 - 1,
    -((clientY - rect.top) / rect.height) * 2 + 1,
  );
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects(built.group.children, true);
  for (const hit of hits) {
    if (hit.object.isLineSegments || hit.object.isInstancedMesh || hit.object.userData.noPick) continue;
    let node = hit.object;
    while (node && !node.userData.cell && node !== built.group) node = node.parent;
    let cell;
    if (node?.userData.cell) cell = { ...node.userData.cell };
    else {
      // Step just inside the surface that was hit, so wall faces pick the rock behind them.
      const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
      const p = hit.point.clone().addScaledVector(normal, -0.01);
      cell = { x: Math.floor(p.x), y: Math.floor(p.z) };
    }
    return inBounds(editor.map, cell.x, cell.y) ? { x: cell.x, y: cell.y } : null;
  }
  return null;
}

/** Sets the hovered square, updating the status line and outline when it changes. */
export function setHover(cell) {
  const changed = cell?.x !== editor.hover?.x || cell?.y !== editor.hover?.y;
  editor.hover = cell;
  if (changed) {
    updateStatus();
    updateOverlay();
  }
}

const looksAround = (event) =>
  event.button === MOUSE.right ||
  (event.button === MOUSE.left && (editor.spaceHeld || editor.tool === "pan"));

const pinchDistance = () => {
  const [a, b] = [...pointers.values()];
  return Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
};

/** Starts an edit with the current tool at `at`. */
function startEdit(at) {
  finishAutoBuild();
  recordUndo();
  const { tool } = editor;
  const brushStroke = brushStrokeFor(tool);
  if (brushStroke) {
    session.drag = { type: "paint", last: at, apply: brushStroke };
    brushStroke(at);
    session.dirty = true;
    return;
  }
  if (isShapeTool(tool)) {
    session.drag = { type: "shape", from: at, to: at };
    updateOverlay();
    return;
  }
  clickActionFor(tool)?.(at);
  emit("map");
}

function onPointerDown(event) {
  canvas.setPointerCapture(event.pointerId);
  pointers.set(event.pointerId, [event.clientX, event.clientY]);
  if (pointers.size === 2) {
    session.drag = { type: "pinch", distance: pinchDistance(), start: orbit.distance };
    return;
  }
  if (pointers.size > 2) return;
  const start = { startX: event.clientX, startY: event.clientY, lastX: event.clientX, lastY: event.clientY };
  if (event.button === MOUSE.middle) {
    session.drag = { type: "pan", ...start };
    return;
  }
  if (looksAround(event) || (event.pointerType === "touch" && isNavigationTool(editor.tool))) {
    session.drag = { type: "look", button: event.button, moved: false, ...start };
    return;
  }
  if (event.button !== MOUSE.left) return;
  const { tool } = editor;
  if (tool === "image") return showToast("Move the screenshot in the 2D map");
  if (tool === "num" || tool === "text") return showToast("Room numbers and labels are placed in the 2D map");
  const at = cellAtPointer(event.clientX, event.clientY);
  if (at) startEdit(at);
}

function onPointerMove(event) {
  const { drag } = session;
  if (pointers.has(event.pointerId)) pointers.set(event.pointerId, [event.clientX, event.clientY]);
  if (drag?.type === "pinch") {
    if (pointers.size === 2) setOrbitDistance((drag.start * drag.distance) / pinchDistance());
    return;
  }
  const dx = event.clientX - (drag?.lastX ?? event.clientX);
  const dy = event.clientY - (drag?.lastY ?? event.clientY);
  if (drag) {
    drag.lastX = event.clientX;
    drag.lastY = event.clientY;
  }
  if (drag?.type === "look") {
    if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > CLICK_SLOP) drag.moved = true;
    turnView(dx, dy);
    return;
  }
  if (drag?.type === "pan") {
    panView(dx, dy);
    return;
  }
  const at = cellAtPointer(event.clientX, event.clientY);
  if (drag?.type === "paint" && at && (at.x !== drag.last.x || at.y !== drag.last.y)) {
    for (const [x, y] of lineCells(drag.last, at)) drag.apply({ x, y });
    drag.last = at;
    session.dirty = true;
  }
  if (drag?.type === "shape" && at) drag.to = at;
  setHover(at);
  if (drag?.type === "shape") updateOverlay();
}

function onPointerUp(event) {
  pointers.delete(event.pointerId);
  const finished = session.drag;
  if (!finished) return;
  if (finished.type === "pinch") {
    session.drag = pointers.size ? { type: "idle" } : null;
    return;
  }
  session.drag = null;
  if (finished.type === "look" && !finished.moved && finished.button === MOUSE.right) {
    const at = cellAtPointer(event.clientX, event.clientY);
    if (at) {
      finishAutoBuild();
      removeObjectAt(at);
    }
  } else if (finished.type === "shape") {
    paintCells(editor.map, shapeCells(finished.from, finished.to), editor.terrain);
    emit("map");
  } else if (finished.type === "paint") emit("map");
  updateOverlay();
}

function onWheel(event) {
  event.preventDefault();
  if (isWalking()) return;
  setOrbitDistance(orbit.distance * Math.exp(event.deltaY * 0.0012));
}

function onKey(event, down) {
  if (!session.active) return;
  const key = event.key.toLowerCase();
  if (!down) {
    keys.delete(key);
    return;
  }
  const typing = event.target.matches?.("input,textarea,select");
  if (isDialogOpen() || typing || event.ctrlKey || event.metaKey || event.altKey) return;
  if (MOVE_KEYS[key] || key === "shift") {
    keys.add(key);
    if (key.startsWith("arrow")) event.preventDefault();
  }
}

/** Listens for input on the 3D canvas (and movement keys anywhere while it shows). */
export function initInput3d() {
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  canvas.addEventListener("pointerleave", () => {
    if (!session.drag) setHover(null);
  });
  canvas.addEventListener("contextmenu", (event) => event.preventDefault());
  canvas.addEventListener("wheel", onWheel, { passive: false });
  addEventListener("keydown", (event) => onKey(event, true));
  addEventListener("keyup", (event) => onKey(event, false));
  addEventListener("blur", () => keys.clear());
}
