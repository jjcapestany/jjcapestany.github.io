/**
 * Turns a map's levels into 3D meshes, Minecraft style. 1 world unit = 1 square = 5 ft, so every
 * level is a layer of unit cubes: map x -> world x, map y -> world z, level z spans heights z..z+1.
 *
 *  - Rock squares are solid cubes. A face is drawn wherever a cube meets open space: walls, the
 *    rock top of a cut-away level, ceilings (undersides, rock.ceiling) over rooms. Below level 0 is bedrock.
 *  - A floor square sits on the cube below it. Liquids fill up from their floor like a block of
 *    water (deep water fills the level), with liquid sides wherever they stand higher than their
 *    neighbours. Pits sink into the cube below (with walls around the hollow). Grates are
 *    see-through bars over a hollow, or straight over the level below. With open space below, a
 *    floor is a thin slab (a bridge or balcony).
 *  - Open air over rock walks like plain floor; open air over open space is nothing.
 *  - Indoors, a rock roof caps the top level; outdoors it is open sky.
 *  - Stairs and ramps climb one level, from their square to the higher neighbour.
 *  - Web squares fill the space above them with cobweb sheets (webs.js).
 *  - Objects stand on their floor and fit the space above it: pillars and bars reach the ceiling,
 *    doors get wall above them up to the lower of the ceiling and the walls beside them, anything
 *    too tall shrinks to fit.
 * `cut` hides every level above it (the orbit camera's cut-away), so you can look into a level.
 * All quads that share a material are merged into one mesh.
 */
import * as THREE from "three";
import { ROCK, AIR, FLOOR } from "../data/terrain.js";
import { CLIMBING_OBJECTS, ROOM_NUMBER, TEXT_LABEL } from "../data/objects.js";
import { isOpen, elevationAt, parseCellKey, cellKey } from "../map/model.js";
import { levelCount, layerOf, levelView, isFloorTerrain } from "../map/levels.js";
import { walkAxis, objectPose } from "../map/orientation.js";
import {
  terrainMaterial,
  rockMaterials,
  objectMaterials,
  recipeFor,
  sinkOf,
  depthOf,
  TEXTURE_SQUARES,
} from "./materials.js";
import { createObjectModel } from "./objects3d.js";
import { buildWebs } from "./webs.js";

/** Bottom of the bedrock block under level 0. */
const BASE = -4;
/** Thickness of a floor with open space under it. */
const SLAB = 0.18;
const GRID_LIFT = 0.012;
/** Head room a walker needs, and how high it can step without stairs (one level). */
export const BODY_HEIGHT = 0.9;
export const MAX_STEP_UP = 1.05;

/** Collects quads for one material and turns them into a BufferGeometry. */
class QuadBatch {
  constructor() {
    this.positions = [];
    this.normals = [];
    this.uvs = [];
  }

  /** corners: four [x, y, z] around the quad; normal: [x, y, z]; uvs: four [u, v]. */
  add(corners, normal, uvs) {
    const [a, , c] = corners;
    const [ua, , uc] = uvs;
    let [, b, , d] = corners;
    let [, ub, , ud] = uvs;
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const cross = [
      e1[1] * e2[2] - e1[2] * e2[1],
      e1[2] * e2[0] - e1[0] * e2[2],
      e1[0] * e2[1] - e1[1] * e2[0],
    ];
    if (cross[0] * normal[0] + cross[1] * normal[1] + cross[2] * normal[2] < 0) {
      [b, d] = [d, b];
      [ub, ud] = [ud, ub];
    }
    for (const [p, uv] of [
      [a, ua],
      [b, ub],
      [c, uc],
      [a, ua],
      [c, uc],
      [d, ud],
    ]) {
      this.positions.push(p[0], p[1], p[2]);
      this.normals.push(normal[0], normal[1], normal[2]);
      this.uvs.push(uv[0], uv[1]);
    }
  }

  geometry() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(this.uvs, 2));
    geometry.computeBoundingSphere();
    return geometry;
  }
}

