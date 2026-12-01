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

/** Height of each object model before fitting (measured once per type). */
const modelHeights = new Map();
function modelHeight(type, model) {
  if (!modelHeights.has(type)) modelHeights.set(type, new THREE.Box3().setFromObject(model).max.y);
  return modelHeights.get(type);
}

/**
 * Doors and secret doors keep their own height (shrinking only to fit a low room) and get a lintel of
 * rock above them up to `top`, the lower of the ceiling and the walls beside them.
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
  // A secret door is a slab of wall, so it may fill a low opening exactly; a door keeps a gap.
  const fit = type === "secret" ? top : room * 0.98;
  if (tall > fit) model.scale.y = fit / tall;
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
  if (type === "door" || type === "secret") {
    fitDoor(world, type, model, holder, room, tall, pose, owned, rock);
    return;
  }
  if (tall > room * 0.96) model.scale.setScalar((room * 0.96) / tall);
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
      fitObject(world, item.t, model, holder, pose, owned, rock);
      group.add(holder);
      holder.traverse((part) => {
        if (part.userData.anim) animated.push(part);
        if (part.userData.light) lights.push(lightOf(part, z));
      });
    }
  }
  return animated;
}
