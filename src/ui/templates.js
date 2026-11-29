/** The Templates button: pick a ready-made map (src/data/templates.js) to start from. */
import { TEMPLATES } from "../data/templates.js";
import { editor } from "../app/state.js";
import { emit } from "../app/events.js";
import { recordUndo } from "../app/history.js";
import { readMapFile } from "../map/map-file.js";
import { wholeMapView, levelCount } from "../map/levels.js";
import { renderMap, styleOf } from "../render/map-renderer.js";
import { CELL } from "../constants.js";
import { byId, createElement, showToast } from "./dom.js";
import { openDialog, closeDialog, dialogButtons } from "./dialogs.js";
import { fitView } from "./canvas-view.js";
import { finishAutoBuild } from "./autobuild-panel.js";
import { askBeforeReplacing } from "./map-controls.js";

const THUMB = { width: 168, height: 120 };

/** Loads a template as a fresh map; null if it can't be loaded. */
async function loadTemplate(template) {
  try {
    return readMapFile((await template.load()).default);
  } catch {
    return null;
  }
}

/** A small picture of the whole map, every level seen from above. */
function thumbnail(map) {
  const canvas = createElement("canvas", { className: "template-thumb" });
  const ratio = window.devicePixelRatio || 1;
  canvas.width = THUMB.width * ratio;
  canvas.height = THUMB.height * ratio;
  const scale = Math.min(canvas.width / (map.w * CELL), canvas.height / (map.h * CELL));
  const offset = (size, squares) => (size / scale - squares * CELL) / 2;
  renderMap(canvas.getContext("2d"), wholeMapView(map), {
    width: canvas.width,
    height: canvas.height,
    scale,
    view: { x: offset(canvas.width, map.w), y: offset(canvas.height, map.h), z: 1 },
    background: styleOf(map).rock,
    shade: false,
  });
  return canvas;
}

function useTemplate(template) {
  closeDialog();
  askBeforeReplacing(`Start from "${template.name}"?`, async () => {
    // A fresh copy each time, so picking the same template again starts over.
    const map = await loadTemplate(template);
    if (!map) {
      showToast("That template could not be loaded");
      return;
    }
    finishAutoBuild();
    recordUndo();
    editor.map = map;
    emit("map");
    fitView();
    showToast(`Opened the ${template.name} template. Undo brings the old map back.`);
  });
}

async function openTemplates() {
  const maps = await Promise.all(TEMPLATES.map(loadTemplate));
  openDialog((box) => {
    const list = createElement("div", { className: "template-list" });
    TEMPLATES.forEach((template, i) => {
      const map = maps[i];
      if (!map) return;
      const levels = levelCount(map);
      list.append(
        createElement("button", { className: "template", onclick: () => useTemplate(template) }, [
          thumbnail(map),
          createElement("span", {}, [
            createElement("b", { textContent: template.name }),
            createElement("small", {
              textContent: `${map.w}×${map.h} squares, ${levels} level${levels > 1 ? "s" : ""}`,
            }),
            createElement("small", { textContent: template.description }),
          ]),
        ]),
      );
    });
    if (!list.childElementCount)
      list.append(createElement("p", { textContent: "No templates could be loaded." }));
    box.append(
      createElement("h3", { textContent: "Templates" }),
      createElement("p", {
        className: "hint",
        textContent: "Start from a ready-made map and make it your own.",
      }),
      list,
      dialogButtons([createElement("button", { textContent: "Cancel", onclick: closeDialog })]),
    );
  });
}

export function initTemplates() {
  byId("open-template").onclick = openTemplates;
}