const T = TEXTURE_SQUARES;

/** A horizontal square at height y. */
const topQuad = (x0, z0, x1, z1, y) => [
  [
    [x0, y, z0],
    [x1, y, z0],
    [x1, y, z1],
    [x0, y, z1],
  ],
  [0, 1, 0],
  [
    [x0 / T, z0 / T],
    [x1 / T, z0 / T],
    [x1 / T, z1 / T],
    [x0 / T, z1 / T],
  ],
];

/** A vertical face along a square edge from (x0,z0) to (x1,z1), between heights y0 and y1. */
function sideQuad(x0, z0, x1, z1, y0, y1, normal) {
  const along0 = (x0 + z0) / T;
  const along1 = (x1 + z1) / T;
  return [
    [
      [x0, y0, z0],
      [x1, y0, z1],
      [x1, y1, z1],
      [x0, y1, z0],
    ],
    normal,
    [
      [along0, y0 / T],
      [along1, y0 / T],
      [along1, y1 / T],
      [along0, y1 / T],
    ],
  ];
}

/**
 * Stairs and ramps: which axis they climb along and the heights at their low and high ends.
 * They rise from this square's height towards a higher neighbour, or down to a lower one.
 */
function climbInfo(map, x, y, item, floorHeight) {
  const eastWest = walkAxis(map, x, y, item) === "horizontal";
  const [dx, dy] = eastWest ? [1, 0] : [0, 1];
  const here = floorHeight(x, y);
  const ahead = isOpen(map, x + dx, y + dy) ? floorHeight(x + dx, y + dy) : null;
  const behind = isOpen(map, x - dx, y - dy) ? floorHeight(x - dx, y - dy) : null;
  const highest = Math.max(ahead ?? -Infinity, behind ?? -Infinity);
  const lowest = Math.min(ahead ?? Infinity, behind ?? Infinity);
  if (highest > here) return { eastWest, low: here, high: highest, dir: highest === ahead ? 1 : -1 };
  if (lowest < here) return { eastWest, low: lowest, high: here, dir: lowest === ahead ? -1 : 1 };
  return { eastWest, low: here, high: here + 0.3, dir: 1 };
}

/** Fraction (0 at the low end, 1 at the high end) of a world point across a climbing square. */
function climbFraction(info, x, y, px, pz) {
  const t = info.eastWest ? px - x : pz - y;
  return info.dir > 0 ? t : 1 - t;
}

const STEP_RISE = 0.2;
const stepCount = (info) => Math.max(3, Math.min(14, Math.round((info.high - info.low) / STEP_RISE)));

