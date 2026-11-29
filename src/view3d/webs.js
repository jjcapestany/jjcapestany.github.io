/**
 * Cobwebs for Web squares: see-through sheets of silk that fill the space above the floor instead
 * of a pattern painted on the ground. Each square gets a seeded mix of sheets (so they stay put
 * between rebuilds): one or two diagonal curtains, sometimes a canopy near the top, slanted corner
 * webs from the top of any wall beside it down to the floor, and sheets across the edge to
 * neighbouring web squares. All sheets share one atlas of four web drawings and merge into one mesh.
 */
import * as THREE from "three";
import { seededRandom } from "./seeded-random.js";

/** Size of one web drawing in the atlas, in pixels. */
const TILE = 512;
/** Webs fill the space above their floor up to the ceiling, but at most this high (10 ft). */
const MAX_HEIGHT = 2;
let webMaterial = null;

/** Seeded random numbers for a square (or the atlas), so webs stay put between rebuilds. */
const webRandom = (x, y) => seededRandom((x * 83492791) ^ (y * 2971215073) ^ 0x2c1b3c6d);

/** One orb web drawn into a TILE-sized square at (ox, oy): spokes from a hub, a sagging spiral. */
function drawWeb(ctx, ox, oy, next) {
  const cx = ox + TILE * (0.38 + next() * 0.24);
  const cy = oy + TILE * (0.38 + next() * 0.24);
  const spokes = 10 + Math.floor(next() * 4);
  const ends = [];
  for (let i = 0; i < spokes; i++) {
    const a = ((i + next() * 0.5) / spokes) * Math.PI * 2;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    // Run the spoke out to the tile's edge, where the sheet is anchored.
    const reach = Math.min(
      dx ? (dx > 0 ? ox + TILE - 2 - cx : cx - ox - 2) / Math.abs(dx) : Infinity,
      dy ? (dy > 0 ? oy + TILE - 2 - cy : cy - oy - 2) / Math.abs(dy) : Infinity,
    );
    ends.push([dx, dy, reach]);
  }
  ctx.strokeStyle = "rgba(236, 236, 228, 0.95)";
  ctx.lineCap = "round";
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (const [dx, dy, reach] of ends) {
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + dx * reach, cy + dy * reach);
  }
  ctx.stroke();
  // The spiral: rings joining the spokes, sagging towards the hub between them.
  ctx.lineWidth = 2.2;
  const rings = 9 + Math.floor(next() * 4);
  for (let r = 1; r <= rings; r++) {
    const t = (r / (rings + 1)) ** 0.9;
    ctx.beginPath();
    for (let i = 0; i <= spokes; i++) {
      const [dx, dy, reach] = ends[i % spokes];
      const d = reach * t * Math.min(1, 0.55 + 0.6 * t);
      const x = cx + dx * d;
      const y = cy + dy * d;
      if (i === 0) {
        ctx.moveTo(x, y);
        continue;
      }
      const [pdx, pdy, preach] = ends[i - 1];
      const pd = preach * t * Math.min(1, 0.55 + 0.6 * t);
      const mx = (cx + pdx * pd + x) / 2;
      const my = (cy + pdy * pd + y) / 2;
      // Skip a few segments so the web looks old and torn.
      if (next() < 0.12) ctx.moveTo(x, y);
      else ctx.quadraticCurveTo(mx + (cx - mx) * 0.12, my + (cy - my) * 0.12, x, y);
    }
    ctx.stroke();
  }
  // A few loose strands.
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const x0 = ox + next() * TILE;
    const y0 = oy + (next() < 0.5 ? 2 : TILE - 2);
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cx, cy + TILE * 0.1, ox + next() * TILE, oy + next() * TILE);
  }
  ctx.stroke();
}

