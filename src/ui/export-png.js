/**
 * Export PNG. When floors sit on more than one level it asks which picture to make:
 *   Whole map        every level from above, all floors equally bright (wholeMapView)
 *   Only this level  the editor's view: this level, neighbouring levels darkened, its floors outlined
 * The PNG is what goes into a VTT, so heights must read from the image alone (cliff lines do that).
 */
import { CELL, EXPORT_PADDING } from "../constants.js";
import { editor } from "../app/state.js";
import { mapFileName } from "../map/model.js";
import { levelLabel, floorSquares, levelCount } from "../map/levels.js";
import { levelView, wholeMapView } from "../map/level-view.js";
import { renderMap, styleOf } from "../render/map-renderer.js";
import { createElement, showToast } from "./dom.js";
import { openDialog, closeDialog, dialogButtons } from "./dialogs.js";
import { offerFile } from "./downloads.js";

/** Largest exported image side in pixels; exports are up to 2x the editor scale below that. */
const MAX_EXPORT_SIDE = 8000;
const MAX_EXPORT_SCALE = 2;

/** Last export choice this session: "whole" map (every level) or "level" (this level, neighbours darker). */
let exportScope = "whole";

/** Export PNG: asks whole map or this level only when floors sit on more than one level. */
export function exportPng() {
  const { map } = editor;
  let floors = 0;
  for (let z = 0; z < levelCount(map); z++) floors += floorSquares(map, z) > 0;
  if (floors < 2) {
    renderPng("whole", false);
    return;
  }
  openDialog((box) => {
    const option = (value, label, note) => {
      const input = createElement("input", { type: "radio", name: "export-scope", value });
      input.checked = value === exportScope;
      return createElement("label", { className: "choice" }, [
        input,
        createElement("span", {}, [
          createElement("b", { textContent: label }),
          createElement("small", { textContent: note }),
        ]),
      ]);
    };
    const go = () => {
      exportScope = box.querySelector('input[name="export-scope"]:checked')?.value || "whole";
      closeDialog();
      renderPng(exportScope, true);
    };
    box.append(
      createElement("h3", { textContent: "Export PNG" }),
      option(
        "whole",
        "Whole map",
        "Every level from above: this level's floors, and the highest floor everywhere else.",
      ),
      option(
        "level",
        `Only this level (${levelLabel(map)})`,
        "As the editor shows it: this level, with the floors just above and below it darker.",
      ),
      dialogButtons([
        createElement("button", { textContent: "Cancel", onclick: closeDialog }),
        createElement("button", {
          className: "primary",
          id: "export-go",
          textContent: "Export",
          onclick: go,
        }),
      ]),
    );
    box.querySelector("#export-go").focus();
  });
}

function renderPng(scope, multiLevel) {
  const { map } = editor;
  const width = map.w * CELL + EXPORT_PADDING * 2;
  const height = map.h * CELL + EXPORT_PADDING * 2;
  const scale = Math.min(MAX_EXPORT_SCALE, MAX_EXPORT_SIDE / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  // Whole map: every level from above, all floors equally bright. This level: the editor's view,
  // with floors on the neighbouring levels darkened and a yellow outline around its own. Cliff lines show the height changes in both.
  const level = scope === "level";
  renderMap(canvas.getContext("2d"), level ? levelView(map) : wholeMapView(map), {
    shade: level,
    outline: level,
    width: canvas.width,
    height: canvas.height,
    scale,
    view: { x: EXPORT_PADDING, y: EXPORT_PADDING, z: 1 },
    background: styleOf(map).rock,
  });
  canvas.toBlob((blob) => {
    // When floors sit on more than one level, each export is one level: name the file after it.
    const label = levelLabel(map).replace("−", "minus ").replace("+", "plus ");
    const level = multiLevel ? ` - level ${label}${scope === "level" ? " only" : ""}` : "";
    if (blob) offerFile(`${mapFileName(map)}${level}.png`, blob, true);
    else showToast("Could not make the image");
  }, "image/png");
}
