/**
 * The 3D view: explore the map in 3D and edit it with the same tools as the 2D editor.
 * Loaded on demand the first time the 3D view is opened (three.js is about 700 KB).
 *
 * Cameras:
 *   orbit  right-drag (or Pan tool / Space + left-drag) turns, middle-drag pans, wheel zooms,
 *          WASD / arrows move across the map
 *   walk   first person at eye height; WASD / arrows walk (Shift runs), drag to look around.
 *          Walls and cliffs over 5 ft block you; stairs and ramps carry you up.
 * Editing: left click/drag applies the current tool to the square under the cursor, right-click
 * removes an object. Every edit goes through the normal undo and "map" event, so the 2D map and
 * autosave stay in step.
 */
import * as THREE from "three";
import { editor } from "../app/state.js";
import { emit, on } from "../app/events.js";
import { recordUndo } from "../app/history.js";
import { inBounds, setTerrain } from "../map/model.js";
import { lineCells } from "../map/grid.js";
import { brushCells } from "../map/editing.js";
import { styleOf } from "../render/map-renderer.js";
import { byId, showToast, setActiveButtons } from "../ui/dom.js";
import { shapeCells, hoverSize, isNavigationTool } from "../ui/tools.js";
import { updateStatus } from "../ui/canvas-view.js";
import { isDialogOpen } from "../ui/dialogs.js";
import { finishAutoBuild } from "../ui/autobuild-panel.js";
import { brushStrokeFor, clickActionFor, removeObjectAt } from "../ui/pointer.js";
import { buildScene } from "./scene-builder.js";
import { setMaxAnisotropy } from "./materials.js";
import { hexToRgb, mixRgb } from "./textures.js";

const EYE_HEIGHT = 1.1;
const WALK_SPEED = 3.2;
const MAX_STEP_UP = 1.05;
const BODY_RADIUS = 0.22;
const POINT_LIGHTS = 12;
const PITCH = { orbitMin: 0.12, orbitMax: 1.52, walk: 1.35 };
const MOUSE = { left: 0, middle: 1, right: 2 };
const CLICK_SLOP = 4;
const MOVE_KEYS = {
  w: [0, 1],
  arrowup: [0, 1],
  s: [0, -1],
  arrowdown: [0, -1],
  a: [-1, 0],
  arrowleft: [-1, 0],
  d: [1, 0],
  arrowright: [1, 0],
};

const container = byId("view3d");
const canvas = byId("view3d-canvas");

let renderer = null;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 3000);
const raycaster = new THREE.Raycaster();

const hemi = new THREE.HemisphereLight("#9aa6b8", "#2a2219", 0.9);
const sun = new THREE.DirectionalLight("#fff1dc", 2.2);
const torch = new THREE.PointLight("#ffb070", 0, 14, 1.4);
const pool = Array.from({ length: POINT_LIGHTS }, () => new THREE.PointLight("#ffffff", 0, 8, 1.6));
scene.add(hemi, sun, sun.target, torch, ...pool);

/** Wall height is remembered per camera: low walls show the floor from above, full ones when walking. */
const settings = { camera: "orbit", walls: { orbit: "low", walk: "full" }, grid: true };
const currentWalls = () => settings.walls[settings.camera];
const orbit = { target: new THREE.Vector3(), yaw: 0, pitch: 0.95, distance: 30 };
const walker = { x: 0, z: 0, eye: EYE_HEIGHT, yaw: 0, pitch: -0.1 };

let built = null;
let dirty = true;
let active = false;
let frame = 0;
let lastTime = 0;
let drag = null;
let liquids = [];
const keys = new Set();
const pointers = new Map();

const overlay = new THREE.Group();
scene.add(overlay);
const hoverOutline = new THREE.LineLoop(
  new THREE.BufferGeometry(),
  new THREE.LineBasicMaterial({ color: "#ffd23f", depthTest: false, transparent: true }),
);
hoverOutline.renderOrder = 10;
const shapePreview = new THREE.Mesh(
  new THREE.BufferGeometry(),
  new THREE.MeshBasicMaterial({ color: "#ffd23f", transparent: true, opacity: 0.45, depthWrite: false }),
);
shapePreview.renderOrder = 9;
overlay.add(hoverOutline, shapePreview);

