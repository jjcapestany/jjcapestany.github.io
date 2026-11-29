/**
 * "Build from a screenshot": the auto-build session and its controls.
 *
 * While a session is open, every control change rebuilds the map from the screenshot, starting from
 * the map as it was before the session (`baseSnapshot`). Done keeps the result, Cancel restores the
 * base, and any manual edit keeps the result too (see finishAutoBuild).
 */
import { FLOOR, TERRAINS } from "../data/terrain.js";
import { MAP_STYLE_NAMES } from "../data/map-styles.js";
import { editor, reference } from "../app/state.js";
import { emit } from "../app/events.js";
import { recordUndo, dropLastUndo, snapshot } from "../app/history.js";
import { deserializeMap, parseCellKey, inBounds } from "../map/model.js";
import { clamp } from "../map/grid.js";
import { resizeStoredLevels, carveAbove, refillAbove, isFloorTerrain } from "../map/levels.js";
import { sampleImage, guessSettings, rowsFor } from "../autobuild/image-sampling.js";
import { classify } from "../autobuild/classify.js";
import { pickStyle } from "../autobuild/style-picker.js";
import { byId, createElement, showToast, setActiveButtons } from "./dom.js";
import { fitView } from "./canvas-view.js";
import { setTool } from "./tools.js";
import { onStylePickedByHand } from "./palettes.js";
import {
  loadScreenshot,
  readFileAsDataUrl,
  removeScreenshot,
  saveScreenshotPlacement,
  fitScreenshotToMap,
  syncScreenshotControls,
  showScreenshot,
} from "./screenshot.js";

/** Classifier settings (see ClassifySettings in src/autobuild/classify.js); they carry over between screenshots. */
const settings = {
  mode: "brightness",
  floorSensitivity: 0.8,
  darkSensitivity: 0.62,
  darkTerrain: 3,
  mainAreaOnly: true,
  tint: { enabled: false, blue: 2, green: 16, pink: FLOOR },
  threshold: 128,
  invert: false,
  targetColour: null,
  colourTolerance: 60,
  smooth: true,
  minRegion: 4,
  findLiquids: true,
};

const session = {
  active: false,
  /** Map snapshot from before the session; every rebuild starts from it. */
  baseSnapshot: null,
  /** Drop existing objects on rebuild (the base was the sample map or had none). */
  clearObjects: false,
  columns: 50,
  /** Cached sampleImage() result for the current column count. */
  sample: null,
  pickingColour: false,
  autoStyle: true,
  styleReason: "",
  fileName: "",
};

const baseMap = () => deserializeMap(session.baseSnapshot);

function getSample() {
  const rows = rowsFor(reference.image, session.columns);
  if (!session.sample || session.sample.width !== session.columns || session.sample.height !== rows) {
    session.sample = sampleImage(reference.image, session.columns);
  }
  return session.sample;
}

function rebuild() {
  if (!session.active || !reference.image) return;
  const sample = getSample();
  const cells = classify(sample, settings);
  const map = baseMap();
  let style = editor.map.style;
  if (session.autoStyle) {
    const pick = pickStyle({
      cells,
      fileName: session.fileName,
      title: editor.map.title,
      fallback: map.style,
    });
    style = pick.style;
    session.styleReason = pick.reason;
  }
  const oldSize = [map.w, map.h];
  Object.assign(map, {
    w: sample.width,
    h: sample.height,
    cells,
    style,
    title: editor.map.title,
  });
  resizeStoredLevels(map, ...oldSize);
  // The screenshot is traced on the current level: open headroom over its floors, close it elsewhere.
  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < map.w; x++) {
      if (isFloorTerrain(cells[y * map.w + x])) carveAbove(map, x, y, map.level);
      else refillAbove(map, x, y, map.level);
    }
  }
  if (session.clearObjects) {
    map.obj = {};
    map.notes = {};
  }
  for (const key in map.obj) {
    const { x, y } = parseCellKey(key);
    if (!inBounds(map, x, y)) delete map.obj[key];
  }
  delete map.sample;
  editor.map = map;

  fitScreenshotToMap();
  saveScreenshotPlacement();
  syncScreenshotControls();
  syncControls();
  emit("map");
}

