/**
 * Turns a map's levels into 3D meshes, Minecraft style: every level is a layer of unit cubes
 * (world.js has the coordinates and the queries). The pieces:
 *   rock-geometry.js    rock cubes (walls, cut tops, ceilings), bedrock or the sea below, the indoor roof
 *   floor-geometry.js   floors, liquids, pit hollows, grates, slabs, stairs and ramps (climb.js)
 *   grid-lines.js       the play grid over every floor
 *   scatter.js          rubble, mushrooms, crystals, grass, coins and spikes
 *   webs.js             cobweb sheets over Web squares
 *   object-placement.js objects, fitted to the room they stand in (models in objects3d.js)
 *   glow-lights.js      point lights over glowing floors
 *   walking.js          groundAt(): where a walker can stand
 * All quads that share a material are merged into one mesh.
 */
import * as THREE from "three";
import { terrainMaterial, rockMaterials, objectMaterials } from "./materials.js";
import { createWorld } from "./world.js";
import { createBatches } from "./quads.js";
import { addRockFaces, addBedrock, addSea, addRoof } from "./rock-geometry.js";
import { addFloorFaces } from "./floor-geometry.js";
import { buildGridLines } from "./grid-lines.js";
import { addScatter } from "./scatter.js";
import { addWebs } from "./webs.js";
import { glowLights } from "./glow-lights.js";
import { placeObjects } from "./object-placement.js";
import { createGroundAt } from "./walking.js";

/** One mesh per batched material; rock casts shadows, see-through materials draw after the rest. */
function batchMeshes(batches, rock, owned) {
  const shadowCasters = [rock.wall, rock.cliff, rock.top, rock.ceiling];
  const meshes = [];
  for (const [material, batch] of batches.entries()) {
    const geometry = batch.geometry();
    owned.push(geometry);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    mesh.castShadow = shadowCasters.includes(material);
    if (material.transparent) mesh.renderOrder = 1;
    mesh.userData.pickable = true;
    meshes.push(mesh);
  }
  return meshes;
}

/**
 * Builds the meshes for a map's levels.
 * options: { cut: highest level shown (null = all, with the indoor roof), grid: boolean, style }
 * Returns { group, gridLines, groundAt(px, pz, feet), lights, animated, dispose() }.
 */
export function buildScene(map, { cut = null, grid = true, style }) {
  const world = createWorld(map, cut);
  const rock = rockMaterials(style);
  const objectMats = objectMaterials(style);
  const materials = new Map();
  const materialOf = (terrain) => {
    if (!materials.has(terrain)) materials.set(terrain, terrainMaterial(terrain, style));
    return materials.get(terrain);
  };
  /** Geometries and materials made for this scene only, freed by dispose(). */
  const owned = [];

  const batches = createBatches();
  addRockFaces(world, batches, rock);
  addBedrock(world, batches, rock);
  addSea(world, batches, materialOf);
  addRoof(world, batches, rock);
  addFloorFaces(world, batches, rock, materialOf, objectMats.leather);

  const group = new THREE.Group();
  group.add(...batchMeshes(batches, rock, owned));
  const gridLines = buildGridLines(world, grid, owned);
  group.add(gridLines);
  addScatter(world, group, objectMats, owned);
  addWebs(world, group, owned);
  const lights = glowLights(world);
  const animated = placeObjects(world, group, objectMats, rock, lights, owned);

  return {
    group,
    gridLines,
    groundAt: createGroundAt(world),
    lights,
    animated,
    dispose() {
      for (const item of owned) item.dispose();
    },
  };
}
