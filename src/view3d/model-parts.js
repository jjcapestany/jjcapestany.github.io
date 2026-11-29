/**
 * Building blocks for the object models (objects3d.js): shared geometry (made once per shape) and
 * mesh parts that cast and receive shadows.
 */
import * as THREE from "three";

const geometryCache = new Map();
/** Shared geometry, created once per shape. */
export function geo(key, create) {
  if (!geometryCache.has(key)) geometryCache.set(key, create());
  return geometryCache.get(key);
}

/** A mesh at (x, y, z) that casts and receives shadows. */
export function part(geometry, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export const box = (w, h, d) => geo(`box${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
export const cyl = (top, bottom, h, segments = 16, open = false) =>
  geo(
    `cyl${top},${bottom},${h},${segments},${open}`,
    () => new THREE.CylinderGeometry(top, bottom, h, segments, 1, open),
  );
export const sphere = (r, w = 16, h = 12) =>
  geo(`sph${r},${w},${h}`, () => new THREE.SphereGeometry(r, w, h));
export const cone = (r, h, segments = 12) =>
  geo(`cone${r},${h},${segments}`, () => new THREE.ConeGeometry(r, h, segments));

/**
 * A flickering flame (userData.anim "flame") at height y, `scale` times the size of a brazier's.
 * With `light`, an anchor above it asks the viewer for a point light ({ color, intensity, ... }).
 */
export function flame(m, scale, y, light) {
  const outer = part(cone(0.16, 0.48, 10), m.flame, 0, y + 0.22 * scale, 0);
  outer.scale.setScalar(scale);
  outer.castShadow = false;
  outer.userData.anim = "flame";
  const inner = part(cone(0.08, 0.3, 8), m.flame, 0, y + 0.14 * scale, 0);
  inner.scale.setScalar(scale);
  inner.castShadow = false;
  inner.userData.anim = "flame";
  const group = new THREE.Group();
  group.add(outer, inner);
  if (light) {
    const anchor = new THREE.Object3D();
    anchor.position.set(0, y + 0.4 * scale, 0);
    anchor.userData.light = light;
    group.add(anchor);
  }
  return group;
}
