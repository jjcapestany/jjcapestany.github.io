/**
 * Turns a map into 3D meshes. 1 world unit = 1 square (5 ft); map x -> world x, map y -> world z,
 * height is world y.
 *
 * Every square gets a top height: open squares sit at their elevation (liquids and pits a little
 * or a lot lower), rock rises to the wall height. Vertical faces are added wherever two neighbours
 * differ: rock walls where the higher side is rock, cliffs where it is open ground. Stairs and ramps
 * replace their square's floor with steps or a slope between the heights on either side.
 * All quads that share a material are merged into one mesh.
 */
import * as THREE from "three";
import { ROCK } from "../data/terrain.js";
import { CLIMBING_OBJECTS, ROOM_NUMBER, TEXT_LABEL } from "../data/objects.js";
import { terrainAt, isOpen, elevationAt, parseCellKey, inBounds, cellKey } from "../map/model.js";
import { walkAxis, objectPose } from "../map/orientation.js";
import {
  terrainMaterial,
  rockMaterials,
  objectMaterials,
  recipeFor,
  sinkOf,
  TEXTURE_SQUARES,
} from "./materials.js";
import { createObjectModel } from "./objects3d.js";

export const WALL_HEIGHT = { full: 2.4, low: 0.45 };
/** Bottom of the block the map is cut from. */
const BASE = -4;
/** Liquids get a dark bed this far below their surface so they never show the void. */
const BED_DEPTH = 0.4;
const GRID_LIFT = 0.012;

/** Height of an elevation level in squares. */
export const levelHeight = (map, level) => (level * map.elevStep) / 5;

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

/** Light sources found on the map: braziers, portals and pools of glowing liquid. */
function collectGlowLights(map, surface) {
  const lights = [];
  const buckets = new Map();
  const BUCKET = 6;
  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < map.w; x++) {
      const recipe = recipeFor(terrainAt(map, x, y));
      if (!recipe.glow || (recipe.glowK ?? 1) < 1.5) continue;
      const key = `${Math.floor(x / BUCKET)},${Math.floor(y / BUCKET)},${recipe.glow}`;
      const bucket = buckets.get(key) || { x: 0, z: 0, y: 0, n: 0, color: recipe.glow };
      bucket.x += x + 0.5;
      bucket.z += y + 0.5;
      bucket.y += surface(x, y);
      bucket.n++;
      buckets.set(key, bucket);
    }
  }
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
    });
  }
  return lights;
}

/**
 * Builds the meshes for a map.
 * options: { walls: "full" | "low", grid: boolean, style }
 * Returns { group, groundAt(px, pz), lights, animated, size, dispose() }.
 */
