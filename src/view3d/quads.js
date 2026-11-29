/**
 * Flat quads for the block world, and batches that merge every quad of one material into one
 * geometry. A quad is [corners, normal, uvs]: four [x, y, z] corners, an [x, y, z] normal and four
 * [u, v]. UVs are world position / TEXTURE_SQUARES, so textures run on seamlessly across squares.
 */
import * as THREE from "three";
import { TEXTURE_SQUARES as T } from "./textures.js";

/** The four sides of a square as [dx, dy] steps on the map (map y is world z). */
export const SIDES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** Collects quads for one material and turns them into a BufferGeometry. */
export class QuadBatch {
  constructor() {
    this.positions = [];
    this.normals = [];
    this.uvs = [];
  }

  /** Adds a quad as two triangles, wound so they face along `normal`. */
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

/** One QuadBatch per material, created on first use: `batches(material).add(...quad)`. */
export function createBatches() {
  const byMaterial = new Map();
  const batches = (material) => {
    if (!byMaterial.has(material)) byMaterial.set(material, new QuadBatch());
    return byMaterial.get(material);
  };
  batches.entries = () => byMaterial.entries();
  return batches;
}

/** A horizontal square at height y, facing up. */
export const topQuad = (x0, z0, x1, z1, y) => [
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

/** A horizontal square at height y facing down (a ceiling or the underside of a slab). */
export const bottomQuad = (x0, z0, x1, z1, y) => {
  const [corners, , uvs] = topQuad(x0, z0, x1, z1, y);
  return [corners, [0, -1, 0], uvs];
};

/** A vertical face along a square edge from (x0,z0) to (x1,z1), between heights y0 and y1. */
export function sideQuad(x0, z0, x1, z1, y0, y1, normal) {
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

/** The vertical face on the edge of square (x, y) towards (dx, dy), between heights y0 and y1. */
export function edgeQuad(x, y, dx, dy, y0, y1, normal) {
  if (dx) {
    const ex = dx > 0 ? x + 1 : x;
    return sideQuad(ex, y, ex, y + 1, y0, y1, normal);
  }
  const ey = dy > 0 ? y + 1 : y;
  return sideQuad(x, ey, x + 1, ey, y0, y1, normal);
}