/* ---------- scene ---------- */

function atmosphere(style) {
  const base = mixRgb(hexToRgb(style.out), [0.03, 0.03, 0.035], 0.75);
  return new THREE.Color(base[0], base[1], base[2]);
}

function rebuild() {
  dirty = false;
  const { map } = editor;
  const style = styleOf(map);
  if (built) {
    scene.remove(built.group);
    built.dispose();
  }
  built = buildScene(map, { walls: currentWalls(), grid: settings.grid, style });
  built.walls = currentWalls();
  scene.add(built.group);

  const sky = atmosphere(style);
  scene.background = sky;
  scene.fog = new THREE.Fog(sky, 10, 100);
  if (style.glow) hemi.color.set(style.glow).lerp(new THREE.Color("#9aa6b8"), 0.7);
  else hemi.color.set("#9aa6b8");

  // The key light covers the whole map so every wall can cast a shadow.
  const size = Math.max(map.w, map.h);
  const centre = new THREE.Vector3(map.w / 2, 0, map.h / 2);
  sun.position.set(centre.x - size * 0.22, size * 1.3 + 12, centre.z - size * 0.32);
  sun.target.position.copy(centre);
  sun.castShadow = true;
  const shadowSize = size > 60 ? 4096 : 2048;
  if (sun.shadow.mapSize.x !== shadowSize) {
    sun.shadow.mapSize.set(shadowSize, shadowSize);
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
  }
  const reach = size * 0.75 + 4;
  Object.assign(sun.shadow.camera, {
    left: -reach,
    right: reach,
    top: reach,
    bottom: -reach,
    near: 1,
    far: size * 3 + 40,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;

  // Brightest and most important lights get the fixed pool; the rest go without.
  const lights = [...built.lights].sort((a, b) => b.priority - a.priority || b.intensity - a.intensity);
  pool.forEach((light, i) => {
    const spec = lights[i];
    light.userData.spec = spec || null;
    light.intensity = spec ? spec.intensity : 0;
    if (!spec) return;
    light.color.set(spec.color);
    light.distance = spec.distance;
    light.position.set(spec.x, spec.y, spec.z);
  });

  liquids = [];
  built.group.traverse((mesh) => {
    if (mesh.material?.userData?.flow) liquids.push(mesh.material);
  });
  updateOverlay();
}

/* ---------- cameras ---------- */

function fitOrbit() {
  const { map } = editor;
  orbit.target.set(map.w / 2, 0, map.h / 2);
  orbit.yaw = 0;
  orbit.pitch = 0.95;
  orbit.distance = Math.max(map.w, map.h * 1.3) * 0.95 + 6;
}

function placeCamera() {
  if (settings.camera === "walk") {
    camera.position.set(walker.x, walker.eye, walker.z);
    const cp = Math.cos(walker.pitch);
    camera.lookAt(
      walker.x - Math.sin(walker.yaw) * cp,
      walker.eye + Math.sin(walker.pitch),
      walker.z - Math.cos(walker.yaw) * cp,
    );
    torch.position.set(walker.x + 0.15, walker.eye + 0.1, walker.z);
    scene.fog.near = 3;
    scene.fog.far = 26;
    return;
  }
  const { target, yaw, pitch, distance } = orbit;
  camera.position.set(
    target.x + Math.sin(yaw) * Math.cos(pitch) * distance,
    target.y + Math.sin(pitch) * distance,
    target.z + Math.cos(yaw) * Math.cos(pitch) * distance,
  );
  camera.lookAt(target);
  scene.fog.near = distance * 1.2;
  scene.fog.far = distance * 3.5 + 20;
}

function applyLightingForCamera() {
  const walking = settings.camera === "walk";
  sun.intensity = walking ? 0.5 : 2.6;
  hemi.intensity = walking ? 0.3 : 1.4;
  torch.intensity = walking ? 7 : 0;
}

/** Finds the open square nearest to (x, z), searching outwards. */
function nearestOpen(x, z) {
  const { map } = editor;
  const cx = Math.floor(x);
  const cz = Math.floor(z);
  for (let r = 0; r < Math.max(map.w, map.h); r++) {
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        if (built.groundAt(cx + dx + 0.5, cz + dz + 0.5) !== null) return [cx + dx + 0.5, cz + dz + 0.5];
      }
    }
  }
  return null;
}