export function buildScene(map, { walls = "full", grid = true, style }) {
  const group = new THREE.Group();
  const rock = rockMaterials(style);
  const objectMats = objectMaterials(style);
  const owned = [];
  const batchMap = new Map();
  const batches = (material) => {
    if (!batchMap.has(material)) batchMap.set(material, new QuadBatch());
    return batchMap.get(material);
  };

  const floorHeight = (x, y) => levelHeight(map, elevationAt(map, x, y));
  const surface = (x, y) => floorHeight(x, y) - sinkOf(terrainAt(map, x, y));
  const bedded = (terrain) => recipeFor(terrain).opacity;

  let highestFloor = 0;
  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < map.w; x++)
      if (isOpen(map, x, y)) highestFloor = Math.max(highestFloor, floorHeight(x, y));
  }
  const fullTop = highestFloor + WALL_HEIGHT.full;

  // Top height of every square, plus the climbing squares.
  const heights = new Float32Array(map.w * map.h);
  const climbGrid = new Array(map.w * map.h);
  let anyClimb = false;
  for (const key in map.obj) {
    const item = map.obj[key];
    if (!CLIMBING_OBJECTS.has(item.t)) continue;
    const { x, y } = parseCellKey(key);
    if (!inBounds(map, x, y) || !isOpen(map, x, y)) continue;
    climbGrid[y * map.w + x] = { ...climbInfo(map, x, y, item, floorHeight), ramp: item.t === "ramp" };
    anyClimb = true;
  }
  const climbAt = (x, y) => (inBounds(map, x, y) ? climbGrid[y * map.w + x] : undefined);
  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < map.w; x++) {
      const i = y * map.w + x;
      const terrain = terrainAt(map, x, y);
      if (terrain !== ROCK) {
        heights[i] = surface(x, y) - (bedded(terrain) ? BED_DEPTH : 0);
        continue;
      }
      if (walls === "full") {
        heights[i] = fullTop;
        continue;
      }
      let near = -Infinity;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++)
          if (isOpen(map, x + dx, y + dy)) near = Math.max(near, floorHeight(x + dx, y + dy));
      }
      heights[i] = (near === -Infinity ? 0 : near) + WALL_HEIGHT.low;
    }
  }

  /** Height a square presents to a neighbour whose top is at `other` (climbing squares vary). */
  const heightFacing = (x, y, other) => {
    if (!inBounds(map, x, y)) return BASE;
    const climb = climbAt(x, y);
    if (!climb) return heights[y * map.w + x];
    return other >= climb.high ? climb.low : climb.high;
  };
  const crossesClimb = (ax, ay, bx, by) => {
    if (!anyClimb) return false;
    const eastWest = ay === by;
    const a = climbAt(ax, ay);
    const b = climbAt(bx, by);
    const along = (a && a.eastWest === eastWest) || (b && b.eastWest === eastWest);
    return Boolean(along) && isOpen(map, ax, ay) && isOpen(map, bx, by);
  };

  /** Adds the vertical face on the edge between squares a and b (either may be outside the map). */
  const addEdge = (ax, ay, bx, by) => {
    if (crossesClimb(ax, ay, bx, by)) return;
    const rawA = inBounds(map, ax, ay) ? heights[ay * map.w + ax] : BASE;
    const rawB = inBounds(map, bx, by) ? heights[by * map.w + bx] : BASE;
    const ha = heightFacing(ax, ay, rawB);
    const hb = heightFacing(bx, by, rawA);
    if (Math.abs(ha - hb) < 1e-4) return;
    const [hx, hy, low, high] = ha > hb ? [ax, ay, hb, ha] : [bx, by, ha, hb];
    const material = inBounds(map, hx, hy) && !isOpen(map, hx, hy) ? rock.wall : rock.cliff;
    const towardLow = ha > hb ? [bx - ax, 0, by - ay] : [ax - bx, 0, ay - by];
    // The shared edge: vertical between left/right neighbours, horizontal between top/bottom ones.
    const ex = Math.max(ax, bx);
    const ey = Math.max(ay, by);
    const quad =
      ay === by
        ? sideQuad(ex, ay, ex, ay + 1, low, high, towardLow)
        : sideQuad(ax, ey, ax + 1, ey, low, high, towardLow);
    batches(material).add(...quad);
  };

  for (let y = -1; y < map.h; y++) {
    for (let x = -1; x < map.w; x++) {
      if (y >= 0) addEdge(x, y, x + 1, y);
      if (x >= 0) addEdge(x, y, x, y + 1);
    }
  }
  // Underside skirt so the block looks solid from below the horizon.
  batches(rock.top).add(...topQuad(0, 0, map.w, map.h, BASE));

  // Tops: floors, liquid beds, rock, stairs.
  const bedMaterial = objectMats.leather;
  const materials = new Map();
  const materialOf = (terrain) => {
    if (!materials.has(terrain)) materials.set(terrain, terrainMaterial(terrain, style));
    return materials.get(terrain);
  };
  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < map.w; x++) {
      const terrain = terrainAt(map, x, y);
      if (terrain === ROCK) {
        // One strip per run of rock at the same height.
        const h = heights[y * map.w + x];
        let end = x + 1;
        while (end < map.w && terrainAt(map, end, y) === ROCK && heights[y * map.w + end] === h) end++;
        batches(rock.top).add(...topQuad(x, y, end, y + 1, h));
        x = end - 1;
        continue;
      }
      const material = materialOf(terrain);
      const climb = climbAt(x, y);
      if (climb) {
        addClimb(batches, x, y, climb, climb.ramp, material, rock.cliff);
        continue;
      }
      batches(material).add(...topQuad(x, y, x + 1, y + 1, surface(x, y)));
      if (bedded(terrain))
        batches(bedMaterial).add(...topQuad(x, y, x + 1, y + 1, surface(x, y) - BED_DEPTH));
    }
  }

  for (const [material, batch] of batchMap) {
    const geometry = batch.geometry();
    owned.push(geometry);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    mesh.castShadow = material === rock.wall || material === rock.cliff || material === rock.top;
    if (material.transparent) mesh.renderOrder = 1;
    mesh.userData.pickable = true;
    group.add(mesh);
  }

  // Grid lines over open ground (they are the play grid).
  const gridLines = new THREE.Group();
  {
    const points = [];
    const top = (x, y) => surface(x, y) + GRID_LIFT;
    const line = (x0, z0, x1, z1, h) => points.push(x0, h, z0, x1, h, z1);
    for (let y = 0; y < map.h; y++) {
      for (let x = 0; x < map.w; x++) {
        if (!isOpen(map, x, y) || climbAt(x, y)) continue;
        const h = top(x, y);
        line(x, y, x + 1, y, h);
        line(x, y, x, y + 1, h);
        const right = isOpen(map, x + 1, y) && !climbAt(x + 1, y) ? top(x + 1, y) : null;
        const below = isOpen(map, x, y + 1) && !climbAt(x, y + 1) ? top(x, y + 1) : null;
        if (right !== h) line(x + 1, y, x + 1, y + 1, h);
        if (below !== h) line(x, y + 1, x + 1, y + 1, h);
      }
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
  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < map.w; x++) {
      const kind = recipeFor(terrainAt(map, x, y)).scatter;
      if (kind && !map.obj[cellKey(x, y)]) scatterSpots[kind].push([x, y]);
    }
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
    for (const [x, y] of spots) {
      const random = seeded(x, y);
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
            surface(x, y) + (kind === "rubble" ? 0.03 : 0),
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

  // Objects.
  const animated = [];
  const lights = collectGlowLights(map, surface);
  for (const key in map.obj) {
    const item = map.obj[key];
    if (item.t === ROOM_NUMBER || item.t === TEXT_LABEL || CLIMBING_OBJECTS.has(item.t)) continue;
    const { x, y } = parseCellKey(key);
    if (!inBounds(map, x, y) || !isOpen(map, x, y)) continue;
    const model = createObjectModel(item.t, objectMats, rock);
    if (!model) continue;
    const pose = objectPose(map, x, y, item);
    model.position.set(x + 0.5, floorHeight(x, y), y + 0.5);
    model.rotation.y = (-pose.quarterTurns * Math.PI) / 2;
    model.userData.cell = { x, y };
    group.add(model);
    model.traverse((part) => {
      if (part.userData.anim) animated.push(part);
      if (part.userData.light) {
        const world = new THREE.Vector3();
        part.updateWorldMatrix(true, false);
        part.getWorldPosition(world);
        lights.push({ ...part.userData.light, x: world.x, y: world.y, z: world.z });
      }
    });
  }

  const groundAt = (px, pz) => {
    const x = Math.floor(px);
    const y = Math.floor(pz);
    if (!isOpen(map, x, y)) return null;
    const climb = climbAt(x, y);
    // Wade in shallow liquids; fall into pits.
    if (!climb)
      return sinkOf(terrainAt(map, x, y)) > 0.5
        ? surface(x, y)
        : Math.max(surface(x, y), floorHeight(x, y) - 0.15);
    const t = Math.max(0, Math.min(1, climbFraction(climb, x, y, px, pz)));
    return climb.low + (climb.high - climb.low) * t;
  };

  /** Visible top of a square: its floor surface, or the top of the rock. */
  const topAt = (x, y) => {
    if (!inBounds(map, x, y)) return 0;
    const climb = climbAt(x, y);
    if (climb) return climb.high;
    return isOpen(map, x, y) ? surface(x, y) : heights[y * map.w + x];
  };

  return {
    group,
    gridLines,
    groundAt,
    topAt,
    lights,
    animated,
    top: walls === "full" ? fullTop : highestFloor + WALL_HEIGHT.low,
    dispose() {
      for (const item of owned) item.dispose();
    },
  };
}
