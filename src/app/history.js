/** Undo/redo as serialized map snapshots. */
import { editor } from "./state.js";
import { emit } from "./events.js";
import { serializeMap, deserializeMap } from "../map/model.js";

const MAX_STEPS = 100;
const past = [];
let future = [];

export const snapshot = () => serializeMap(editor.map);

/** Records the current map (or a snapshot taken earlier) as an undo step. Call before changing the map. */
export function recordUndo(earlierSnapshot = snapshot()) {
  past.push(earlierSnapshot);
  if (past.length > MAX_STEPS) past.shift();
  future = [];
  emit("history");
}

/** Drops the last undo step if it is `expected` (used when an action turns out to change nothing). */
export function dropLastUndo(expected) {
  if (expected === undefined || past[past.length - 1] === expected) {
    past.pop();
    emit("history");
  }
}

export function undo() {
  if (!past.length) return;
  future.push(snapshot());
  editor.map = deserializeMap(past.pop());
  emit("history");
  emit("map");
}

export function redo() {
  if (!future.length) return;
  past.push(snapshot());
  editor.map = deserializeMap(future.pop());
  emit("history");
  emit("map");
}

export const canUndo = () => past.length > 0;
export const canRedo = () => future.length > 0;