/** Adds stair steps or a ramp slope for one square. */
function addClimb(batches, x, y, info, isRamp, treadMaterial, sideMaterial) {
  const tread = batches(treadMaterial);
  const side = batches(sideMaterial);
  const bottom = info.low - 0.02;
  // Local frame: s runs 0..1 from the low end to the high end, w runs 0..1 across.
  const point = (s, w, h) => {
    const along = info.dir > 0 ? s : 1 - s;
    return info.eastWest ? [x + along, h, y + w] : [x + w, h, y + along];
  };
  const alongNormal = (sign) => {
    const n = sign * info.dir;
    return info.eastWest ? [n, 0, 0] : [0, 0, n];
  };
  const acrossNormal = (sign) => (info.eastWest ? [0, 0, sign] : [sign, 0, 0]);
  const uvTop = (p) => [p[0] / T, p[2] / T];
  const uvSide = (p) => [(p[0] + p[2]) / T, p[1] / T];
  const quad = (batch, corners, normal, uv) => batch.add(corners, normal, corners.map(uv));

  if (isRamp) {
    const top = [
      point(0, 0, info.low),
      point(1, 0, info.high),
      point(1, 1, info.high),
      point(0, 1, info.low),
    ];
    const rise = info.high - info.low;
    const length = Math.hypot(1, rise);
    const slopeNormal = alongNormal(-rise / length).map((v, i) => (i === 1 ? 1 / length : v));
    quad(tread, top, slopeNormal, uvTop);
    for (const w of [0, 1]) {
      quad(
        side,
        [point(0, w, bottom), point(1, w, bottom), point(1, w, info.high), point(0, w, info.low)],
        acrossNormal(w ? 1 : -1),
        uvSide,
      );
    }
    quad(
      side,
      [point(1, 0, bottom), point(1, 1, bottom), point(1, 1, info.high), point(1, 0, info.high)],
      alongNormal(1),
      uvSide,
    );
    return;
  }

  const n = stepCount(info);
  const rise = (info.high - info.low) / n;
  for (let i = 0; i < n; i++) {
    const s0 = i / n;
    const s1 = (i + 1) / n;
    const h = info.low + rise * (i + 1);
    quad(tread, [point(s0, 0, h), point(s1, 0, h), point(s1, 1, h), point(s0, 1, h)], [0, 1, 0], uvTop);
    quad(
      side,
      [point(s0, 0, h - rise), point(s0, 1, h - rise), point(s0, 1, h), point(s0, 0, h)],
      alongNormal(-1),
      uvSide,
    );
    for (const w of [0, 1]) {
      quad(
        side,
        [point(s0, w, bottom), point(s1, w, bottom), point(s1, w, h), point(s0, w, h)],
        acrossNormal(w ? 1 : -1),
        uvSide,
      );
    }
  }
  quad(
    side,
    [point(1, 0, bottom), point(1, 1, bottom), point(1, 1, info.high), point(1, 0, info.high)],
    alongNormal(1),
    uvSide,
  );
}

/** Seeded random numbers so scattered props stay put between rebuilds. */
function seeded(x, y) {
  let s = (x * 73856093) ^ (y * 19349663) ^ 0x5bd1e995;
  return () => {
    s = Math.imul(s ^ (s >>> 15), 2246822507);
    s = Math.imul(s ^ (s >>> 13), 3266489909);
    return ((s ^= s >>> 16) >>> 0) / 4294967296;
  };
}

const SCATTER = {
  rubble: {
    count: [3, 6],
    geometry: () => new THREE.DodecahedronGeometry(0.11, 0),
    material: "rubble",
    size: [0.5, 1.4],
    squash: 0.6,
  },
  mushrooms: { count: [2, 5], geometry: mushroomGeometry, material: null, size: [0.6, 1.3], squash: 1 },
  crystals: {
    count: [1, 3],
    geometry: () => new THREE.OctahedronGeometry(0.07, 0),
    material: "crystal",
    size: [0.6, 1.4],
    squash: 2.2,
  },
};

/** A mushroom as two geometry groups (stem, cap) so one InstancedMesh draws both. */
function mushroomGeometry() {
  const stem = new THREE.CylinderGeometry(0.025, 0.035, 0.14, 6).translate(0, 0.07, 0);
  const cap = new THREE.SphereGeometry(0.08, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.13, 0);
  const geometry = mergeTwo(stem, cap);
  return geometry;
}

