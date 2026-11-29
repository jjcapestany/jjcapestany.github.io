/**
 * The 3D view: explore the map in 3D and edit it with the same tools as the 2D editor.
 * Loaded on demand the first time the 3D view is opened (three.js is about 700 KB).
 *
 * The world is the map's levels as 5 ft blocks (scene-builder.js), rebuilt whenever the map changes.
 * This module owns the renderer and the frame loop and wires the pieces together:
 *   viewer-state.js     settings, the orbit camera, the walker and the built scene, shared by all
 *   camera-rig.js       orbit and walk cameras, movement
 *   lighting.js         sun, fill, torch and the point light pool
 *   input3d.js          pointer and keyboard input, editing
 *   overlay3d.js        hover outline and shape preview
 *   scene-animation.js  flowing liquids, flames, portals
 * By default the orbit camera cuts away everything above the current level so you can see into it;
 * walking shows every level. In walk mode the editor's current level follows the walker.
 */
import * as THREE from "three";
import { editor } from "../app/state.js";
import { on } from "../app/events.js";
import { levelCount, levelLabel } from "../map/levels.js";
import { styleOf } from "../render/map-renderer.js";
import { byId, showToast, setActiveButtons } from "../ui/dom.js";
import { goToLevel, stepLevel } from "../ui/levels-panel.js";
import { buildScene } from "./scene-builder.js";
import { setMaxAnisotropy } from "./materials.js";
import {
  EYE_HEIGHT,
  settings,
  currentWalls,
  isWalking,
  orbit,
  walker,
  session,
  levelY,
  levelOfY,
} from "./viewer-state.js";
import { camera, fitOrbit, placeCamera, nearestOpen, standWalkerAt, updateMovement } from "./camera-rig.js";
import {
  addLights,
  applyAtmosphere,
  aimSun,
  assignLights,
  lightForCamera,
  carryTorch,
  flickerLights,
} from "./lighting.js";
import { flowingMaterials, animateScene } from "./scene-animation.js";
import { canvas, keys, initInput3d, setHover } from "./input3d.js";
import { overlay, updateOverlay } from "./overlay3d.js";

const HELP = {
  walk: "WASD or arrows to walk, Shift to run\nRight-drag to look\nTools edit the level you are on",
  orbit:
    "Right-drag to turn\nMiddle-drag to pan\nScroll to zoom\nWASD to move\nPage Up/Down change level\nRight-click removes an object",
};

const container = byId("view3d");
let renderer = null;
const scene = new THREE.Scene();
addLights(scene);
scene.add(overlay);

/** The level the camera was last placed for, or null before the first build. */
let placedLevel = null;
let frame = 0;
let lastTime = 0;
/** Materials whose textures drift in the current scene. */
let liquids = [];

/* ---------- scene ---------- */

/** Keeps the camera on the current level: glides there when it changes, moves the walker to it. */
function followLevel() {
  const { level } = editor.map;
  const previous = placedLevel;
  placedLevel = level;
  orbit.floorY = levelY(level);
  if (previous === null) {
    orbit.target.y = orbit.floorY;
    return;
  }
  if (previous === level || !isWalking()) return;
  if (levelOfY(walker.feet) === level) return; // the walker walked there itself
  const spot = nearestOpen(walker.x, walker.z, level);
  if (!spot) {
    showToast(`Nothing to stand on at level ${levelLabel(editor.map)}`);
    orbit.target.set(walker.x, orbit.floorY, walker.z);
    setCameraMode("orbit");
    return;
  }
  standWalkerAt(...spot);
}

function disposeScene() {
  if (!session.built) return;
  scene.remove(session.built.group);
  session.built.dispose();
  session.built = null;
}

function rebuild() {
  session.dirty = false;
  const { map } = editor;
  const style = styleOf(map);
  disposeScene();
  const walls = currentWalls();
  const built = buildScene(map, { cut: walls === "cut" ? map.level : null, grid: settings.grid, style });
  built.walls = walls;
  built.group.position.y = -map.base;
  scene.add(built.group);
  session.built = built;
  followLevel();
  syncLevelBar();

  applyAtmosphere(scene, style);
  aimSun(map, orbit.floorY, levelY(levelCount(map)) + 2);
  assignLights(built.lights, map.level, -map.base);
  liquids = flowingMaterials(built.group);
  updateOverlay();
}

/* ---------- cameras and the 3D bar ---------- */

function setCameraMode(mode) {
  if (mode === "walk") {
    if (session.dirty) rebuild();
    const spot = nearestOpen(orbit.target.x, orbit.target.z, editor.map.level);
    if (!spot) {
      showToast("Open up some floor on this level to walk on first");
      mode = "orbit";
    } else {
      standWalkerAt(...spot);
      walker.eye = walker.feet + EYE_HEIGHT;
      walker.yaw = orbit.yaw;
      walker.pitch = -0.1;
    }
  } else if (isWalking()) {
    orbit.target.set(walker.x, walker.feet, walker.z);
    orbit.yaw = walker.yaw;
    orbit.distance = Math.min(orbit.distance, 18);
  }
  settings.camera = mode;
  if (session.built?.walls !== currentWalls()) session.dirty = true;
  setActiveButtons(byId("view3d-camera"), (button) => button.dataset.camera === mode);
  syncWallButtons();
  byId("view3d-help").textContent = HELP[mode];
  lightForCamera(mode === "walk");
}

