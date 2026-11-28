/** The room key: one notes box per room number placed on the map. */
import { editor } from "../app/state.js";
import { recordUndo, snapshot } from "../app/history.js";
import { roomNumbers } from "../map/editing.js";
import { byId, createElement } from "./dom.js";

/** `saveSoon` autosaves without a full redraw while the user types. */
export function renderRoomKey(saveSoon) {
  const container = byId("room-key");
  container.textContent = "";
  const { map } = editor;
  if (map.sample) {
    container.append(
      createElement("p", {
        className: "hint",
        textContent: "This is a sample map. Press New to start your own.",
      }),
    );
  }
  const numbers = roomNumbers(map);
  if (!numbers.length) {
    container.append(
      createElement("p", {
        className: "hint",
        textContent: "Tag rooms with the Room number tool (N), then write what happens in each one here.",
      }),
    );
    return;
  }

  for (const number of numbers) {
    // One undo step per edit session: snapshot on focus, record it once the text is committed.
    let before = null;
    const notes = createElement("textarea", {
      rows: 2,
      value: map.notes[number] || "",
      placeholder: `What's in room ${number}?`,
    });
    notes.setAttribute("aria-label", `Room ${number} notes`);
    notes.onfocus = () => {
      before = snapshot();
    };
    notes.oninput = () => {
      editor.map.notes[number] = notes.value;
      saveSoon();
    };
    notes.onchange = () => {
      if (before) recordUndo(before);
      before = null;
    };
    container.append(
      createElement("div", { className: "key-row" }, [
        createElement("span", { className: "room-badge", textContent: number }),
        notes,
      ]),
    );
  }
}