function mergeTwo(a, b) {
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

const scatterGeometries = {};

/** A horizontal square at height y facing down (a ceiling or the underside of a slab). */
const bottomQuad = (x0, z0, x1, z1, y) => {
  const [corners, , uvs] = topQuad(x0, z0, x1, z1, y);
  return [corners, [0, -1, 0], uvs];
};

const SIDES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** The vertical face on the edge of square (x, y) towards (dx, dy), between heights y0 and y1. */
function edgeQuad(x, y, dx, dy, y0, y1, normal) {
  if (dx) {
    const ex = dx > 0 ? x + 1 : x;
    return sideQuad(ex, y, ex, y + 1, y0, y1, normal);
  }
  const ey = dy > 0 ? y + 1 : y;
  return sideQuad(x, ey, x + 1, ey, y0, y1, normal);
}

/** Light sources from glowing liquids: one per patch of a few squares. */
function collectGlowLights(spots) {
  const buckets = new Map();
  const BUCKET = 6;
  for (const { x, y, level, surface, recipe } of spots) {
    const key = `${Math.floor(x / BUCKET)},${Math.floor(y / BUCKET)},${level},${recipe.glow}`;
    const bucket = buckets.get(key) || { x: 0, z: 0, y: 0, n: 0, color: recipe.glow, level };
    bucket.x += x + 0.5;
    bucket.z += y + 0.5;
    bucket.y += surface;
    bucket.n++;
    buckets.set(key, bucket);
  }
  const lights = [];
  for (const b of buckets.values()) {
    if (b.n < 3) continue;
    lights.push({
      x: b.x / b.n,
      y: b.y / b.n + 1.2,
      z: b.z / b.n,
      color: b.color,
      intensity: 4 + Math.min(10, b.n * 0.35),
      distance: 9,
      priority: 1,
      flicker: 0.15,
      level: b.level,
    });
  }
  return lights;
}

/** Height of each object model before fitting (measured once per type). */
const modelHeights = new Map();
function modelHeight(type, model) {
  if (!modelHeights.has(type)) modelHeights.set(type, new THREE.Box3().setFromObject(model).max.y);
  return modelHeights.get(type);
}

/**
 * Builds the meshes for a map's levels.
 * options: { cut: highest level shown (null = all, with the indoor roof), grid: boolean, style }
 * Returns { group, gridLines, groundAt(px, pz, feet), lights, animated, dispose() }.
 */
export function buildScene(map, { cut = null, grid = true, style }) {
  const group = new THREE.Group();
  const rock = rockMaterials(style);
  const objectMats = objectMaterials(style);
  const owned = [];
  const batchMap = new Map();
  const batches = (material) => {
    if (!batchMap.has(material)) batchMap.set(material, new QuadBatch());
    return batchMap.get(material);
  };
  const materials = new Map();
  const materialOf = (terrain) => {
    if (!materials.has(terrain)) materials.set(terrain, terrainMaterial(terrain, style));
    return materials.get(terrain);
  };

  const { w, h } = map;
  const depth = levelCount(map);
  const indoors = map.top !== "outdoors";
  const layers = Array.from({ length: depth }, (_, z) => layerOf(map, z));
  const inside = (x, y) => x >= 0 && y >= 0 && x < w && y < h;
  const shownLevel = (z) => cut === null || z <= cut;

  /** Solid rock at (x, y, z) in the world (outside the map is open, below level 0 is bedrock). */
  const solid = (x, y, z) => {
    if (!inside(x, y)) return false;
    if (z < 0) return true;
    if (z >= depth) return indoors;
    return layers[z].cells[y * w + x] === ROCK;
  };
  /** Solid and drawn: cut-away levels (and the roof, when cut) count as open. */
  const solidShown = (x, y, z) => solid(x, y, z) && (z < 0 || (z < depth ? shownLevel(z) : cut === null));
  /** The floor terrain of (x, y, z), or null: open air over rock walks like plain floor. */
  const floorAt = (x, y, z) => {
    if (!inside(x, y) || z < 0 || z >= depth) return null;
    const terrain = layers[z].cells[y * w + x];
    if (isFloorTerrain(terrain)) return terrain;
    return terrain === AIR && solid(x, y, z - 1) ? FLOOR : null;
  };
  /** Floors on the level above the cut show only where they sit on rock (ledges, not ceilings). */
  const floorShown = (x, y, z) => cut === null || z <= cut || (z === cut + 1 && solid(x, y, z - 1));

  const views = new Map();
  const viewOf = (z) => {
    if (!views.has(z)) views.set(z, levelView(map, z));
    return views.get(z);
  };

  // Every floor square: where its surface is, what fills under it, any stairs.
  const floors = [];
  const floorGrid = Array.from({ length: depth }, () => new Array(w * h));
  for (let z = 0; z < depth; z++) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const terrain = floorAt(x, y, z);
        if (terrain === null) continue;
        const supported = solid(x, y, z - 1);
        let room = 0;
        while (supported && room < 4 && solid(x, y, z - 1 - room)) room++;
        const recipe = recipeFor(terrain);
        // rim: the bottom of a pit's (or grate's) hollow; surface: what you see on top.
        const sink = supported ? Math.min(sinkOf(terrain), room - 0.05) : 0;
        const liquid = depthOf(terrain);
        const rim = z - sink;
        const surface = recipe.see ? z : rim + liquid;
        const floor = { x, y, z, terrain, recipe, supported, surface, rim, liquid, climb: null };
        const item = layers[z].obj[cellKey(x, y)];
        if (item && CLIMBING_OBJECTS.has(item.t)) {
          const view = viewOf(z);
          const height = (vx, vy) => z + elevationAt(view, vx, vy);
          floor.climb = { ...climbInfo(view, x, y, item, height), ramp: item.t === "ramp" };
        }
        // Walk on grates and on the bed of liquids; fall into pits.
        floor.walk = recipe.see ? z : rim;
        floors.push(floor);
        floorGrid[z][y * w + x] = floor;
      }
    }
  }
  const floorRecord = (x, y, z) =>
    inside(x, y) && z >= 0 && z < depth ? floorGrid[z][y * w + x] : undefined;

  // Solid cubes: a face wherever a shown cube meets open (or cut-away) space.
  for (let z = 0; z < depth; z++) {
    if (!shownLevel(z)) continue;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!solid(x, y, z)) continue;
        const above = floorRecord(x, y, z + 1);
        const aboveShown = above && floorShown(x, y, z + 1);
        if (!solidShown(x, y, z + 1) && !aboveShown)
          batches(rock.top).add(...topQuad(x, y, x + 1, y + 1, z + 1));
        if (z > 0 && !solid(x, y, z - 1)) batches(rock.ceiling).add(...bottomQuad(x, y, x + 1, y + 1, z));
        // Stairs going down into a lower level cover the sides of the cube under them.
        if (above?.climb && above.climb.low < z + 1 - 1e-3) continue;
        // Every side of a block is rock (the floor-coloured cliff stone read as floor on ledges).
        for (const [dx, dy] of SIDES) {
          if (solidShown(x + dx, y + dy, z)) continue;
          batches(rock.wall).add(...edgeQuad(x, y, dx, dy, z, z + 1, [dx, 0, dy]));
        }
      }
    }
  }

  // Bedrock under the map.
  batches(rock.wall).add(...sideQuad(0, 0, w, 0, BASE, 0, [0, 0, -1]));
  batches(rock.wall).add(...sideQuad(0, h, w, h, BASE, 0, [0, 0, 1]));
  batches(rock.wall).add(...sideQuad(0, 0, 0, h, BASE, 0, [-1, 0, 0]));
  batches(rock.wall).add(...sideQuad(w, 0, w, h, BASE, 0, [1, 0, 0]));
  batches(rock.ceiling).add(...bottomQuad(0, 0, w, h, BASE));

  // Indoors, the roof over the top level: ceilings over its open squares and a lid seen from above.
  if (cut === null && indoors) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!solid(x, y, depth - 1)) batches(rock.ceiling).add(...bottomQuad(x, y, x + 1, y + 1, depth));
      }
    }
    batches(rock.top).add(...topQuad(0, 0, w, h, depth));
  }

  // Floors: surfaces, liquids, the walls of pit hollows, slabs, stairs.
  const bedMaterial = objectMats.leather;
  for (const floor of floors) {
    const { x, y, z, terrain, recipe, supported, surface, rim, liquid, climb } = floor;
    if (!floorShown(x, y, z)) continue;
    const material = materialOf(terrain);
    if (climb) addClimb(batches, x, y, climb, climb.ramp, material, rock.cliff);
    else if (recipe.see) {
      // Grating: bars at floor height; under them a dark hollow, or the level below.
      batches(material).add(...topQuad(x, y, x + 1, y + 1, z));
      if (supported) batches(rock.ceiling).add(...topQuad(x, y, x + 1, y + 1, rim));
    } else if (liquid) {
      // A body of liquid standing on its floor: a dark bed under see-through ones, the surface on
      // top, and liquid sides wherever the neighbour's ground or liquid is lower.
      if (recipe.opacity) batches(bedMaterial).add(...topQuad(x, y, x + 1, y + 1, rim + 0.002));
      batches(material).add(...topQuad(x, y, x + 1, y + 1, surface));
      for (const [dx, dy] of SIDES) {
        if (solid(x + dx, y + dy, z)) continue;
        const next = floorRecord(x + dx, y + dy, z);
        const low = Math.max(rim, next?.liquid ? next.surface : next ? next.rim : rim);
        if (low < surface - 1e-4) batches(material).add(...edgeQuad(x, y, dx, dy, low, surface, [dx, 0, dy]));
      }
    } else batches(material).add(...topQuad(x, y, x + 1, y + 1, surface));

    if (supported) {
      if (rim > z - 1e-3) continue;
      // The walls of a hollow sunk into the rock (pits, under grates).
      for (const [dx, dy] of SIDES) {
        const nx = x + dx;
        const ny = y + dy;
        let top;
        if (!inside(nx, ny)) top = z;
        else if (!solid(nx, ny, z - 1))
          continue; // that side is the face of the cube below
        else top = floorRecord(nx, ny, z)?.rim ?? z;
        if (top > rim + 1e-4) batches(rock.cliff).add(...edgeQuad(x, y, dx, dy, rim, top, [-dx, 0, -dy]));
      }
      continue;
    }
    // Grates over open space are just the bars.
    if (recipe.see) continue;
    // A slab: underside, and edges where nothing continues it.
    batches(rock.ceiling).add(...bottomQuad(x, y, x + 1, y + 1, z - SLAB));
    for (const [dx, dy] of SIDES) {
      if (solid(x + dx, y + dy, z - 1) || floorRecord(x + dx, y + dy, z)) continue;
      batches(rock.cliff).add(...edgeQuad(x, y, dx, dy, z - SLAB, z, [dx, 0, dy]));
    }
  }

  for (const [material, batch] of batchMap) {
    const geometry = batch.geometry();
    owned.push(geometry);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    mesh.castShadow = [rock.wall, rock.cliff, rock.top, rock.ceiling].includes(material);
    if (material.transparent) mesh.renderOrder = 1;
    mesh.userData.pickable = true;
    group.add(mesh);
  }

  // Grid lines over every shown floor (they are the play grid).
  const gridLines = new THREE.Group();
  {
    const points = [];
    const line = (x0, z0, x1, z1, y) => points.push(x0, y, z0, x1, y, z1);
    for (const { x, y, z, surface, climb } of floors) {
      if (climb || !floorShown(x, y, z)) continue;
      const top = surface + GRID_LIFT;
      line(x, y, x + 1, y, top);
      line(x, y, x, y + 1, top);
      const right = floorRecord(x + 1, y, z);
      const below = floorRecord(x, y + 1, z);
      if (!right || right.climb || right.surface !== surface) line(x + 1, y, x + 1, y + 1, top);
      if (!below || below.climb || below.surface !== surface) line(x, y + 1, x + 1, y + 1, top);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    owned.push(geometry);
    const material = new THREE.LineBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    });
    owned.push(material);
    gridLines.add(new THREE.LineSegments(geometry, material));
    gridLines.visible = grid;
    group.add(gridLines);
  }

  // Scattered props on rubble, mushroom and crystal squares.
  const scatterSpots = { rubble: [], mushrooms: [], crystals: [] };
  for (const floor of floors) {
    const kind = floor.recipe.scatter;
    if (
      kind &&
      !floor.climb &&
      floorShown(floor.x, floor.y, floor.z) &&
      !layers[floor.z].obj[cellKey(floor.x, floor.y)]
    )
      scatterSpots[kind].push(floor);
  }
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const euler = new THREE.Euler();
  for (const kind in scatterSpots) {
    const spots = scatterSpots[kind];
    if (!spots.length) continue;
    const spec = SCATTER[kind];
    scatterGeometries[kind] ||= spec.geometry();
    const transforms = [];
    for (const { x, y, z, surface } of spots) {
      const random = seeded(x + z * 101, y);
      const count = spec.count[0] + Math.floor(random() * (spec.count[1] - spec.count[0] + 1));
      for (let i = 0; i < count; i++) {
        const size = spec.size[0] + random() * (spec.size[1] - spec.size[0]);
        euler.set(
          kind === "crystals" ? (random() - 0.5) * 0.6 : random() * 6,
          random() * 6,
          kind === "crystals" ? (random() - 0.5) * 0.6 : random() * 6,
        );
        quaternion.setFromEuler(euler);
        matrix.compose(
          new THREE.Vector3(
            x + 0.12 + random() * 0.76,
            surface + (kind === "rubble" ? 0.03 : 0),
            y + 0.12 + random() * 0.76,
          ),
          quaternion,
          new THREE.Vector3(size, size * spec.squash, size),
        );
        transforms.push(matrix.clone());
      }
    }
    const material = spec.material
      ? objectMats[spec.material]
      : [objectMats.mushroomStem, objectMats.mushroomCap];
    const mesh = new THREE.InstancedMesh(scatterGeometries[kind], material, transforms.length);
    transforms.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.castShadow = kind !== "crystals";
    mesh.receiveShadow = true;
    group.add(mesh);
    owned.push({ dispose: () => mesh.dispose() });
  }

  /** Open space above the floor at (x, y, z) up to the ceiling, in levels (Infinity under the sky). */
  const headroom = (x, y, z) => {
    for (let k = 1; ; k++) {
      if (z + k >= depth) return indoors ? depth - z : Infinity;
      const terrain = layers[z + k].cells[y * w + x];
      if (terrain === ROCK) return k;
      if (terrain !== AIR) return k - SLAB;
    }
  };
  // Cobwebs fill the space over Web squares, up to the ceiling (at most 10 ft).
  {
    const spots = [];
    for (const floor of floors) {
      if (!floor.recipe.webs || floor.climb || !floorShown(floor.x, floor.y, floor.z)) continue;
      const top = floor.z + Math.min(headroom(floor.x, floor.y, floor.z), 2);
      spots.push({ ...floor, height: top - floor.surface - 0.02 });
    }
    const webs = buildWebs(spots, solidShown, (x, y, z) => floorRecord(x, y, z)?.recipe.webs);
    if (webs) {
      group.add(webs);
      owned.push(webs.geometry);
    }
  }

  /** How high the rock beside (x, y) rises above level z, up to `limit`. */
  const wallHeight = (x, y, z, limit) => {
    let k = 0;
    while (k < limit && solid(x, y, z + k) && (z + k < depth || indoors)) k++;
    return k;
  };

  // Objects, fitted to the room they stand in.
  const animated = [];
  const glowSpots = [];
  for (const floor of floors) {
    if (floor.recipe.glow && (floor.recipe.glowK ?? 1) >= 1.5 && floorShown(floor.x, floor.y, floor.z))
      glowSpots.push({ ...floor, level: floor.z });
  }
  const lights = collectGlowLights(glowSpots);
  for (let z = 0; z < depth; z++) {
    for (const key in layers[z].obj) {
      const item = layers[z].obj[key];
      if (item.t === ROOM_NUMBER || item.t === TEXT_LABEL || CLIMBING_OBJECTS.has(item.t)) continue;
      const { x, y } = parseCellKey(key);
      if (!floorRecord(x, y, z) || !floorShown(x, y, z)) continue;
      const model = createObjectModel(item.t, objectMats, rock);
      if (!model) continue;
      const pose = objectPose(viewOf(z), x, y, item);
      const holder = new THREE.Group();
      holder.add(model);
      holder.position.set(x + 0.5, z, y + 0.5);
      holder.rotation.y = (-pose.quarterTurns * Math.PI) / 2;
      holder.userData.cell = { x, y, level: z };
      fitObject(item.t, model, holder, x, y, z, pose);
      group.add(holder);
      holder.traverse((part) => {
        if (part.userData.anim) animated.push(part);
        if (part.userData.light) {
          const world = new THREE.Vector3();
          part.updateWorldMatrix(true, false);
          part.getWorldPosition(world);
          lights.push({ ...part.userData.light, x: world.x, y: world.y, z: world.z, level: z });
        }
      });
    }
  }

  /** Pillars and bars reach the ceiling, doors get wall above them, tall things shrink to fit. */
  function fitObject(type, model, holder, x, y, z, pose) {
    const room = headroom(x, y, z);
    const tall = modelHeight(type, model);
    if (type === "pillar" && room < 9) {
      model.scale.y = room / tall;
      return;
    }
    if (type === "bars" && room <= 4) {
      model.scale.y = room / tall;
      return;
    }
    if (type === "door" || type === "secret") {
      // The door spans east-west before turning: its sides are the squares it is set between.
      const [sx, sy] = pose.quarterTurns % 2 ? [0, 1] : [1, 0];
      const limit = Math.min(room, 8);
      const sides = Math.min(wallHeight(x - sx, y - sy, z, limit), wallHeight(x + sx, y + sy, z, limit));
      const top = Math.min(room, sides || Math.min(room, tall));
      if (type === "secret") {
        model.scale.y = top / tall;
        return;
      }
      if (tall > room * 0.98) model.scale.y = (room * 0.98) / tall;
      const doorTop = tall * model.scale.y;
      if (top - doorTop > 0.02) {
        const lintel = new THREE.Mesh(
          new THREE.BoxGeometry(1, top - doorTop, 0.5).translate(0, (top + doorTop) / 2, 0),
          rock.wall,
        );
        lintel.castShadow = lintel.receiveShadow = true;
        owned.push(lintel.geometry);
        holder.add(lintel);
      }
      return;
    }
    if (tall > room * 0.96) model.scale.setScalar((room * 0.96) / tall);
  }

  // Walking: per square, the surfaces you can stand on and the solid spans that block you.
  const columns = new Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const surfaces = [];
      const spans = [[-Infinity, 0]];
      for (let z = 0; z < depth; z++) {
        const floor = floorGrid[z][y * w + x];
        if (floor) {
          surfaces.push(floor);
          // A sunken floor hollows out the top of what is under it.
          const lowest = floor.climb ? floor.climb.low : floor.walk;
          if (floor.supported) spans[spans.length - 1][1] = Math.min(spans[spans.length - 1][1], lowest);
          else spans.push([z - (floor.recipe.see ? 0.02 : SLAB), z]);
        }
        if (layers[z].cells[y * w + x] === ROCK) {
          const last = spans[spans.length - 1];
          if (last[1] >= z - 1e-6 && last[1] <= z + 1e-6 && last[0] < z) last[1] = z + 1;
          else spans.push([z, z + 1]);
        }
      }
      if (indoors) spans.push([depth, Infinity]);
      surfaces.reverse();
      columns[y * w + x] = { surfaces, spans };
    }
  }

  /** Where you stand at (px, pz) coming from height `feet`: the highest floor you can step to. */
  const groundAt = (px, pz, feet) => {
    const x = Math.floor(px);
    const y = Math.floor(pz);
    if (!inside(x, y)) return null;
    const { surfaces, spans } = columns[y * w + x];
    for (const floor of surfaces) {
      let height = floor.walk;
      if (floor.climb) {
        const t = Math.max(0, Math.min(1, climbFraction(floor.climb, x, y, px, pz)));
        height = floor.climb.low + (floor.climb.high - floor.climb.low) * t;
      }
      if (height > feet + MAX_STEP_UP) continue;
      const top = Math.max(height, feet) + BODY_HEIGHT;
      if (spans.some(([a, b]) => a < top - 1e-3 && b > height + 1e-3)) continue;
      return height;
    }
    return null;
  };

  return {
    group,
    gridLines,
    groundAt,
    lights,
    animated,
    dispose() {
      for (const item of owned) item.dispose();
    },
  };
}
