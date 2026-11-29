/**
 * The Levels panel (switch, add and delete 5 ft levels; room height; indoors/outdoors) and the
 * Height tool controls. See src/map/levels.js for the model.
 */
import { editor } from "../app/state.js";
import { emit } from "../app/events.js";
import { recordUndo, dropLastUndo, snapshot } from "../app/history.js";
import {
  levelCount,
  levelLabel,
  floorSquares,
  openSquares,
  switchLevel,
  addLevel,
  removeLevel,
  maxLevelsFor,
  formatRise,
} from "../map/levels.js";
import { byId, createElement, showToast, setActiveButtons } from "./dom.js";
import { openDialog, closeDialog, dialogButtons } from "./dialogs.js";
import { finishAutoBuild } from "./autobuild-panel.js";
import { setTool } from "./tools.js";

/** Switches to level z (not an undo step: undo brings you back to where an edit was made). */
export function goToLevel(z) {
  finishAutoBuild();
  if (switchLevel(editor.map, z)) emit("map");
}

/** Goes one level up (+1) or down (-1). */
export function stepLevel(direction) {
  const target = editor.map.level + direction;
  if (target < 0 || target >= levelCount(editor.map)) {
    showToast(
      direction > 0
        ? "Top level. Add one on top to go higher."
        : "Bottom level. Add one below to dig deeper.",
    );
    return;
  }
  goToLevel(target);
  showToast(`Level ${levelLabel(editor.map)}`);
}

/** Applies a change to the map as one undo step. */
function edit(change, message) {
  finishAutoBuild();
  const before = snapshot();
  recordUndo(before);
  if (!change(editor.map)) {
    dropLastUndo(before);
    return false;
  }
  emit("map");
  if (message) showToast(message);
  return true;
}

function add(below) {
  if (levelCount(editor.map) >= maxLevelsFor(editor.map)) {
    showToast(`This map can have up to ${maxLevelsFor(editor.map)} levels`);
    return;
  }
  if (edit((map) => addLevel(map, below)))
    showToast(`Added level ${levelLabel(editor.map)}. It starts as solid rock.`);
}

function remove() {
  const { map } = editor;
  if (levelCount(map) < 2) return;
  const label = levelLabel(map);
  const doRemove = () => {
    closeDialog();
    edit(
      (m) => removeLevel(m),
      `Deleted level ${label}. Everything above dropped 5 ft. Undo brings it back.`,
    );
  };
  if (!floorSquares(map, map.level)) return doRemove();
  openDialog((box) =>
    box.append(
      createElement("h3", { textContent: `Delete level ${label}?` }),
      createElement("p", {
        className: "hint",
        textContent: "Its floors and objects go, and every level above drops 5 ft. Undo brings it back.",
      }),
      dialogButtons([
        createElement("button", { textContent: "Cancel", onclick: closeDialog }),
        createElement("button", { className: "primary", textContent: "Delete level", onclick: doRemove }),
      ]),
    ),
  );
}

/** Rebuilds the level list (top first) and highlights the settings. */
export function syncLevelControls() {
  const { map } = editor;
  const count = levelCount(map);
  const list = byId("level-list");
  list.textContent = "";
  for (let z = count - 1; z >= 0; z--) {
    const squares = openSquares(map, z);
    const button = createElement(
      "button",
      {
        className: z === map.level ? "active" : "",
        onclick: () => goToLevel(z),
        title: `${squares} square${squares === 1 ? "" : "s"} that aren't rock`,
      },
      [
        createElement("span", { textContent: levelLabel(map, z) }),
        createElement("small", { textContent: String(squares) }),
      ],
    );
    button.setAttribute("aria-pressed", String(z === map.level));
    list.append(button);
  }
  const full = count >= maxLevelsFor(map);
  byId("level-add-above").disabled = full;
  byId("level-add-below").disabled = full;
  byId("level-delete").disabled = count < 2;
  setActiveButtons(byId("room-height"), (button) => Number(button.dataset.height) === map.roomHeight);
  setActiveButtons(byId("map-top"), (button) => button.dataset.top === map.top);

  const { heightRise: rise, heightMode: mode } = editor;
  setActiveButtons(byId("height-rise"), (button) => Number(button.dataset.rise) === rise);
  setActiveButtons(byId("height-mode"), (button) => button.dataset.mode === mode);
  const target = rise ? `${formatRise(rise)} from this level` : "this level";
  const action = mode === "paint" ? "Paint floors to move them" : "Click an area to move it";
  byId("height-info").textContent =
    `Height tool (V). ${action} to ${target}. Put Stairs or a Ramp next to a 5 ft step to climb it.`;
  // The one live warning stays visible; the rest is behind the "i".
  const hint = byId("height-hint");
  hint.hidden = rise < map.roomHeight;
  hint.textContent = "Above the room height: moved floors here will show as wall.";
}

function useHeightTool() {
  if (editor.tool === "elev") emit("tool");
  else setTool("elev");
}

export function initLevelsPanel() {
  byId("level-add-above").onclick = () => add(false);
  byId("level-add-below").onclick = () => add(true);
  byId("level-delete").onclick = remove;
  for (const button of byId("room-height").children) {
    button.onclick = () => {
      const height = Number(button.dataset.height);
      if (height !== editor.map.roomHeight)
        edit(
          (map) => {
            map.roomHeight = height;
            return true;
          },
          `New rooms are ${height * 5} ft tall`,
        );
    };
  }
  for (const button of byId("map-top").children) {
    button.onclick = () => {
      const top = button.dataset.top;
      if (top !== editor.map.top)
        edit(
          (map) => {
            map.top = top;
            return true;
          },
          top === "indoors" ? "A ceiling closes the top level" : "The top level is open to the sky",
        );
    };
  }
  for (const button of byId("height-rise").children) {
    button.onclick = () => {
      editor.heightRise = Number(button.dataset.rise);
      useHeightTool();
    };
  }
  for (const button of byId("height-mode").children) {
    button.onclick = () => {
      editor.heightMode = button.dataset.mode;
      useHeightTool();
    };
  }
}
