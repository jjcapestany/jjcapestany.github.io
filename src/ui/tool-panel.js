/**
 * The panel's tool options: a heading and one-line hint for the active tool, then only the controls
 * that tool uses (brush size, terrain, Height tool settings, objects, the room key).
 * Groups in #tool-options list their tools in `data-tools`.
 */
import { editor } from "../app/state.js";
import { emit } from "../app/events.js";
import { byId, setActiveButtons } from "./dom.js";
import { TOOLS, usesBrush } from "./tools.js";

const TITLES = {
  paint: "Paint terrain",
  rect: "Draw rooms",
  line: "Draw corridors",
  fill: "Fill an area",
  erase: "Erase",
  elev: "Height",
  stamp: "Objects",
  num: "Room numbers",
  text: "Labels",
  pan: "Pan",
  image: "Move screenshot",
};

const HINTS = {
  paint: "Drag to paint. Floor painted on rock carves out a room.",
  rect: "Drag to draw a rectangle of terrain.",
  line: "Drag to draw an L-shaped corridor, as wide as the brush.",
  fill: "Click to fill an area of matching terrain.",
  erase: "Drag to turn squares back into rock.",
  stamp: "Click to place. Click again to rotate, right-click to remove.",
  num: "Click to number a room, click again to remove. Notes go below.",
  text: "Click to add or edit a label.",
  pan: "Drag to move the map. Hold Space to pan with any tool. Scroll to zoom.",
  image: "Drag to line the screenshot up with the grid.",
};

/** Tools that Tidy edges sits next to: the ones that shape walls. */
const SHAPING_TOOLS = ["paint", "rect", "line", "fill", "erase"];

function heightHint() {
  const { heightRise: rise, heightMode: mode } = editor;
  const [what, it] = mode === "paint" ? ["Paint floors", "them"] : ["Click an area", "it"];
  const how =
    rise > 0
      ? `raise ${it} ${rise * 5} ft`
      : rise < 0
        ? `lower ${it} ${-rise * 5} ft`
        : `put ${it} back on this level`;
  return `${what} to ${how}. Use stairs or a ramp to climb a 5 ft step.`;
}

/** Shows the active tool's heading, hint and controls. */
export function syncToolPanel() {
  const { tool, map } = editor;
  const [, label, key] = TOOLS.find(([id]) => id === tool);
  byId("tool-title").textContent = TITLES[tool] || label;
  byId("tool-key").textContent = key;
  byId("tool-hint").textContent = tool === "elev" ? heightHint() : HINTS[tool] || "";

  const brush = usesBrush();
  const tidy = SHAPING_TOOLS.includes(tool);
  byId("brush-group").hidden = !brush;
  byId("tidy-edges").hidden = !tidy;
  byId("brush-row").hidden = !brush && !tidy;
  for (const group of byId("tool-options").querySelectorAll("[data-tools]")) {
    group.hidden = !group.dataset.tools.split(" ").includes(tool);
  }

  const { heightRise: rise, heightMode: mode } = editor;
  setActiveButtons(byId("height-rise"), (button) => Number(button.dataset.rise) === rise);
  setActiveButtons(byId("height-mode"), (button) => button.dataset.mode === mode);
  // The one live warning for the Height tool.
  const hint = byId("height-hint");
  hint.hidden = rise < map.roomHeight;
  hint.textContent = "That's above the room height, so these floors will look like walls.";
}

export function initToolPanel() {
  for (const button of byId("height-rise").children) {
    button.onclick = () => {
      editor.heightRise = Number(button.dataset.rise);
      emit("tool");
    };
  }
  for (const button of byId("height-mode").children) {
    button.onclick = () => {
      editor.heightMode = button.dataset.mode;
      emit("tool");
    };
  }
}