function setCameraMode(mode) {
  if (mode === "walk") {
    if (dirty) rebuild();
    const spot = nearestOpen(orbit.target.x, orbit.target.z);
    if (!spot) {
      showToast("Open up some floor to walk on first");
      mode = "orbit";
    } else {
      [walker.x, walker.z] = spot;
      walker.eye = built.groundAt(walker.x, walker.z) + EYE_HEIGHT;
      walker.yaw = orbit.yaw;
      walker.pitch = -0.1;
    }
  } else if (settings.camera === "walk") {
    orbit.target.set(walker.x, built.groundAt(walker.x, walker.z) ?? 0, walker.z);
    orbit.yaw = walker.yaw;
    orbit.distance = Math.min(orbit.distance, 18);
  }
  settings.camera = mode;
  if (built?.walls !== currentWalls()) dirty = true;
  setActiveButtons(byId("view3d-camera"), (button) => button.dataset.camera === mode);
  syncWallButtons();
  byId("view3d-help").textContent =
    mode === "walk"
      ? "WASD or arrows to walk, Shift to run · right-drag to look · tools edit where you click"
      : "Right-drag to turn · middle-drag to pan · scroll to zoom · WASD to move · tools edit as in 2D · right-click removes an object";
  applyLightingForCamera();
}

function syncWallButtons() {
  setActiveButtons(byId("view3d-walls"), (button) => button.dataset.walls === currentWalls());
}

/** Moves the walker by (dx, dz), sliding along walls and refusing climbs over 5 ft. */
function walk(dx, dz) {
  const tryMove = (nx, nz) => {
    const here = built.groundAt(walker.x, walker.z) ?? 0;
    for (const [ox, oz] of [
      [0, 0],
      [Math.sign(nx - walker.x) * BODY_RADIUS, 0],
      [0, Math.sign(nz - walker.z) * BODY_RADIUS],
    ]) {
      const ground = built.groundAt(nx + ox, nz + oz);
      if (ground === null || ground - here > MAX_STEP_UP) return false;
    }
    walker.x = nx;
    walker.z = nz;
    return true;
  };
  tryMove(walker.x + dx, walker.z) || tryMove(walker.x, walker.z);
  tryMove(walker.x, walker.z + dz);
}

function update(dt) {
  let ax = 0;
  let ay = 0;
  for (const key of keys) {
    const move = MOVE_KEYS[key];
    if (move) {
      ax += move[0];
      ay += move[1];
    }
  }
  const yaw = settings.camera === "walk" ? walker.yaw : orbit.yaw;
  const forward = [-Math.sin(yaw), -Math.cos(yaw)];
  const right = [Math.cos(yaw), -Math.sin(yaw)];
  if (ax || ay) {
    const length = Math.hypot(ax, ay);
    const mx = (right[0] * ax + forward[0] * ay) / length;
    const mz = (right[1] * ax + forward[1] * ay) / length;
    if (settings.camera === "walk") {
      const speed = WALK_SPEED * (keys.has("shift") ? 2 : 1) * dt;
      walk(mx * speed, mz * speed);
    } else {
      const speed = orbit.distance * 0.7 * dt;
      orbit.target.x += mx * speed;
      orbit.target.z += mz * speed;
      clampTarget();
    }
  }
  if (settings.camera === "walk") {
    const ground = built.groundAt(walker.x, walker.z) ?? 0;
    const goal = ground + EYE_HEIGHT;
    walker.eye += (goal - walker.eye) * Math.min(1, dt * (goal < walker.eye ? 9 : 14));
  }
}

