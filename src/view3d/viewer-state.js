/**
 * State shared by the 3D viewer's modules: the camera settings, the orbit camera and the walker,
 * and the scene currently built. World height 0 is the ground level (level index `map.base`), so
 * adding levels below never moves anything.
 */
import * as THREE from "three";
import { editor } from "../app/state.js";

/** Eye level in walk mode, in squares (0.85 = about 4 ft 3 in), below BODY_HEIGHT so it never pokes into a ceiling. */
export const EYE_HEIGHT = 0.85;

/** Remembered per camera: orbit cuts away the levels above, walking shows everything. */
export const settings = { camera: "orbit", walls: { orbit: "cut", walk: "all" }, grid: true };
/** "cut" or "all" for the camera in use. */
export const currentWalls = () => settings.walls[settings.camera];
export const isWalking = () => settings.camera === "walk";

/** floorY: world height of the current level's floor; target.y glides towards it. */
export const orbit = { target: new THREE.Vector3(), yaw: 0, pitch: 0.95, distance: 30, floorY: 0 };
/** feet: world height the walker stands at; eye glides towards feet + EYE_HEIGHT. */
export const walker = { x: 0, z: 0, feet: 0, eye: EYE_HEIGHT, yaw: 0, pitch: -0.1 };

export const session = {
  /** The scene from buildScene (plus `walls`, the setting it was built with), or null. */
  built: null,
  /** The map changed: rebuild before the next frame. */
  dirty: true,
  /** The 3D view is showing. */
  active: false,
  /** The pointer gesture in progress (see input3d.js), or null. */
  drag: null,
};

/** World height of level index z (the ground level is 0). */
export const levelY = (z) => z - editor.map.base;
/** The level index a world height stands on. */
export const levelOfY = (y) => Math.floor(y + editor.map.base + 0.5);

/** Ground under (x, z) for a walker coming from world height `feet`, in world height, or null. */
export function groundAt(x, z, feet) {
  const ground = session.built.groundAt(x, z, feet + editor.map.base);
  return ground === null ? null : ground - editor.map.base;
}
