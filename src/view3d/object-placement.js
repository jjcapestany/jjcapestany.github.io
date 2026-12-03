/**
 * Objects in 3D: each object's model (objects3d.js) stands on its floor, turned like the 2D map
 * (objectPose), and fitted to the space above it: pillars and bars reach the ceiling, doors get wall
 * above them up to the lower of the ceiling and the walls beside them, anything too tall shrinks.
 * Room numbers and labels stay 2D; stairs and ramps are floor geometry (climb.js).
 */
import * as THREE from "three";
import { CLIMBING_OBJECTS, ROOM_NUMBER, TEXT_LABEL } from "../data/objects.js";
import { parseCellKey } from "../map/squares.js";
import { objectPose } from "../map/orientation.js";
import { createObjectModel } from "./objects3d.js";
import { SIDES, bottomQuad, createBatches, edgeQuad, topQuad } from "./quads.js";

/** Height of each object model before fitting (measured once per type). */
const modelHeights = new Map();
function modelHeight(type, model) {
  if (!modelHeights.has(type)) modelHeights.set(type, new THREE.Box3().setFromObject(model).max.y);
  return modelHeights.get(type);
}

/**
 * A block of wall filling square (x, y) between heights y0 and y1 (in levels), in the scene's own
 * coordinates, built from the same world-aligned faces as the rock walls so its texture runs on
 * seamlessly from the walls beside it.
 */
function wallBlock(x, y, y0, y1, rock, owned) {
  const batches = createBatches();
  for (const [dx, dy] of SIDES) batches(rock.wall).add(...edgeQuad(x, y, dx, dy, y0, y1, [dx, 0, dy]));
  batches(rock.ceiling).add(...bottomQuad(x, y, x + 1, y + 1, y0));
  batches(rock.top).add(...topQuad(x, y, x + 1, y + 1, y1));
  const block = new THREE.Group();
  for (const [material, batch] of batches.entries()) {
    const mesh = new THREE.Mesh(batch.geometry(), material);
    mesh.castShadow = mesh.receiveShadow = true;
    owned.push(mesh.geometry);
    block.add(mesh);
  }
  block.userData.cell = { x, y, level: Math.floor(y0) };
  return block;
}

/**
 * Doors and secret doors are two levels tall (shrinking only to fit a low room) and get a lintel of
 * wall above them up to `top`, the lower of the ceiling and the walls beside them. A secret door's
 * slab is wall too, built with the lintel as one block. Returns the wall block (in scene
 * coordinates, not the holder's), if any.
 */
function fitDoor(world, type, model, holder, room, tall, pose, owned, rock) {
  const { x, y, level: z } = holder.userData.cell;
  // The door spans east-west before turning: its sides are the squares it is set between.
  const [sx, sy] = pose.quarterTurns % 2 ? [0, 1] : [1, 0];
  const limit = Math.min(room, 8);
  const sides = Math.min(
    world.wallHeight(x - sx, y - sy, z, limit),
    world.wallHeight(x + sx, y + sy, z, limit),
  );
  const top = Math.min(room, sides || Math.min(room, tall));
  // Both models are exactly two levels tall; a lower room squashes them to fit.
  if (tall > room) model.scale.y = room / tall;
  const doorTop = tall * model.scale.y;
  if (type === "secret") {
    // The model keeps only its seams; the wall itself is world-aligned.
    model.traverse((part) => {
      if (part.userData.wallSlab) part.visible = false;
    });
    return wallBlock(x, y, z, z + Math.max(top, doorTop), rock, owned);
  }
  return top - doorTop > 0.02 ? wallBlock(x, y, z + doorTop, z + top, rock, owned) : null;
}

/** Pillars and bars reach the ceiling, doors get wall above them, tall things shrink to fit. */
function fitObject(world, type, model, holder, pose, owned, rock) {
  const { x, y, level: z } = holder.userData.cell;
  const room = world.headroom(x, y, z);
  const tall = modelHeight(type, model);
  if (type === "pillar" && room < 9) {
    model.scale.y = room / tall;
    return;
  }
  if (type === "bars" && room <= 4) {
    model.scale.y = room / tall;
    return;
  }
  if (type === "door" || type === "secret")
    return fitDoor(world, type, model, holder, room, tall, pose, owned, rock);
  if (tall > room * 0.96) model.scale.setScalar((room * 0.96) / tall);
  return null;
}

/** The world position of a part that asked for a point light (userData.light), as a light spec. */
function lightOf(part, level) {
  const world = new THREE.Vector3();
  part.updateWorldMatrix(true, false);
  part.getWorldPosition(world);
  return { ...part.userData.light, x: world.x, y: world.y, z: world.z, level };
}

/**
 * Adds every shown object to `group`. Appends the lights objects ask for to `lights` and returns the
 * animated parts (flames, portals) for the viewer's animation loop.
 */
export function placeObjects(world, group, objectMats, rock, lights, owned) {
  const animated = [];
  for (let z = 0; z < world.depth; z++) {
    const objects = world.layers[z].obj;
    for (const key in objects) {
      const item = objects[key];
      if (item.t === ROOM_NUMBER || item.t === TEXT_LABEL || CLIMBING_OBJECTS.has(item.t)) continue;
      const { x, y } = parseCellKey(key);
      if (!world.floorAt(x, y, z) || !world.floorShown(x, y, z)) continue;
      const model = createObjectModel(item.t, objectMats, rock);
      if (!model) continue;
      const pose = objectPose(world.viewOf(z), x, y, item);
      const holder = new THREE.Group();
      holder.add(model);
      holder.position.set(x + 0.5, z, y + 0.5);
      holder.rotation.y = (-pose.quarterTurns * Math.PI) / 2;
      // Clicking any part of the object picks its square.
      holder.userData.cell = { x, y, level: z };
      const wall = fitObject(world, item.t, model, holder, pose, owned, rock);
      if (wall) group.add(wall);
      group.add(holder);
      holder.traverse((part) => {
        if (part.userData.anim) animated.push(part);
        if (part.userData.light) lights.push(lightOf(part, z));
      });
    }
  }
  return animated;
}