let pendingFrame = 0;
function rebuildSoon() {
  syncControls();
  if (!pendingFrame) {
    pendingFrame = requestAnimationFrame(() => {
      pendingFrame = 0;
      rebuild();
    });
  }
}

export function startAutoBuild() {
  if (!reference.image) return;
  if (session.active) finishAutoBuild();
  recordUndo();
  if (editor.map.sample) editor.map.title = "New dungeon";
  session.baseSnapshot = snapshot();
  session.clearObjects = Boolean(editor.map.sample) || !Object.keys(editor.map.obj).length;
  Object.assign(session, {
    active: true,
    pickingColour: false,
    sample: null,
    columns: clamp(Math.round(reference.image.width / 9), 30, 120),
  });
  settings.targetColour = null;
  if (editor.tool === "image") setTool("paint");
  Object.assign(settings, guessSettings(getSample()));
  rebuild();
  fitView();
}

/** Ends the session. keep=false restores the map from before it (and its undo step). */
export function endAutoBuild(keep) {
  if (!session.active) return;
  session.active = false;
  session.pickingColour = false;
  if (!keep) {
    editor.map = baseMap();
    dropLastUndo(session.baseSnapshot);
    emit("map");
  }
  session.baseSnapshot = null;
  syncControls();
}

/** Keeps the auto-built map; call before any other edit. */
export const finishAutoBuild = () => endAutoBuild(true);

export const isPickingColour = () => session.active && session.pickingColour;

/** Uses the colour of the square at `at` as the floor colour (Colour mode). */
export function pickFloorColour(at) {
  const sample = session.sample;
  if (!inBounds(editor.map, at.x, at.y) || !sample) return;
  if (sample.width !== editor.map.w || sample.height !== editor.map.h) return;
  const offset = (at.y * sample.width + at.x) * 3;
  settings.targetColour = Array.from(sample.cellColours.slice(offset, offset + 3));
  settings.mode = "colour";
  session.pickingColour = false;
  rebuildSoon();
}

function startPickingColour() {
  session.pickingColour = true;
  showScreenshot();
  syncControls();
  showToast("Click a floor area on the map to pick its colour");
}

export async function openScreenshotFile(file) {
  session.fileName = file.name || "";
  const dataUrl = await readFileAsDataUrl(file);
  const { stored } = await loadScreenshot(dataUrl, { isNew: true });
  if (!stored) showToast("Screenshot loaded, but it is too large to keep after a reload");
  startAutoBuild();
  showToast("Built a map from your screenshot. Adjust it in the panel, then press Done.");
}

export function syncControls() {
  byId("rebuild-map").hidden = !reference.image || session.active;
  byId("autobuild-controls").hidden = !session.active;
  if (!session.active) return;

  const { mode } = settings;
  byId("auto-columns").value = session.columns;
  byId("auto-columns-value").textContent = session.columns;
  setActiveButtons(byId("auto-mode"), (button) => button.dataset.mode === mode);
  byId("parchment-controls").hidden = mode !== "parchment";
  byId("brightness-controls").hidden = mode !== "brightness";
  byId("colour-controls").hidden = mode !== "colour";
  byId("smooth-row").hidden = mode === "parchment";
  byId("liquids-row").hidden = mode === "parchment";

  byId("auto-floors").value = settings.floorSensitivity;
  byId("auto-dark").value = settings.darkSensitivity;
  byId("auto-dark-terrain").value = settings.darkTerrain;
  byId("auto-main-area").checked = settings.mainAreaOnly;
  byId("auto-tint").checked = settings.tint.enabled;
  byId("tint-controls").hidden = !settings.tint.enabled;
  byId("tint-blue").value = settings.tint.blue;
  byId("tint-green").value = settings.tint.green;
  byId("tint-pink").value = settings.tint.pink;
  byId("auto-threshold").value = settings.threshold;
  byId("auto-invert").checked = settings.invert;
  byId("auto-tolerance").value = settings.colourTolerance;
  byId("colour-swatch").style.background = settings.targetColour
    ? `rgb(${settings.targetColour.map(Math.round).join(",")})`
    : "transparent";
  byId("pick-colour").classList.toggle("active", session.pickingColour);
  byId("auto-smooth").checked = settings.smooth;
  byId("auto-min-region").value = settings.minRegion;
  byId("auto-min-region-value").textContent = settings.minRegion;
  byId("auto-liquids").checked = settings.findLiquids;

  byId("auto-style").checked = session.autoStyle;
  const reason = byId("auto-style-reason");
  reason.hidden = !session.autoStyle;
  const styleName = MAP_STYLE_NAMES[editor.map.style] || editor.map.style;
  reason.textContent = session.styleReason
    ? `Style: ${styleName} because ${session.styleReason}.`
    : `Style: ${styleName} (nothing to match, kept as is).`;
}

