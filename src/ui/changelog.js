/** The Patch notes button at the bottom of the tool rail and its dialog (src/data/changelog.js). */
import { CHANGELOG } from "../data/changelog.js";
import { loadSeenVersion, saveSeenVersion } from "../app/storage.js";
import { byId, createElement } from "./dom.js";
import { openDialog, closeDialog, dialogButtons } from "./dialogs.js";

const ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 12h7M9 16h7"/></svg>';

const latest = () => CHANGELOG[0]?.version || "";

function formatDate(iso) {
  const date = new Date(`${iso}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

const list = (items) =>
  createElement(
    "ul",
    {},
    items.map((text) => createElement("li", { textContent: text })),
  );

function entryElement(entry) {
  const heading = [`Version ${entry.version}`, entry.date && formatDate(entry.date)]
    .filter(Boolean)
    .join(" · ");
  const parts = [createElement("h4", { textContent: heading })];
  if (entry.title) parts.push(createElement("p", { className: "changelog-title", textContent: entry.title }));
  const plain = [];
  const flush = () => plain.length && parts.push(list(plain.splice(0)));
  for (const note of entry.notes || []) {
    if (typeof note === "string") plain.push(note);
    else {
      flush();
      parts.push(createElement("p", { className: "changelog-heading", textContent: note.heading }));
      parts.push(list(note.items || []));
    }
  }
  flush();
  return createElement("article", { className: "changelog-entry" }, parts);
}

function openChangelog() {
  saveSeenVersion(latest());
  syncButton();
  openDialog((box) => {
    const entries = CHANGELOG.length
      ? CHANGELOG.map(entryElement)
      : [createElement("p", { className: "hint", textContent: "No patch notes yet." })];
    box.append(
      createElement("h3", { textContent: "Patch notes" }),
      createElement("div", { className: "changelog" }, entries),
      dialogButtons([createElement("button", { textContent: "Close", onclick: closeDialog })]),
    );
  });
}

/** Shows the current version on the button, with a dot until its notes have been opened. */
function syncButton() {
  const button = byId("patch-notes");
  const version = latest();
  button.querySelector(".version").textContent = version ? `v${version}` : "";
  button.classList.toggle("unread", Boolean(version) && loadSeenVersion() !== version);
}

export function initChangelog() {
  const button = createElement("button", {
    id: "patch-notes",
    className: "patch-notes",
    title: "Patch notes",
    onclick: openChangelog,
  });
  button.innerHTML = `${ICON}<span class="version"></span><span class="visually-hidden">Patch notes</span>`;
  byId("tools").append(button);
  syncButton();
}
