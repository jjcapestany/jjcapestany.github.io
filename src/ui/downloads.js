/**
 * Offering a file to the user, the best way available: claude.ai's `downloads` capability when the
 * page runs as a claude.ai artifact, else a normal browser download, else a dialog showing the image
 * or text so it can be saved by hand.
 */
import { createElement, showToast } from "./dom.js";
import { openDialog, closeDialog, dialogButtons } from "./dialogs.js";

/** How long a download link's object URL is kept before it is freed. */
const REVOKE_AFTER_MS = 30000;

/** claude.ai's download capability when the page runs as a claude.ai artifact, otherwise null. */
let artifactDownloads = null;

/** Looks for claude.ai's download capability (call once at startup). */
export async function connectArtifactDownloads() {
  try {
    if (window.claude?.use) artifactDownloads = await window.claude.use("downloads");
  } catch {
    artifactDownloads = null;
  }
}

/** Returns true if handled (saved, cancelled or busy), false to fall back to a normal download. */
async function saveViaArtifact(fileName, data) {
  if (!artifactDownloads) return false;
  try {
    await artifactDownloads.save({ filename: fileName, data });
    showToast(`Saved ${fileName}`);
    return true;
  } catch (error) {
    if (error?.code === "declined") {
      showToast("Save cancelled");
      return true;
    }
    if (error?.code === "rate_limited") {
      showToast("A save is already waiting. Try again in a moment.");
      return true;
    }
    return false;
  }
}

function downloadBlob(fileName, blob) {
  const url = URL.createObjectURL(blob);
  const link = createElement("a", { href: url, download: fileName });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_AFTER_MS);
}

/** Last resort when downloads are blocked: show the image or JSON so the user can save it by hand. */
function showManualSave(data, isImage) {
  if (isImage) {
    const url = URL.createObjectURL(data);
    openDialog((box) =>
      box.append(
        createElement("h3", { textContent: "Your map" }),
        createElement("p", {
          className: "hint",
          textContent: "Right-click or long-press the image to save it.",
        }),
        createElement("img", { src: url, alt: "Exported map" }),
        dialogButtons([createElement("button", { textContent: "Close", onclick: closeDialog })]),
      ),
    );
    return;
  }
  openDialog((box) => {
    const text = createElement("textarea", { rows: 8, value: data, readOnly: true });
    const copy = async () => {
      try {
        await navigator.clipboard.writeText(data);
        showToast("Copied");
      } catch {
        text.select();
        showToast("Press Ctrl+C to copy");
      }
    };
    box.append(
      createElement("h3", { textContent: "Map file" }),
      createElement("p", {
        className: "hint",
        textContent: "Copy this text into a .json file to keep your map. Open loads it back.",
      }),
      text,
      dialogButtons([
        createElement("button", { textContent: "Copy", onclick: copy }),
        createElement("button", { textContent: "Close", onclick: closeDialog }),
      ]),
    );
  });
}

/** Saves `data` (a string or Blob) as `fileName` the best way available (resolves once offered). */
export async function offerFile(fileName, data, isImage) {
  if (await saveViaArtifact(fileName, data)) return;
  try {
    const blob = data instanceof Blob ? data : new Blob([data], { type: "application/json" });
    downloadBlob(fileName, blob);
    showToast(`Saved ${fileName}`);
  } catch {
    showManualSave(data, isImage);
  }
}
