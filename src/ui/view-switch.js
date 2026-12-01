/**
 * Switches the stage between the 2D map and the 3D view (the 2D | 3D switch on the stage). The 3D code (and three.js) is only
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
  for (const button of viewButtons()) {
    const active = (button.dataset.view === "3d") === on;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  }
}

const viewButtons = () => byId("view-switch").querySelectorAll("button");

export async function show3d() {
  if (showing3d) return;
  const button = byId("view-switch").querySelector('[data-view="3d"]');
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
  for (const button of viewButtons()) {
    button.onclick = () => (button.dataset.view === "3d" ? show3d() : show2d());
  }
}
