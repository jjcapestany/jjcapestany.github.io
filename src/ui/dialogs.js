/** A single modal dialog, filled in by whoever opens it. */
import { MAX_LABEL_LENGTH } from "../constants.js";
import { TEXT_LABEL } from "../data/objects.js";
import { editor } from "../app/state.js";
import { emit } from "../app/events.js";
import { recordUndo } from "../app/history.js";
import { cellKey } from "../map/squares.js";
import { objectsAt } from "../map/editing.js";
import { byId, createElement } from "./dom.js";

const overlay = byId("dialog-overlay");
const dialog = byId("dialog");

/** True while any dialog (this one or Map settings) is open. */
export const isDialogOpen = () => Boolean(document.querySelector(".overlay:not([hidden])"));

/** Opens the dialog; `build(dialogElement)` adds its contents. Focuses the first field or button. */
export function openDialog(build) {
  dialog.textContent = "";
  build(dialog);
  overlay.hidden = false;
  dialog.querySelector("input,textarea,button")?.focus();
}

export function closeDialog() {
  overlay.hidden = true;
  dialog.textContent = "";
}

/** Escape: closes this dialog if open (it sits on top), else any other open one. */
export function closeTopDialog() {
  if (!overlay.hidden) return closeDialog();
  for (const other of document.querySelectorAll(".overlay:not([hidden])")) other.hidden = true;
}

export const dialogButtons = (buttons) => createElement("div", { className: "row end" }, buttons);

/** Asks for a map label at a square; an empty label removes it. */
export function showLabelDialog(at) {
  const obj = objectsAt(editor.map, at);
  const key = cellKey(at.x, at.y);
  const existing = obj[key]?.t === TEXT_LABEL ? obj[key].text : "";

  const setLabel = (text) => {
    recordUndo();
    if (text) obj[key] = { t: TEXT_LABEL, text };
    else delete obj[key];
    closeDialog();
    emit("map");
  };

  openDialog((box) => {
    const input = createElement("input", {
      value: existing,
      placeholder: "e.g. Boss: the Ash Lord",
      maxLength: MAX_LABEL_LENGTH,
    });
    const place = () => setLabel(input.value.trim());
    input.onkeydown = (event) => {
      if (event.key === "Enter") place();
    };
    box.append(
      createElement("h3", { textContent: "Map label" }),
      input,
      dialogButtons([
        existing ? createElement("button", { textContent: "Remove", onclick: () => setLabel("") }) : "",
        createElement("button", { textContent: "Cancel", onclick: closeDialog }),
        createElement("button", { className: "primary", textContent: "Place label", onclick: place }),
      ]),
    );
  });
}

export function initDialogs() {
  overlay.addEventListener("pointerdown", (event) => {
    if (event.target === overlay) closeDialog();
  });
}
