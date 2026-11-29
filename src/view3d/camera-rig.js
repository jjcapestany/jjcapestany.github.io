/**
 * The 3D cameras:
 *   orbit  turns around a target point on the current level, pans and zooms; WASD / arrows move the
 *          target across the map; changing level glides the target up or down.
 *   walk   first person at eye height; WASD / arrows walk (Shift runs), dragging looks around. You
 *          step up one level (5 ft), stairs and ramps carry you up, and you fall down drops.
 */
import * as THREE from "three";
import { editor } from "../app/state.js";
import { ROCK } from "../data/terrain.js";
import { inBounds } from "../map/squares.js";
import { levelCount } from "../map/levels.js";
import { surfaceAt } from "../map/level-view.js";
import { goToLevel } from "../ui/levels-panel.js";
import { EYE_HEIGHT, orbit, walker, isWalking, levelOfY, groundAt } from "./viewer-state.js";

const WALK_SPEED = 3.2;
const BODY_RADIUS = 0.22;
const PITCH = { orbitMin: 0.12, orbitMax: 1.52, walk: 1.35 };
const DISTANCE = { min: 3, max: 400 };
/** Keyboard movement: [right, forward] per key. */
export const MOVE_KEYS = {
  w: [0, 1],
  arrowup: [0, 1],
  s: [0, -1],
  arrowdown: [0, -1],
  a: [-1, 0],
  arrowleft: [-1, 0],
  d: [1, 0],
  arrowright: [1, 0],
};

export const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 3000);

/** Unit vectors on the ground for a heading: [x, z] forward and right. */
const headingAxes = (yaw) => ({
  forward: [-Math.sin(yaw), -Math.cos(yaw)],
  right: [Math.cos(yaw), -Math.sin(yaw)],
});

/** Frames the whole map from above at an angle. */
export function fitOrbit() {
  const { map } = editor;
  orbit.target.set(map.w / 2, orbit.floorY, map.h / 2);
  orbit.yaw = 0;
  orbit.pitch = 0.95;
  orbit.distance = Math.max(map.w, map.h * 1.3) * 0.95 + 6;
}

/** Keeps the orbit target over (or just around) the map. */
function clampTarget() {
  const { map } = editor;
  orbit.target.x = Math.max(-2, Math.min(map.w + 2, orbit.target.x));
  orbit.target.z = Math.max(-2, Math.min(map.h + 2, orbit.target.z));
}

/** Points the camera for the current mode and sets how far the fog starts and ends. */
export function placeCamera(fog) {
  if (isWalking()) {
    camera.position.set(walker.x, walker.eye, walker.z);
    const cp = Math.cos(walker.pitch);
    camera.lookAt(
      walker.x - Math.sin(walker.yaw) * cp,
      walker.eye + Math.sin(walker.pitch),
      walker.z - Math.cos(walker.yaw) * cp,
    );
    fog.near = 3;
    fog.far = 26;
    return;
  }
  const { target, yaw, pitch, distance } = orbit;
  camera.position.set(
    target.x + Math.sin(yaw) * Math.cos(pitch) * distance,
    target.y + Math.sin(pitch) * distance,
    target.z + Math.cos(yaw) * Math.cos(pitch) * distance,
  );
  camera.lookAt(target);
  fog.near = distance * 1.2;
  fog.far = distance * 3.5 + 20;
}

/** Turns the view by a pointer movement of (dx, dy) pixels: looks around when walking. */
export function turnView(dx, dy) {
  if (isWalking()) {
    walker.yaw -= dx * 0.004;
    walker.pitch = Math.max(-PITCH.walk, Math.min(PITCH.walk, walker.pitch - dy * 0.004));
  } else {
    orbit.yaw -= dx * 0.005;
    orbit.pitch = Math.max(PITCH.orbitMin, Math.min(PITCH.orbitMax, orbit.pitch + dy * 0.005));
  }
}