function clampTarget() {
  const { map } = editor;
  orbit.target.x = Math.max(-2, Math.min(map.w + 2, orbit.target.x));
  orbit.target.z = Math.max(-2, Math.min(map.h + 2, orbit.target.z));
}

/* ---------- animation ---------- */

function animate(time) {
  frame = 0;
  if (!active) return;
  const dt = Math.min(0.05, (time - lastTime) / 1000 || 0);
  lastTime = time;
  if (dirty) rebuild();
  update(dt);
  placeCamera();

  const t = time / 1000;
  for (const material of liquids) {
    const flow = material.userData.flow * dt;
    for (const texture of [material.map, material.bumpMap, material.emissiveMap]) {
      if (!texture) continue;
      texture.offset.x += flow;
      texture.offset.y += flow * 0.6;
    }
    if (material.emissiveMap)
      material.emissiveIntensity = material.userData.glowK * (0.85 + 0.15 * Math.sin(t * 1.7));
  }
  for (const part of built.animated) {
    if (part.userData.anim === "flame") {
      const k = 0.85 + 0.25 * Math.sin(t * 13 + part.id) * Math.sin(t * 7.3 + part.id * 0.7);
      part.scale.y = (part.userData.baseScale ??= part.scale.y) * k;
    } else if (part.userData.anim === "spin") part.rotation.z = t * 0.8;
  }
  for (const light of pool) {
    const spec = light.userData.spec;
    if (spec?.flicker) {
      light.intensity =
        spec.intensity *
        (1 -
          spec.flicker +
          spec.flicker * (0.6 + 0.4 * Math.sin(t * 11 + light.id) * Math.sin(t * 4.3 + light.id)));
    }
  }
  if (settings.camera === "walk") torch.intensity = 7 * (0.94 + 0.06 * Math.sin(t * 9) * Math.sin(t * 5.3));

  renderer.render(scene, camera);
  frame = requestAnimationFrame(animate);
}

function start() {
  if (!frame) {
    lastTime = performance.now();
    frame = requestAnimationFrame(animate);
  }
}

/* ---------- picking and editing ---------- */

/** The grid square under a point on the canvas, or null. */
function cellAt(clientX, clientY) {
  if (!built) return null;
  const rect = canvas.getBoundingClientRect();
  const ndc = new THREE.Vector2(
    ((clientX - rect.left) / rect.width) * 2 - 1,
    -((clientY - rect.top) / rect.height) * 2 + 1,
  );
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects(built.group.children, true);
  for (const hit of hits) {
    if (hit.object.isLineSegments || hit.object.isInstancedMesh) continue;
    let node = hit.object;
    while (node && !node.userData.cell && node !== built.group) node = node.parent;
    let cell;
    if (node?.userData.cell) cell = { ...node.userData.cell };
    else {
      // Step just inside the surface that was hit, so wall faces pick the rock behind them.
      const p = hit.point.clone().addScaledVector(hit.face.normal, -0.01);
      cell = { x: Math.floor(p.x), y: Math.floor(p.z) };
    }
    return inBounds(editor.map, cell.x, cell.y) ? cell : null;
  }
  return null;
}

function setHover(cell) {
  const changed = cell?.x !== editor.hover?.x || cell?.y !== editor.hover?.y;
  editor.hover = cell;
  if (changed) {
    updateStatus();
    updateOverlay();
  }
}

