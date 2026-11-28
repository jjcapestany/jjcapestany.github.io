/** The Elevation panel: level and mode for the Elevation tool, and the map's feet per level. */
import { editor } from "../app/state.js";
import { emit } from "../app/events.js";
import { recordUndo } from "../app/history.js";
import { formatElevation } from "../map/model.js";
import { byId, setActiveButtons } from "./dom.js";
import { setTool } from "./tools.js";

function useElevationTool() {
  if (editor.tool === "elev") emit("tool");
  else setTool("elev");
}

/** Highlights the chosen level and mode and explains what the current level means. */
export function syncElevationControls() {
  const { elevationLevel: level, elevationMode: mode, map } = editor;
  setActiveButtons(byId("elevation-level"), (button) => Number(button.dataset.level) === level);
  setActiveButtons(byId("elevation-mode"), (button) => button.dataset.mode === mode);
  byId("elevation-step").value = map.elevStep;
  const height = level ? formatElevation(map, level) : "ground level";
  const action = mode === "paint" ? "Paint squares to" : "Click an area to set it to";
  byId("elevation-hint").textContent =
    `Elevation tool (V). ${action} ${height}. Cliff edges appear where heights meet; ` +
    "put Stairs or a Ramp next to a cliff to mark a way up (click it to turn it).";
}

export function initElevationPanel() {
  for (const button of byId("elevation-level").children) {
    button.onclick = () => {
      editor.elevationLevel = Number(button.dataset.level);
      useElevationTool();
    };
  }
  for (const button of byId("elevation-mode").children) {
    button.onclick = () => {
      editor.elevationMode = button.dataset.mode;
      useElevationTool();
    };
  }
  byId("elevation-step").onchange = (event) => {
    const step = Number(event.target.value);
    if (step === editor.map.elevStep) return;
    recordUndo();
    editor.map.elevStep = step;
    emit("map");
  };
}
