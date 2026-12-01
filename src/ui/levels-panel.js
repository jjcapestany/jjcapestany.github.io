/**
 * The Levels panel (switch, add and delete 5 ft levels) and the room height, indoors/outdoors and
 * below-the-bottom settings (in the Map settings dialog). See src/map/levels.js for the model.
 */
import { editor } from "../app/state.js";
import { emit } from "../app/events.js";
import {
  levelCount,
  levelLabel,
  floorSquares,
  openSquares,
  switchLevel,
  addLevel,
  removeLevel,
  maxLevelsFor,
  belowOf,
} from "../map/levels.js";
import { byId, createElement, showToast, setActiveButtons } from "./dom.js";
import { openDialog, closeDialog, dialogButtons } from "./dialogs.js";
import { finishAutoBuild } from "./autobuild-panel.js";
import { openMapSettings } from "./map-settings.js";
import { applyEdit } from "./map-edits.js";

/** The toast after choosing what is below the bottom level. */
const BELOW_MESSAGES = {
  rock: "Solid ground below the bottom level",
  sky: "Empty sky below the bottom level",
  water: "Water far below the bottom level",
  lava: "Lava far below the bottom level",
};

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
        ? "Already at the top. Add a level to go higher."
        : "Already at the bottom. Add a level below to go deeper.",
    );
    return;
  }
  goToLevel(target);
  showToast(`Level ${levelLabel(editor.map)}`);
}

/** Applies a change to the map as one undo step, then shows `message` if it changed anything. */
function edit(change, message) {
  const changed = applyEdit(change);
  if (changed && message) showToast(message);
  return changed;
}

function add(below) {
  if (levelCount(editor.map) >= maxLevelsFor(editor.map)) {
    showToast(`This map can have at most ${maxLevelsFor(editor.map)} levels`);
    return;
  }
  if (edit((map) => addLevel(map, below)))
    showToast(
      below
        ? `Added level ${levelLabel(editor.map)} (solid rock)`
        : `Added level ${levelLabel(editor.map)} (open air)`,
    );
}

function remove() {
  const { map } = editor;
  if (levelCount(map) < 2) return;
  const label = levelLabel(map);
  const doRemove = () => {
    closeDialog();
    edit((m) => removeLevel(m), `Deleted level ${label}. Levels above moved down 5 ft.`);
  };
  if (!floorSquares(map, map.level)) return doRemove();
  openDialog((box) =>
    box.append(
      createElement("h3", { textContent: `Delete level ${label}?` }),
      createElement("p", {
        className: "hint",
        textContent:
          "Its floors and objects will be removed, and the levels above move down 5 ft. You can undo this.",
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
  const below = belowOf(map);
  setActiveButtons(byId("map-below"), (button) => button.dataset.below === below);

  const over = below === "rock" ? "" : `, over ${below}`;
  byId("level-settings-link").textContent = `Rooms ${map.roomHeight * 5} ft tall, ${map.top}${over}`;
}

export function initLevelsPanel() {
  byId("level-add-above").onclick = () => add(false);
  byId("level-add-below").onclick = () => add(true);
  byId("level-delete").onclick = remove;
  byId("level-settings-link").onclick = openMapSettings;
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
          top === "indoors" ? "Top level has a ceiling" : "Top level is open to the sky",
        );
    };
  }
  for (const button of byId("map-below").children) {
    button.onclick = () => {
      const below = button.dataset.below;
      if (below !== belowOf(editor.map))
        edit((map) => {
          map.below = below;
          return true;
        }, BELOW_MESSAGES[below]);
    };
  }
}
