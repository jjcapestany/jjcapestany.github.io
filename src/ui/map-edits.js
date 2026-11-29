/**
 * Undoable changes to the whole map from the panels and dialogs. Each one first keeps any auto-build
 * result (a manual edit ends the session), records one undo step, and emits "map".
 * Tool edits on squares (pointer.js, src/view3d/input3d.js) record their own steps per stroke.
 */
import { editor } from "../app/state.js";
import { emit } from "../app/events.js";
import { recordUndo, dropLastUndo, snapshot } from "../app/history.js";
import { finishAutoBuild } from "./autobuild-panel.js";
import { fitView } from "./canvas-view.js";

/**
 * Applies `change(map)` to the current map as one undo step. When it returns a falsy value the map
 * didn't change: the undo step is dropped and nothing is redrawn. Returns that value.
 */
export function applyEdit(change) {
  finishAutoBuild();
  const before = snapshot();
  recordUndo(before);
  const result = change(editor.map);
  if (!result) {
    dropLastUndo(before);
    return result;
  }
  emit("map");
  return result;
}

/** Replaces the whole map (New, Open, a template, a resize) as one undo step, and fits it in view. */
export function replaceMap(map) {
  finishAutoBuild();
  recordUndo();
  editor.map = map;
  emit("map");
  fitView();
}

/**
 * Wires a text field that edits map text (the title, room notes): `apply(text)` on every keystroke,
 * autosaved with `saveSoon` without a full redraw, and one undo step per edit (snapshot on focus,
 * recorded once the change is committed).
 */
export function bindUndoableText(field, apply, saveSoon) {
  let before = null;
  field.onfocus = () => {
    before = snapshot();
  };
  field.oninput = () => {
    apply(field.value);
    saveSoon();
  };
  field.onchange = () => {
    if (before) recordUndo(before);
    before = null;
  };
}