/** Yellow outline under the cursor (brush-sized) and the room/corridor preview. */
function updateOverlay() {
  if (!built) return;
  const lift = 0.03;
  const cell = editor.hover;
  if (cell && !isNavigationTool(editor.tool) && (!drag || drag.type === "paint")) {
    const size = hoverSize();
    const [[left, top]] = brushCells(cell, size);
    const h = built.topAt(cell.x, cell.y) + lift;
    hoverOutline.geometry.setFromPoints([
      new THREE.Vector3(left, h, top),
      new THREE.Vector3(left + size, h, top),
      new THREE.Vector3(left + size, h, top + size),
      new THREE.Vector3(left, h, top + size),
    ]);
    hoverOutline.visible = true;
  } else hoverOutline.visible = false;

  if (drag?.type === "shape") {
    const positions = [];
    for (const [x, y] of shapeCells(drag.from, drag.to)) {
      if (!inBounds(editor.map, x, y)) continue;
      const h = built.topAt(x, y) + lift;
      positions.push(x, h, y, x + 1, h, y + 1, x + 1, h, y, x, h, y, x, h, y + 1, x + 1, h, y + 1);
    }
    shapePreview.geometry.dispose();
    shapePreview.geometry = new THREE.BufferGeometry();
    shapePreview.geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    shapePreview.visible = true;
  } else shapePreview.visible = false;
}

const looksAround = (event) =>
  event.button === MOUSE.right ||
  (event.button === MOUSE.left && (editor.spaceHeld || editor.tool === "pan"));

function onPointerDown(event) {
  canvas.setPointerCapture(event.pointerId);
  pointers.set(event.pointerId, [event.clientX, event.clientY]);
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    drag = { type: "pinch", distance: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, start: orbit.distance };
    return;
  }
  if (pointers.size > 2) return;
  const base = { startX: event.clientX, startY: event.clientY, lastX: event.clientX, lastY: event.clientY };
  if (event.button === MOUSE.middle) {
    drag = { type: "pan", ...base };
    return;
  }
  if (looksAround(event) || (event.pointerType === "touch" && isNavigationTool(editor.tool))) {
    drag = { type: "look", button: event.button, moved: false, ...base };
    return;
  }
  if (event.button !== MOUSE.left) return;
  const { tool } = editor;
  if (tool === "image") return showToast("Move the screenshot in the 2D map");
  if (tool === "num" || tool === "text") return showToast("Room numbers and labels are placed in the 2D map");
  const at = cellAt(event.clientX, event.clientY);
  if (!at) return;
  finishAutoBuild();
  recordUndo();
  const brushStroke = brushStrokeFor(tool);
  if (brushStroke) {
    drag = { type: "paint", last: at, apply: brushStroke };
    brushStroke(at);
    dirty = true;
    return;
  }
  if (tool === "rect" || tool === "line") {
    drag = { type: "shape", from: at, to: at };
    updateOverlay();
    return;
  }
  clickActionFor(tool)?.(at);
  emit("map");
}

function onPointerMove(event) {
  if (pointers.has(event.pointerId)) pointers.set(event.pointerId, [event.clientX, event.clientY]);
  if (drag?.type === "pinch") {
    if (pointers.size < 2) return;
    const [a, b] = [...pointers.values()];
    orbit.distance = Math.max(
      3,
      Math.min(400, (drag.start * drag.distance) / (Math.hypot(a[0] - b[0], a[1] - b[1]) || 1)),
    );
    return;
  }
  const dx = event.clientX - (drag?.lastX ?? event.clientX);
  const dy = event.clientY - (drag?.lastY ?? event.clientY);
  if (drag) {
    drag.lastX = event.clientX;
    drag.lastY = event.clientY;
  }
  switch (drag?.type) {
    case "look":
      if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > CLICK_SLOP)
        drag.moved = true;
      if (settings.camera === "walk") {
        walker.yaw -= dx * 0.004;
        walker.pitch = Math.max(-PITCH.walk, Math.min(PITCH.walk, walker.pitch - dy * 0.004));
      } else {
        orbit.yaw -= dx * 0.005;
        orbit.pitch = Math.max(PITCH.orbitMin, Math.min(PITCH.orbitMax, orbit.pitch + dy * 0.005));
      }
      return;
    case "pan": {
      if (settings.camera === "walk") return;
      const k = orbit.distance * 0.0016;
      const right = [Math.cos(orbit.yaw), -Math.sin(orbit.yaw)];
      const forward = [-Math.sin(orbit.yaw), -Math.cos(orbit.yaw)];
      orbit.target.x += (-dx * right[0] + dy * forward[0]) * k;
      orbit.target.z += (-dx * right[1] + dy * forward[1]) * k;
      clampTarget();
      return;
    }
  }
  const at = cellAt(event.clientX, event.clientY);
  if (drag?.type === "paint" && at && (at.x !== drag.last.x || at.y !== drag.last.y)) {
    for (const [x, y] of lineCells(drag.last, at)) drag.apply({ x, y });
    drag.last = at;
    dirty = true;
  }
  if (drag?.type === "shape" && at) drag.to = at;
  setHover(at);
  if (drag?.type === "shape") updateOverlay();
}