/** Drags the map under the orbit camera by (dx, dy) pixels (nothing while walking). */
export function panView(dx, dy) {
  if (isWalking()) return;
  const k = orbit.distance * 0.0016;
  const { right, forward } = headingAxes(orbit.yaw);
  orbit.target.x += (-dx * right[0] + dy * forward[0]) * k;
  orbit.target.z += (-dx * right[1] + dy * forward[1]) * k;
  clampTarget();
}

export const setOrbitDistance = (distance) => {
  orbit.distance = Math.max(DISTANCE.min, Math.min(DISTANCE.max, distance));
};

/** The floor square on `level` nearest to (x, z), searching outwards, as a point in its centre. */
export function nearestOpen(x, z, level) {
  const { map } = editor;
  const cx = Math.floor(x);
  const cz = Math.floor(z);
  const standable = (sx, sz) =>
    inBounds(map, sx, sz) &&
    surfaceAt(map, sx, sz, level).terrain !== ROCK &&
    surfaceAt(map, sx, sz, level).rise === 0;
  for (let r = 0; r < Math.max(map.w, map.h); r++) {
    // The closest square on this ring (not the first one scanned, which is often a corner).
    let best = null;
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r || !standable(cx + dx, cz + dz)) continue;
        const distance = dx * dx + dz * dz;
        if (!best || distance < best.distance) best = { distance, spot: [cx + dx + 0.5, cz + dz + 0.5] };
      }
    }
    if (best) return best.spot;
  }
  return null;
}

/** Stands the walker at (x, z), on the ground reached from just above the current level's floor. */
export function standWalkerAt(x, z) {
  walker.x = x;
  walker.z = z;
  walker.feet = groundAt(x, z, orbit.floorY + 0.2) ?? orbit.floorY;
}

/** Moves the walker by (dx, dz), sliding along walls; steps of one level are fine, more need stairs. */
function walk(dx, dz) {
  const tryMove = (nx, nz) => {
    for (const [ox, oz] of [
      [0, 0],
      [Math.sign(nx - walker.x) * BODY_RADIUS, 0],
      [0, Math.sign(nz - walker.z) * BODY_RADIUS],
    ]) {
      if (groundAt(nx + ox, nz + oz, walker.feet) === null) return false;
    }
    walker.x = nx;
    walker.z = nz;
    return true;
  };
  tryMove(walker.x + dx, walker.z) || tryMove(walker.x, walker.z);
  tryMove(walker.x, walker.z + dz);
}

/** Moves the camera for one frame of `dt` seconds with the movement keys in `keys` held. */
export function updateMovement(dt, keys) {
  let ax = 0;
  let ay = 0;
  for (const key of keys) {
    const move = MOVE_KEYS[key];
    if (move) {
      ax += move[0];
      ay += move[1];
    }
  }
  const { forward, right } = headingAxes(isWalking() ? walker.yaw : orbit.yaw);
  if (ax || ay) {
    const length = Math.hypot(ax, ay);
    const mx = (right[0] * ax + forward[0] * ay) / length;
    const mz = (right[1] * ax + forward[1] * ay) / length;
    if (isWalking()) {
      const speed = WALK_SPEED * (keys.has("shift") ? 2 : 1) * dt;
      walk(mx * speed, mz * speed);
    } else {
      const speed = orbit.distance * 0.7 * dt;
      orbit.target.x += mx * speed;
      orbit.target.z += mz * speed;
      clampTarget();
    }
  }
  // Glide to the current level after switching.
  orbit.target.y += (orbit.floorY - orbit.target.y) * Math.min(1, dt * 7);
  if (isWalking()) {
    walker.feet = groundAt(walker.x, walker.z, walker.feet) ?? walker.feet;
    const goal = walker.feet + EYE_HEIGHT;
    walker.eye += (goal - walker.eye) * Math.min(1, dt * (goal < walker.eye ? 9 : 14));
    // Walked up the stairs or down a drop: the editor follows to that level.
    const level = levelOfY(walker.feet);
    if (level !== editor.map.level && level >= 0 && level < levelCount(editor.map)) goToLevel(level);
  }
}