function syncWallButtons() {
  setActiveButtons(byId("view3d-walls"), (button) => button.dataset.walls === currentWalls());
}

/** The level picker in the 3D bar. */
function syncLevelBar() {
  const { map } = editor;
  const count = levelCount(map);
  const select = byId("view3d-level");
  select.textContent = "";
  for (let z = count - 1; z >= 0; z--) select.add(new Option(`Level ${levelLabel(map, z)}`, String(z)));
  select.value = String(map.level);
  byId("view3d-level-up").disabled = map.level >= count - 1;
  byId("view3d-level-down").disabled = map.level <= 0;
}

function initBar() {
  for (const button of byId("view3d-camera").children)
    button.onclick = () => setCameraMode(button.dataset.camera);
  for (const button of byId("view3d-walls").children) {
    button.onclick = () => {
      settings.walls[settings.camera] = button.dataset.walls;
      syncWallButtons();
      session.dirty = true;
    };
  }
  byId("view3d-grid").onchange = (event) => {
    settings.grid = event.target.checked;
    if (session.built) session.built.gridLines.visible = settings.grid;
  };
  byId("view3d-level").onchange = (event) => goToLevel(Number(event.target.value));
  byId("view3d-level-up").onclick = () => stepLevel(1);
  byId("view3d-level-down").onclick = () => stepLevel(-1);
  byId("view3d-reset").onclick = () => {
    if (isWalking()) setCameraMode("orbit");
    fitOrbit();
  };
  byId("view3d-grid").checked = settings.grid;
}

/* ---------- frame loop ---------- */

function animate(time) {
  frame = 0;
  if (!session.active) return;
  const dt = Math.min(0.05, (time - lastTime) / 1000 || 0);
  lastTime = time;
  if (session.dirty) rebuild();
  updateMovement(dt, keys);
  placeCamera(scene.fog);
  if (isWalking()) carryTorch(walker);

  const t = time / 1000;
  animateScene(session.built, liquids, t, dt);
  flickerLights(t, isWalking());

  renderer.render(scene, camera);
  frame = requestAnimationFrame(animate);
}

function start() {
  if (!frame) {
    lastTime = performance.now();
    frame = requestAnimationFrame(animate);
  }
}

/* ---------- setup and public API ---------- */

function resize() {
  const rect = container.getBoundingClientRect();
  if (!rect.width || !renderer) return;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setSize(rect.width, rect.height, false);
  camera.aspect = rect.width / rect.height;
  camera.updateProjectionMatrix();
}

function initRenderer() {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  setMaxAnisotropy(Math.min(8, renderer.capabilities.getMaxAnisotropy()));

  new ResizeObserver(resize).observe(container);
  initInput3d();
  initBar();
  on("map", () => {
    session.dirty = true;
  });
  on("tool", updateOverlay);
  fitOrbit();
}

/** Shows the 3D view (creating the renderer the first time). Throws if WebGL is unavailable. */
export function show3d() {
  if (!renderer) initRenderer();
  session.active = true;
  session.dirty = true;
  resize();
  rebuild();
  setCameraMode(settings.camera);
  start();
}

export function hide3d() {
  session.active = false;
  // Free the GPU memory; the scene is rebuilt when the view opens again.
  disposeScene();
  placedLevel = null;
  keys.clear();
  session.drag = null;
  setHover(null);
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
}

/** Points the orbit camera at map position (x, z) (used by tests and screenshots). */
export function orbitTo(x, z, distance = orbit.distance, yaw = orbit.yaw, pitch = orbit.pitch) {
  if (isWalking()) setCameraMode("orbit");
  orbit.target.set(x, orbit.floorY, z);
  Object.assign(orbit, { distance, yaw, pitch });
}

/** Where the orbit camera looks and where the walker stands (used by tests). */
export const cameraTarget = () => ({ x: orbit.target.x, y: orbit.target.y, z: orbit.target.z });
export const walkerPosition = () => ({ x: walker.x, z: walker.z, feet: walker.feet, eye: walker.eye });

/** Puts the walker at (x, z) on the current level, facing `yaw` (used by tests). */
export function placeWalker(x, z, yaw = walker.yaw, pitch = -0.1) {
  if (!isWalking()) setCameraMode("walk");
  standWalkerAt(x, z);
  walker.eye = walker.feet + EYE_HEIGHT;
  walker.yaw = yaw;
  walker.pitch = pitch;
}