function onPointerUp(event) {
  pointers.delete(event.pointerId);
  const finished = drag;
  if (!finished) return;
  if (finished.type === "pinch") {
    drag = pointers.size ? { type: "idle" } : null;
    return;
  }
  drag = null;
  if (finished.type === "look" && !finished.moved && finished.button === MOUSE.right) {
    const at = cellAt(event.clientX, event.clientY);
    if (at) {
      finishAutoBuild();
      removeObjectAt(at);
    }
  } else if (finished.type === "shape") {
    for (const [x, y] of shapeCells(finished.from, finished.to)) setTerrain(editor.map, x, y, editor.terrain);
    emit("map");
  } else if (finished.type === "paint") emit("map");
  updateOverlay();
}

function onWheel(event) {
  event.preventDefault();
  if (settings.camera === "walk") return;
  orbit.distance = Math.max(3, Math.min(400, orbit.distance * Math.exp(event.deltaY * 0.0012)));
}

function onKey(event, down) {
  if (!active) return;
  const key = event.key.toLowerCase();
  if (!down) {
    keys.delete(key);
    return;
  }
  if (
    isDialogOpen() ||
    event.target.matches?.("input,textarea,select") ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey
  )
    return;
  if (MOVE_KEYS[key] || key === "shift") {
    keys.add(key);
    if (key.startsWith("arrow")) event.preventDefault();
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
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  canvas.addEventListener("pointerleave", () => {
    if (!drag) setHover(null);
  });
  canvas.addEventListener("contextmenu", (event) => event.preventDefault());
  canvas.addEventListener("wheel", onWheel, { passive: false });
  addEventListener("keydown", (event) => onKey(event, true));
  addEventListener("keyup", (event) => onKey(event, false));
  addEventListener("blur", () => keys.clear());

  for (const button of byId("view3d-camera").children)
    button.onclick = () => setCameraMode(button.dataset.camera);
  for (const button of byId("view3d-walls").children) {
    button.onclick = () => {
      settings.walls[settings.camera] = button.dataset.walls;
      syncWallButtons();
      dirty = true;
    };
  }
  byId("view3d-grid").onchange = (event) => {
    settings.grid = event.target.checked;
    if (built) built.gridLines.visible = settings.grid;
  };
  byId("view3d-reset").onclick = () => {
    if (settings.camera === "walk") setCameraMode("orbit");
    fitOrbit();
  };
  byId("view3d-grid").checked = settings.grid;

  on("map", () => {
    dirty = true;
  });
  on("tool", updateOverlay);
  fitOrbit();
}

/** Shows the 3D view (creating the renderer the first time). Throws if WebGL is unavailable. */
export function show3d() {
  if (!renderer) initRenderer();
  active = true;
  dirty = true;
  resize();
  rebuild();
  setCameraMode(settings.camera);
  start();
}

/** Points the orbit camera at map position (x, z) (used by tests and screenshots). */
export function orbitTo(x, z, distance = orbit.distance, yaw = orbit.yaw, pitch = orbit.pitch) {
  if (settings.camera === "walk") setCameraMode("orbit");
  orbit.target.set(x, 0, z);
  Object.assign(orbit, { distance, yaw, pitch });
}

export function hide3d() {
  active = false;
  keys.clear();
  drag = null;
  setHover(null);
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
}
