/**
 * Switches the stage between the 2D map and the 3D view. The 3D code (and three.js) is only
 * downloaded the first time the 3D view is opened.
 */
import { editor } from "../app/state.js";
import { byId, showToast } from "./dom.js";
import { requestRedraw } from "./canvas-view.js";
import { updateStatus } from "./status-bar.js";

let viewer = null;
let showing3d = false;

async function loadViewer() {
  if (!viewer) viewer = await import("../view3d/viewer.js");
  return viewer;
}

function setShowing(on) {
  showing3d = on;
  byId("view3d").hidden = !on;
  byId("stage").classList.toggle("is-3d", on);
  const button = byId("toggle-3d");
  button.textContent = on ? "2D map" : "3D view";
  button.classList.toggle("active", on);
}

export async function show3d() {
  const button = byId("toggle-3d");
  button.disabled = true;
  try {
    const module = await loadViewer();
    setShowing(true);
    module.show3d();
  } catch (error) {
    console.error(error);
    setShowing(false);
    showToast("Couldn't open the 3D view (it needs WebGL)");
  } finally {
    button.disabled = false;
  }
}

export function show2d() {
  if (!showing3d) return;
  viewer?.hide3d();
  setShowing(false);
  editor.hover = null;
  requestRedraw();
  updateStatus();
}

export const isShowing3d = () => showing3d;

export function initViewSwitch() {
  byId("toggle-3d").onclick = () => (showing3d ? show2d() : show3d());
  byId("view3d-exit").onclick = show2d;
}
