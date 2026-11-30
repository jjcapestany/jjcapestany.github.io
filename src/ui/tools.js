/** The tool rail: tool definitions, the active tool and brush size. */
import { editor } from "../app/state.js";
import { emit } from "../app/events.js";
import { rectangleCells, corridorCells } from "../map/editing.js";
import { byId, createElement, setActiveButtons } from "./dom.js";

const icon = (paths) => `<svg viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;

/** [id, label, keyboard shortcut, icon] */
export const TOOLS = [
  [
    "paint",
    "Paint",
    "P",
    icon('<path d="M18 3l3 3-9 9-3-3z"/><path d="M9 12c-3 0-4 2-4 4s-1 3-2 3c2 2 7 2 8-2"/>'),
  ],
  ["rect", "Room", "R", icon('<rect x="4" y="5" width="16" height="14"/>')],
  ["line", "Corridor", "L", icon('<path d="M4 6h10v12h6"/>')],
  ["fill", "Fill", "F", icon('<path d="M5 11l7-7 7 7-7 7z"/><path d="M20 15c1 2 1 4 0 4s-1-2 0-4"/>')],
  ["erase", "Erase", "E", icon('<path d="M8 20h12"/><path d="M4 14l8-8 6 6-6 6H8z"/>')],
  ["elev", "Height", "V", icon('<path d="M3 20l6-11 4 6 3-4 5 9z"/><path d="M7 13l2 2 2-2"/>')],
  ["stamp", "Object", "O", icon('<rect x="4" y="9" width="16" height="6"/><path d="M2 4v16M22 4v16"/>')],
  ["num", "Room number", "N", icon('<circle cx="12" cy="12" r="9"/><path d="M10.5 8.5l2-1.5v10"/>')],
  ["text", "Label", "T", icon('<path d="M5 6V4h14v2M12 4v16M9 20h6"/>')],
  [
    "pan",
    "Pan",
    "H",
    icon('<path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>'),
  ],
  [
    "image",
    "Move screenshot",
    "I",
    icon(
      '<rect x="3" y="5" width="18" height="14" rx="1"/><path d="M3 16l5-5 4 4 3-3 6 6"/><circle cx="16" cy="9" r="1.5"/>',
    ),
  ],
];

/** Tools that paint the selected terrain (picking a terrain keeps these active). */
export const TERRAIN_TOOLS = ["paint", "rect", "line", "fill"];
/** Tools whose hover outline is brush-sized. */
const BRUSH_TOOLS = ["paint", "erase", "line"];
/** Tools where dragging moves the view or screenshot instead of editing. */
export const isNavigationTool = (tool) => tool === "pan" || tool === "image";

/** True when the active tool paints with the brush size. */
export const usesBrush = () =>
  BRUSH_TOOLS.includes(editor.tool) || (editor.tool === "elev" && editor.heightMode === "paint");

export function hoverSize() {
  return usesBrush() ? editor.brush : 1;
}

/** Squares a room or corridor drag would fill. */
export function shapeCells(from, to) {
  return editor.tool === "rect" ? rectangleCells(from, to) : corridorCells(from, to, editor.brush);
}

export function toolForShortcut(key) {
  const match = TOOLS.find(([, , shortcut]) => shortcut.toLowerCase() === key);
  return match ? match[0] : null;
}

function updateGrabCursor() {
  byId("stage").classList.toggle("grab", isNavigationTool(editor.tool) || editor.spaceHeld);
}

export function setTool(tool) {
  editor.tool = tool;
  setActiveButtons(byId("tools"), (button) => button.dataset.tool === tool);
  updateGrabCursor();
  emit("tool");
}

export function setBrush(size) {
  editor.brush = size;
  setActiveButtons(byId("brush-size"), (button) => Number(button.dataset.size) === size);
  emit("tool");
}

export function setSpaceHeld(held) {
  editor.spaceHeld = held;
  updateGrabCursor();
}

export function initTools() {
  byId("tools").append(
    ...TOOLS.map(([id, label, shortcut, svg]) => {
      const button = createElement("button", { title: `${label} (${shortcut})`, onclick: () => setTool(id) });
      button.dataset.tool = id;
      button.innerHTML = `${svg}<span class="key" aria-hidden="true">${shortcut}</span><span class="visually-hidden">${label}</span>`;
      return button;
    }),
  );
  for (const button of byId("brush-size").children)
    button.onclick = () => setBrush(Number(button.dataset.size));
}