/** Binds an input so changing it updates a setting and rebuilds. */
function bind(id, event, apply) {
  byId(id)[event] = (e) => {
    apply(e.target);
    rebuildSoon();
  };
}

function fillTintChoices() {
  const choices = [
    [FLOOR, "Floor (no change)"],
    ...TERRAINS.map((info, index) => [index, info.name])
      .filter(([index]) => index > FLOOR && !TERRAINS[index].hidden)
      .sort((a, b) => a[1].localeCompare(b[1])),
  ];
  for (const [id, colour] of [
    ["tint-blue", "blue"],
    ["tint-green", "green"],
    ["tint-pink", "pink"],
  ]) {
    const select = byId(id);
    for (const [value, name] of choices) select.append(createElement("option", { value, textContent: name }));
    bind(id, "onchange", (input) => (settings.tint[colour] = Number(input.value)));
  }
}

export function initAutobuildPanel() {
  byId("screenshot-input").onchange = (event) => {
    const file = event.target.files[0];
    if (file) openScreenshotFile(file);
    event.target.value = "";
  };
  byId("rebuild-map").onclick = startAutoBuild;
  byId("auto-done").onclick = () => {
    finishAutoBuild();
    showToast("Map kept. Add doors, stairs and room numbers next.");
  };
  byId("auto-cancel").onclick = () => endAutoBuild(false);
  byId("pick-colour").onclick = startPickingColour;
  byId("screenshot-move").onclick = () => setTool("image");
  byId("screenshot-remove").onclick = () => {
    finishAutoBuild();
    removeScreenshot();
    if (editor.tool === "image") setTool("paint");
    syncControls();
  };

  for (const button of byId("auto-mode").children) {
    button.onclick = () => {
      settings.mode = button.dataset.mode;
      if (settings.mode === "colour" && !settings.targetColour) startPickingColour();
      rebuildSoon();
    };
  }

  bind("auto-columns", "oninput", (input) => (session.columns = Number(input.value)));
  bind("auto-floors", "oninput", (input) => (settings.floorSensitivity = Number(input.value)));
  bind("auto-dark", "oninput", (input) => (settings.darkSensitivity = Number(input.value)));
  bind("auto-dark-terrain", "onchange", (input) => (settings.darkTerrain = Number(input.value)));
  bind("auto-main-area", "onchange", (input) => (settings.mainAreaOnly = input.checked));
  bind("auto-tint", "onchange", (input) => (settings.tint.enabled = input.checked));
  bind("auto-threshold", "oninput", (input) => (settings.threshold = Number(input.value)));
  bind("auto-invert", "onchange", (input) => (settings.invert = input.checked));
  bind("auto-tolerance", "oninput", (input) => (settings.colourTolerance = Number(input.value)));
  bind("auto-smooth", "onchange", (input) => (settings.smooth = input.checked));
  bind("auto-min-region", "oninput", (input) => (settings.minRegion = Number(input.value)));
  bind("auto-liquids", "onchange", (input) => (settings.findLiquids = input.checked));
  bind("auto-style", "onchange", (input) => {
    session.autoStyle = input.checked;
    // Unticking goes back to the style from before the build.
    if (!session.autoStyle && session.baseSnapshot) editor.map.style = baseMap().style;
  });
  fillTintChoices();

  onStylePickedByHand(() => {
    if (!session.active) return;
    session.autoStyle = false;
    syncControls();
  });
}
