/**
 * Small props scattered over rubble, mushroom, crystal, tall grass, treasure and spike squares (terrain
 * recipe `scatter`):
 * one instanced mesh per kind, placed by a seeded random per square so they stay put between rebuilds.
 */
import * as THREE from "three";
import { cellKey } from "../map/squares.js";
import { seededRandom } from "./seeded-random.js";

/**
 * count: props per square [min, max]; size: scale [min, max]; squash: height / width;
 * material: key into objectMaterials (null: the mushroom's stem and cap);
 * tilt: how far a prop leans from upright, in radians (omitted: tumbles any way); lift: raise above the floor.
 */
const SCATTER = {
  rubble: {
    count: [3, 6],
    geometry: () => new THREE.DodecahedronGeometry(0.11, 0),
    material: "rubble",
    size: [0.5, 1.4],
    squash: 0.6,
    lift: 0.03,
  },
  mushrooms: {
    count: [2, 5],
    geometry: mushroomGeometry,
    material: null,
    size: [0.6, 1.3],
    squash: 1,
    tilt: 0.3,
  },
  crystals: {
    count: [1, 3],
    geometry: () => new THREE.OctahedronGeometry(0.07, 0),
    material: "crystal",
    size: [0.6, 1.4],
    squash: 2.2,
    tilt: 0.6,
  },
  // Thin blades about 2-3 ft tall, in clumps.
  grass: {
    count: [26, 38],
    geometry: () => new THREE.ConeGeometry(0.018, 0.5, 3).translate(0, 0.25, 0),
    material: "grassBlade",
    size: [0.7, 1.3],
    squash: 1,
    tilt: 0.5,
  },
  coins: {
    count: [10, 18],
    geometry: () => new THREE.CylinderGeometry(0.035, 0.035, 0.008, 10),
    material: "gold",
    size: [0.8, 1.2],
    squash: 1,
    tilt: 0.7,
    lift: 0.01,
  },
  spikes: {
    count: [6, 9],
    geometry: () => new THREE.ConeGeometry(0.03, 0.28, 6).translate(0, 0.14, 0),
    material: "spike",
    size: [0.8, 1.2],
    squash: 1,
    tilt: 0.15,
  },
};

/** Geometry per kind, made once and shared by every scene. */
const geometries = {};

/** A mushroom as two geometry groups (stem, cap) so one InstancedMesh draws both. */
function mushroomGeometry() {
  const stem = new THREE.CylinderGeometry(0.025, 0.035, 0.14, 6).translate(0, 0.07, 0);
  const cap = new THREE.SphereGeometry(0.08, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.13, 0);
  return mergeAsGroups(stem, cap);
}

/** Joins two geometries into one, each its own group (material 0 and 1). */
function mergeAsGroups(a, b) {
  const geometry = new THREE.BufferGeometry();
  const ai = a.index ? a.toNonIndexed() : a;
  const bi = b.index ? b.toNonIndexed() : b;
  for (const name of ["position", "normal", "uv"]) {
    const merged = new Float32Array(ai.attributes[name].array.length + bi.attributes[name].array.length);
    merged.set(ai.attributes[name].array);
    merged.set(bi.attributes[name].array, ai.attributes[name].array.length);
    geometry.setAttribute(name, new THREE.BufferAttribute(merged, ai.attributes[name].itemSize));
  }
  const split = ai.attributes.position.count;
  geometry.addGroup(0, split, 0);
  geometry.addGroup(split, bi.attributes.position.count, 1);
  return geometry;
}

const random = (x, y, z) => seededRandom(((x + z * 101) * 73856093) ^ (y * 19349663) ^ 0x5bd1e995);

/** Where each prop goes on its squares, as instance matrices. */
function propTransforms(kind, spec, spots) {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const transforms = [];
  for (const { x, y, z, surface } of spots) {
    const next = random(x, y, z);
    const count = spec.count[0] + Math.floor(next() * (spec.count[1] - spec.count[0] + 1));
    for (let i = 0; i < count; i++) {
      const size = spec.size[0] + next() * (spec.size[1] - spec.size[0]);
      const tilt = () => (spec.tilt === undefined ? next() * 6 : (next() - 0.5) * spec.tilt);
      euler.set(tilt(), next() * 6, tilt());
      quaternion.setFromEuler(euler);
      matrix.compose(
        new THREE.Vector3(x + 0.12 + next() * 0.76, surface + (spec.lift || 0), y + 0.12 + next() * 0.76),
        quaternion,
        new THREE.Vector3(size, size * spec.squash, size),
      );
      transforms.push(matrix.clone());
    }
  }
  return transforms;
}

/** Adds the scattered props of every shown floor (squares with an object get none) to `group`. */
export function addScatter(world, group, objectMats, owned) {
  const spots = Object.fromEntries(Object.keys(SCATTER).map((kind) => [kind, []]));
  for (const floor of world.floors) {
    const kind = floor.recipe.scatter;
    if (kind && world.isPlainShown(floor) && !world.layers[floor.z].obj[cellKey(floor.x, floor.y)])
      spots[kind].push(floor);
  }
  for (const kind in spots) {
    if (!spots[kind].length) continue;
    const spec = SCATTER[kind];
    geometries[kind] ||= spec.geometry();
    const transforms = propTransforms(kind, spec, spots[kind]);
    const material = spec.material
      ? objectMats[spec.material]
      : [objectMats.mushroomStem, objectMats.mushroomCap];
    const mesh = new THREE.InstancedMesh(geometries[kind], material, transforms.length);
    transforms.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.castShadow = kind !== "crystals" && kind !== "coins";
    mesh.receiveShadow = true;
    group.add(mesh);
    owned.push({ dispose: () => mesh.dispose() });
  }
}
