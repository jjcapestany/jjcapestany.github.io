/**
 * Lights in the 3D view: a hemisphere fill, a shadowed key light ("sun") covering the whole map, a
 * torch the walker carries, and a fixed pool of point lights (fixed so the shaders never recompile)
 * handed to the strongest light sources on and next to the current level: braziers, portals,
 * candles and glowing floors (their specs come from buildScene).
 */
import * as THREE from "three";
import { hexToRgb, mixRgb } from "./colour.js";

const POINT_LIGHTS = 12;
const FILL_COLOUR = "#9aa6b8";
/** Torch brightness while walking. */
const TORCH = 7;

const hemi = new THREE.HemisphereLight(FILL_COLOUR, "#2a2219", 0.9);
const sun = new THREE.DirectionalLight("#fff1dc", 2.2);
const torch = new THREE.PointLight("#ffb070", 0, 14, 1.4);
const pool = Array.from({ length: POINT_LIGHTS }, () => new THREE.PointLight("#ffffff", 0, 8, 1.6));

export function addLights(scene) {
  scene.add(hemi, sun, sun.target, torch, ...pool);
}

/** The background and fog colour for a map style: its surroundings, darkened. */
function atmosphere(style) {
  const base = mixRgb(hexToRgb(style.out), [0.03, 0.03, 0.035], 0.75);
  return new THREE.Color(base[0], base[1], base[2]);
}

/** Sky, fog and fill colour for a map style. */
export function applyAtmosphere(scene, style) {
  const sky = atmosphere(style);
  scene.background = sky;
  scene.fog = new THREE.Fog(sky, 10, 100);
  if (style.glow) hemi.color.set(style.glow).lerp(new THREE.Color(FILL_COLOUR), 0.7);
  else hemi.color.set(FILL_COLOUR);
}

/**
 * Aims the key light so it covers the whole map and every wall can cast a shadow.
 * `floorY` is the current level's world height, `top` the world height of the top of the levels.
 */
export function aimSun(map, floorY, top) {
  const size = Math.max(map.w, map.h);
  const centre = new THREE.Vector3(map.w / 2, floorY, map.h / 2);
  sun.position.set(centre.x - size * 0.22, top + size * 1.3 + 12, centre.z - size * 0.32);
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
    far: size * 3 + 40 + (top - centre.y) * 2,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
}

/**
 * Gives the point light pool to the strongest `lights` (specs with a `level`) on and next to the
 * focus level; `offset` shifts their heights into world height.
 */
export function assignLights(lights, focus, offset) {
  const near = lights.filter((light) => Math.abs(light.level - focus) <= 1);
  near.sort(
    (a, b) =>
      Math.abs(a.level - focus) - Math.abs(b.level - focus) ||
      b.priority - a.priority ||
      b.intensity - a.intensity,
  );
  pool.forEach((light, i) => {
    const spec = near[i];
    light.userData.spec = spec || null;
    light.intensity = spec ? spec.intensity : 0;
    if (!spec) return;
    light.color.set(spec.color);
    light.distance = spec.distance;
    light.position.set(spec.x, spec.y + offset, spec.z);
  });
}

/** Bright daylight for looking around; dim, torch-lit for walking. */
export function lightForCamera(walking) {
  sun.intensity = walking ? 0.5 : 2.6;
  hemi.intensity = walking ? 0.3 : 1.4;
  torch.intensity = walking ? TORCH : 0;
}

/** Keeps the walker's torch just beside their eye. */
export function carryTorch(walker) {
  torch.position.set(walker.x + 0.15, walker.eye + 0.1, walker.z);
}

/** Flickers the point lights (and the torch while walking) at time t seconds. */
export function flickerLights(t, walking) {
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
  if (walking) torch.intensity = TORCH * (0.94 + 0.06 * Math.sin(t * 9) * Math.sin(t * 5.3));
}
