/** Grid lines over every shown floor in 3D: they are the play grid, as in the 2D map. */
import * as THREE from "three";

/** How far the lines float above the floor, so they don't flicker against it. */
const GRID_LIFT = 0.012;

/** A group of line segments over the shown floors; `owned` collects what the caller disposes. */
export function buildGridLines(world, visible, owned) {
  const points = [];
  const line = (x0, z0, x1, z1, y) => points.push(x0, y, z0, x1, y, z1);
  for (const floor of world.floors) {
    if (!world.isPlainShown(floor)) continue;
    const { x, y, z, surface } = floor;
    const top = surface + GRID_LIFT;
    line(x, y, x + 1, y, top);
    line(x, y, x, y + 1, top);
    // The far edges, unless the next square draws them as its near edges.
    const right = world.floorAt(x + 1, y, z);
    const below = world.floorAt(x, y + 1, z);
    if (!right || right.climb || right.surface !== surface) line(x + 1, y, x + 1, y + 1, top);
    if (!below || below.climb || below.surface !== surface) line(x, y + 1, x + 1, y + 1, top);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  const material = new THREE.LineBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
  });
  owned.push(geometry, material);
  const gridLines = new THREE.Group();
  gridLines.add(new THREE.LineSegments(geometry, material));
  gridLines.visible = visible;
  return gridLines;
}
