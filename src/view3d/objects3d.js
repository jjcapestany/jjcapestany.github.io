/**
 * 3D models for map objects, built from simple shapes. Each model stands on its square's floor
 * with its origin at the square's centre and is built in the same base orientation as the 2D
 * painters (doors, bars, coffins and tables lie east-west, along x); scene-builder.js turns it.
 * Stairs and ramps are part of the floor geometry instead (see scene-builder.js).
 *
 * Parts can carry userData.anim ("flame", "spin", "flicker") for the viewer's animation loop and
 * userData.light ({ color, intensity, distance, priority, flicker }) to request a point light.
 */
import * as THREE from "three";

const geometryCache = new Map();
/** Shared geometry, created once per shape. */
function geo(key, create) {
  if (!geometryCache.has(key)) geometryCache.set(key, create());
  return geometryCache.get(key);
}

function part(geometry, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

const box = (w, h, d) => geo(`box${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
const cyl = (top, bottom, h, segments = 16, open = false) =>
  geo(
    `cyl${top},${bottom},${h},${segments},${open}`,
    () => new THREE.CylinderGeometry(top, bottom, h, segments, 1, open),
  );
const sphere = (r, w = 16, h = 12) => geo(`sph${r},${w},${h}`, () => new THREE.SphereGeometry(r, w, h));
const cone = (r, h, segments = 12) =>
  geo(`cone${r},${h},${segments}`, () => new THREE.ConeGeometry(r, h, segments));

function flame(m, scale, y, light) {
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

/** A hooded figure; `big` for bosses. */
function figure(m, big) {
  const g = new THREE.Group();
  const cloth = big ? m.bossCloth : m.leather;
  const height = big ? 1.5 : 1.0;
  g.add(part(cone(big ? 0.4 : 0.26, height, 14), cloth, 0, height / 2, 0));
  const shoulders = part(sphere(big ? 0.26 : 0.17), cloth, 0, height * 0.86, 0);
  shoulders.scale.set(1.3, 0.7, 0.9);
  g.add(shoulders);
  g.add(part(sphere(big ? 0.15 : 0.11), m.skin, 0, height + (big ? 0.12 : 0.08), 0.02));
  const hood = part(sphere(big ? 0.18 : 0.13, 16, 12), cloth, 0, height + (big ? 0.15 : 0.1), -0.03);
  hood.scale.set(1, 1.1, 1);
  g.add(hood);
  if (big) {
    for (const side of [-1, 1]) {
      const horn = part(cone(0.05, 0.32, 8), m.bone, side * 0.14, height + 0.38, 0.02);
      horn.rotation.z = -side * 0.5;
      g.add(horn);
    }
    const ring = part(
      geo("bossRing", () => new THREE.RingGeometry(0.42, 0.48, 40)),
      m.danger,
      0,
      0.015,
      0,
    );
    ring.rotation.x = -Math.PI / 2;
    ring.castShadow = false;
    g.add(ring);
    const weapon = part(box(0.06, 1.3, 0.06), m.iron, 0.42, 0.75, 0.15);
    weapon.rotation.z = 0.15;
    g.add(weapon);
    g.add(part(box(0.3, 0.28, 0.04), m.iron, 0.47, 1.35, 0.15));
  } else {
    const blade = part(box(0.04, 0.6, 0.08), m.iron, 0.24, 0.55, 0.12);
    blade.rotation.z = -0.3;
    g.add(blade);
  }
  return g;
}

const MODELS = {
  door(m) {
    const g = new THREE.Group();
    for (const side of [-1, 1]) g.add(part(box(0.12, 1.8, 0.32), m.dressed, side * 0.47, 0.9, 0));
    g.add(part(box(1.06, 0.16, 0.32), m.dressed, 0, 1.8, 0));
    g.add(part(box(0.82, 1.72, 0.08), m.wood, 0, 0.86, 0));
    for (const y of [0.35, 1.35]) g.add(part(box(0.84, 0.06, 0.1), m.iron, 0, y, 0));
    const ring = part(
      geo("doorRing", () => new THREE.TorusGeometry(0.05, 0.012, 6, 16)),
      m.gold,
      0.28,
      0.85,
      0.06,
    );
    g.add(ring);
    return g;
  },
  secret(m, rock) {
    const g = new THREE.Group();
    g.add(part(box(1, 2.2, 0.5), rock.wall, 0, 1.1, 0));
    // A faint seam gives it away to those who look closely.
    g.add(part(box(0.02, 1.7, 0.52), m.leather, -0.32, 0.85, 0));
    g.add(part(box(0.02, 1.7, 0.52), m.leather, 0.32, 0.85, 0));
    g.add(part(box(0.66, 0.02, 0.52), m.leather, 0, 1.7, 0));
    return g;
  },
  bars(m) {
    const g = new THREE.Group();
    for (let i = 0; i < 7; i++) g.add(part(cyl(0.022, 0.022, 1.8, 6), m.iron, -0.42 + i * 0.14, 0.9, 0));
    for (const y of [0.12, 1.65]) g.add(part(box(0.96, 0.05, 0.06), m.iron, 0, y, 0));
    return g;
  },
  pillar(m) {
    const g = new THREE.Group();
    g.add(part(box(0.72, 0.16, 0.72), m.dressed, 0, 0.08, 0));
    g.add(part(cyl(0.25, 0.29, 2.1, 20), m.stone, 0, 1.21, 0));
    g.add(part(box(0.72, 0.16, 0.72), m.dressed, 0, 2.34, 0));
    return g;
  },
  statue(m) {
    const g = new THREE.Group();
    g.add(part(box(0.72, 0.38, 0.72), m.dressed, 0, 0.19, 0));
    g.add(part(cyl(0.15, 0.26, 0.85, 14), m.stone, 0, 0.8, 0));
    const chest = part(box(0.48, 0.34, 0.24), m.stone, 0, 1.37, 0);
    g.add(chest);
    g.add(part(sphere(0.12), m.stone, 0, 1.66, 0));
    const arm = part(box(0.08, 0.5, 0.08), m.stone, 0.27, 1.5, 0.05);
    arm.rotation.z = -0.25;
    g.add(arm);
    const sword = part(box(0.05, 0.9, 0.03), m.stone, 0.35, 1.9, 0.08);
    g.add(sword);
    return g;
  },
  chest(m) {
    const g = new THREE.Group();
    g.add(part(box(0.62, 0.32, 0.4), m.wood, 0, 0.16, 0));
    // Half cylinder (the +x half of a y-axis cylinder); a quarter turn about z lays its axis along
    // x, the box's long side, with the curve on top.
    const lid = part(
      geo("chestLid", () => new THREE.CylinderGeometry(0.2, 0.2, 0.62, 14, 1, false, 0, Math.PI)),
      m.wood,
      0,
      0.32,
      0,
    );
    lid.rotation.z = Math.PI / 2;
    g.add(lid);
    for (const x of [-0.22, 0.22]) {
      g.add(part(box(0.04, 0.34, 0.42), m.gold, x, 0.17, 0));
      const band = part(
        geo("chestBand", () => new THREE.CylinderGeometry(0.21, 0.21, 0.04, 14, 1, false, 0, Math.PI)),
        m.gold,
        x,
        0.32,
        0,
      );
      band.rotation.z = Math.PI / 2;
      g.add(band);
    }
    g.add(part(box(0.09, 0.1, 0.04), m.gold, 0, 0.3, 0.21));
    return g;
  },
  trap(m) {
    const g = new THREE.Group();
    g.add(part(box(0.8, 0.04, 0.8), m.trap, 0, 0.02, 0));
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) g.add(part(cone(0.035, 0.16, 6), m.iron, i * 0.24, 0.1, j * 0.24));
    }
    return g;
  },
  altar(m) {
    const g = new THREE.Group();
    g.add(part(box(0.95, 0.55, 0.55), m.dressed, 0, 0.275, 0));
    g.add(part(box(1.05, 0.08, 0.65), m.stone, 0, 0.59, 0));
    g.add(part(box(0.28, 0.42, 0.01), m.cloth, 0, 0.42, 0.33));
    g.add(part(box(0.28, 0.01, 0.66), m.cloth, 0, 0.635, 0));
    for (const x of [-0.38, 0.38]) {
      g.add(part(cyl(0.03, 0.03, 0.16, 8), m.candle, x, 0.71, -0.1));
      const light =
        x > 0 ? { color: "#ffb35a", intensity: 2.5, distance: 5, priority: 2, flicker: 0.25 } : null;
      const candleFlame = flame(m, 0.22, 0.79, light);
      candleFlame.position.set(x, 0, -0.1);
      g.add(candleFlame);
    }
    return g;
  },
  boss: (m) => figure(m, true),
  mob: (m) => figure(m, false),
  portal(m) {
    const g = new THREE.Group();
    g.add(part(box(1, 0.1, 0.34), m.dressed, 0, 0.05, 0));
    const ring = part(
      geo("portalRing", () => new THREE.TorusGeometry(0.42, 0.06, 12, 40)),
      m.portalRing,
      0,
      0.6,
      0,
    );
    g.add(ring);
    const disc = part(
      geo("portalDisc", () => new THREE.CircleGeometry(0.4, 40)),
      m.portal,
      0,
      0.6,
      0,
    );
    disc.castShadow = false;
    disc.userData.anim = "spin";
    g.add(disc);
    const anchor = new THREE.Object3D();
    anchor.position.set(0, 0.7, 0);
    anchor.userData.light = { color: "#a064ff", intensity: 6, distance: 7, priority: 3, flicker: 0.08 };
    g.add(anchor);
    return g;
  },
  brazier(m) {
    const g = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const leg = part(cyl(0.018, 0.022, 0.8, 6), m.iron, Math.cos(a) * 0.14, 0.4, Math.sin(a) * 0.14);
      leg.rotation.set(Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3);
      g.add(leg);
    }
    g.add(part(cyl(0.28, 0.14, 0.2, 16, true), m.iron, 0, 0.82, 0));
    g.add(part(cyl(0.25, 0.25, 0.04, 16), m.ember, 0, 0.88, 0));
    g.add(flame(m, 1, 0.88, { color: "#ff9a3c", intensity: 9, distance: 10, priority: 4, flicker: 0.3 }));
    return g;
  },
  crate(m) {
    const g = new THREE.Group();
    g.add(part(box(0.66, 0.66, 0.66), m.wood, 0, 0.33, 0));
    for (const [x, z] of [
      [-0.32, -0.32],
      [0.32, -0.32],
      [-0.32, 0.32],
      [0.32, 0.32],
    ])
      g.add(part(box(0.06, 0.68, 0.06), m.darkWood, x, 0.34, z));
    const brace = part(box(0.9, 0.06, 0.02), m.darkWood, 0, 0.33, 0.335);
    brace.rotation.z = Math.PI / 4;
    g.add(brace);
    return g;
  },
  barrel(m) {
    const g = new THREE.Group();
    const body = geo("barrel", () => {
      const points = [];
      for (let i = 0; i <= 10; i++) {
        const t = i / 10;
        points.push(new THREE.Vector2(0.22 + Math.sin(t * Math.PI) * 0.06, t * 0.8));
      }
      return new THREE.LatheGeometry(points, 20);
    });
    g.add(part(body, m.wood));
    g.add(part(cyl(0.22, 0.22, 0.02, 20), m.darkWood, 0, 0.79, 0));
    for (const y of [0.12, 0.68]) {
      const hoop = part(
        geo("hoop", () => new THREE.TorusGeometry(0.255, 0.014, 6, 24)),
        m.iron,
        0,
        y,
        0,
      );
      hoop.rotation.x = Math.PI / 2;
      g.add(hoop);
    }
    return g;
  },
  tree(m) {
    const g = new THREE.Group();
    g.add(part(cyl(0.08, 0.15, 1.5, 10), m.bark, 0, 0.75, 0));
    for (const [x, y, z, s] of [
      [0, 1.65, 0, 0.6],
      [0.22, 1.4, 0.1, 0.42],
      [-0.2, 1.45, -0.12, 0.45],
      [0.05, 2.05, -0.05, 0.4],
    ]) {
      g.add(
        part(
          geo(`leaf${s}`, () => new THREE.IcosahedronGeometry(s, 1)),
          m.foliage,
          x,
          y,
          z,
        ),
      );
    }
    return g;
  },
  boulder(m) {
    const g = new THREE.Group();
    const rockGeo = geo("boulder", () => {
      const geometry = new THREE.DodecahedronGeometry(0.42, 1);
      const pos = geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const k =
          0.85 + 0.3 * Math.abs(Math.sin(pos.getX(i) * 12.9 + pos.getY(i) * 78.2 + pos.getZ(i) * 37.7));
        pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k, pos.getZ(i) * k);
      }
      geometry.computeVertexNormals();
      return geometry;
    });
    const stone = part(rockGeo, m.boulder, 0, 0.3, 0);
    stone.scale.set(1, 0.78, 0.95);
    g.add(stone);
    return g;
  },
  coffin(m) {
    const g = new THREE.Group();
    const shape = (k) => {
      const s = new THREE.Shape();
      s.moveTo(-0.46 * k, -0.13 * k);
      s.lineTo(0.16 * k, -0.21 * k);
      s.lineTo(0.46 * k, -0.15 * k);
      s.lineTo(0.46 * k, 0.15 * k);
      s.lineTo(0.16 * k, 0.21 * k);
      s.lineTo(-0.46 * k, 0.13 * k);
      s.closePath();
      return s;
    };
    const bodyGeo = geo("coffin", () =>
      new THREE.ExtrudeGeometry(shape(1), { depth: 0.26, bevelEnabled: false }).rotateX(-Math.PI / 2),
    );
    const lidGeo = geo("coffinLid", () =>
      new THREE.ExtrudeGeometry(shape(0.92), {
        depth: 0.05,
        bevelEnabled: true,
        bevelSize: 0.02,
        bevelThickness: 0.02,
        bevelSegments: 1,
      }).rotateX(-Math.PI / 2),
    );
    g.add(part(bodyGeo, m.darkWood));
    g.add(part(lidGeo, m.wood, 0, 0.27, 0));
    g.add(part(box(0.04, 0.012, 0.18), m.gold, 0.1, 0.35, 0));
    g.add(part(box(0.14, 0.012, 0.04), m.gold, 0.1, 0.35, 0));
    return g;
  },
  table(m) {
    const g = new THREE.Group();
    g.add(part(box(1.1, 0.07, 0.6), m.wood, 0, 0.62, 0));
    for (const [x, z] of [
      [-0.48, -0.24],
      [0.48, -0.24],
      [-0.48, 0.24],
      [0.48, 0.24],
    ])
      g.add(part(box(0.07, 0.6, 0.07), m.darkWood, x, 0.3, z));
    g.add(part(cyl(0.05, 0.04, 0.12, 10), m.iron, -0.2, 0.715, 0.05));
    g.add(part(cyl(0.12, 0.12, 0.02, 16), m.iron, 0.25, 0.665, -0.05));
    return g;
  },
  lever(m) {
    const g = new THREE.Group();
    g.add(part(box(0.3, 0.12, 0.22), m.iron, 0, 0.06, 0));
    const handle = part(cyl(0.022, 0.022, 0.55, 8), m.iron, 0.1, 0.33, 0);
    handle.rotation.z = -0.4;
    g.add(handle);
    g.add(part(sphere(0.05, 10, 8), m.danger, 0.21, 0.58, 0));
    return g;
  },
};

const prototypes = new Map();

/** A new model for an object type (copies share geometry and materials), or null if unknown. */
export function createObjectModel(type, materials, rock) {
  const build = MODELS[type];
  if (!build) return null;
  const key = `${type}|${materials.wood.uuid}`;
  if (!prototypes.has(key)) prototypes.set(key, build(materials, rock));
  return prototypes.get(key).clone();
}