/** The shared web material: a 2x2 atlas of webs, alpha-blended and seen from both sides. */
function sharedWebMaterial() {
  if (webMaterial) return webMaterial;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = TILE * 2;
  const ctx = canvas.getContext("2d");
  const next = webRandom(7, 11);
  for (let i = 0; i < 4; i++) drawWeb(ctx, (i % 2) * TILE, Math.floor(i / 2) * TILE, next);
  const webTexture = new THREE.CanvasTexture(canvas);
  webTexture.colorSpace = THREE.SRGBColorSpace;
  webTexture.anisotropy = 4;
  webMaterial = new THREE.MeshStandardMaterial({
    map: webTexture,
    color: 0xffffff,
    emissive: 0xffffff,
    emissiveMap: webTexture,
    emissiveIntensity: 0.12,
    roughness: 0.9,
    transparent: true,
    alphaTest: 0.04,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  return webMaterial;
}

/**
 * Builds the web sheets for `spots` ({ x, y, z, surface, height }: world floor height and how much
 * open space is above it). `solid(x, y, z)` says whether a neighbour is rock, `isWeb(x, y, z)`
 * whether it is another web square. Returns a mesh (or null) whose geometry the caller disposes.
 */
function buildWebs(spots, solid, isWeb) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const sheet = (p0, p1, p2, p3, tile) => {
    const u0 = (tile % 2) * 0.5 + 0.004;
    const v0 = Math.floor(tile / 2) * 0.5 + 0.004;
    const u1 = u0 + 0.492;
    const v1 = v0 + 0.492;
    const a = new THREE.Vector3(...p0);
    const n = new THREE.Vector3()
      .subVectors(new THREE.Vector3(...p1), a)
      .cross(new THREE.Vector3().subVectors(new THREE.Vector3(...p3), a))
      .normalize();
    const corners = [p0, p1, p2, p0, p2, p3];
    const corner = [
      [u0, v0],
      [u1, v0],
      [u1, v1],
      [u0, v0],
      [u1, v1],
      [u0, v1],
    ];
    for (let i = 0; i < 6; i++) {
      positions.push(...corners[i]);
      normals.push(n.x, n.y, n.z);
      uvs.push(...corner[i]);
    }
  };

  for (const { x, y, z, surface, height } of spots) {
    if (height < 0.2) continue;
    const next = webRandom(x + z * 131, y);
    const tile = () => Math.floor(next() * 4);
    const lo = surface + 0.01;
    const hi = surface + height;
    // Diagonal curtains across the square.
    const both = next() < 0.5;
    const first = next() < 0.5;
    if (both || first) sheet([x, lo, y], [x + 1, lo, y + 1], [x + 1, hi, y + 1], [x, hi, y], tile());
    if (both || !first) sheet([x + 1, lo, y], [x, lo, y + 1], [x, hi, y + 1], [x + 1, hi, y], tile());
    // A canopy strung under the ceiling.
    if (next() < 0.55) {
      const top = () => hi - 0.04 - next() * 0.18;
      sheet([x, top(), y], [x + 1, top(), y], [x + 1, top(), y + 1], [x, top(), y + 1], tile());
    }
    // Corner webs: from the top of a wall beside the square down to the floor inside it.
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      if (!solid(x + dx, y + dy, z) || next() > 0.7) continue;
      const reach = 0.45 + next() * 0.4;
      const wallTop = hi - 0.02;
      if (dx) {
        const ex = dx > 0 ? x + 1 : x;
        const ix = ex - dx * reach;
        sheet([ex, wallTop, y], [ex, wallTop, y + 1], [ix, lo, y + 1], [ix, lo, y], tile());
      } else {
        const ey = dy > 0 ? y + 1 : y;
        const iy = ey - dy * reach;
        sheet([x, wallTop, ey], [x + 1, wallTop, ey], [x + 1, lo, iy], [x, lo, iy], tile());
      }
    }
    // Sheets across the edge to the next web square, so a patch reads as one webbed space.
    if (isWeb(x + 1, y, z) && next() < 0.35)
      sheet([x + 1, lo, y], [x + 1, lo, y + 1], [x + 1, hi, y + 1], [x + 1, hi, y], tile());
    if (isWeb(x, y + 1, z) && next() < 0.35)
      sheet([x, lo, y + 1], [x + 1, lo, y + 1], [x + 1, hi, y + 1], [x, hi, y + 1], tile());
  }
  if (!positions.length) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  const mesh = new THREE.Mesh(geometry, sharedWebMaterial());
  // Webs never block clicks: editing picks the floor behind them.
  mesh.userData.noPick = true;
  mesh.renderOrder = 2;
  return mesh;
}

/** Adds cobwebs over every shown Web square of the world (terrain recipe `webs`) to `group`. */
export function addWebs(world, group, owned) {
  const spots = [];
  for (const floor of world.floors) {
    if (!floor.recipe.webs || !world.isPlainShown(floor)) continue;
    const top = floor.z + Math.min(world.headroom(floor.x, floor.y, floor.z), MAX_HEIGHT);
    spots.push({ ...floor, height: top - floor.surface - 0.02 });
  }
  const webs = buildWebs(spots, world.solidShown, (x, y, z) => world.floorAt(x, y, z)?.recipe.webs);
  if (!webs) return;
  group.add(webs);
  owned.push(webs.geometry);
}
