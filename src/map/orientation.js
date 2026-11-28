/**
 * Which way objects face.
 *
 * Every object stores `r`, the number of quarter turns clockwise the user gave it (0-3; clicking an
 * object again with the same stamp adds one). Some objects also line themselves up before any turns:
 *  - doors, secret doors, bars, coffins and tables sit across the corridor they are in,
 *  - stairs and ramps face the cliff they sit against (else the corridor rule).
 * Painters draw objects in one base orientation; drawing rotates them by the pose from objectPose().
 */
import { AUTO_ORIENTED_OBJECTS, CLIMBING_OBJECTS } from "../data/objects.js";
import { isOpen, elevationAt } from "./model.js";

export const QUARTER_TURNS = 4;

/** Quarter turns the user gave an object (old saves stored true for one turn). */
export const userTurns = (item) => (typeof item.r === "number" ? item.r & 3 : item.r ? 1 : 0);

/** The next quarter turn clockwise, wrapping back to 0 after a full circle. */
export const nextTurn = (item) => (userTurns(item) + 1) % QUARTER_TURNS;

/** Whether the open square next to (x, y) in direction (dx, dy) is at a different height. */
const heightChanges = (map, x, y, dx, dy) =>
  isOpen(map, x + dx, y + dy) && elevationAt(map, x + dx, y + dy) !== elevationAt(map, x, y);

/**
 * Whether an auto-oriented object at (x, y) stands vertically before any user turns
 * (e.g. a door across an east-west corridor, stairs against a cliff to their east or west).
 */
function standsVertically(map, x, y, type) {
  if (CLIMBING_OBJECTS.has(type)) {
    const stepEastWest = heightChanges(map, x, y, -1, 0) || heightChanges(map, x, y, 1, 0);
    const stepNorthSouth = heightChanges(map, x, y, 0, -1) || heightChanges(map, x, y, 0, 1);
    if (stepEastWest !== stepNorthSouth) return stepEastWest;
  }
  const horizontalPassage = isOpen(map, x - 1, y) && isOpen(map, x + 1, y);
  const verticalPassage = isOpen(map, x, y - 1) && isOpen(map, x, y + 1);
  return horizontalPassage && !verticalPassage;
}

/**
 * Direction you walk across stairs or a ramp, after the user's turns: "horizontal" (east-west) or
 * "vertical" (north-south). Cliff edges are left open across this direction.
 */
export function walkAxis(map, x, y, item) {
  const eastWest = standsVertically(map, x, y, item.t) !== (userTurns(item) % 2 === 1);
  return eastWest ? "horizontal" : "vertical";
}

/** +1 if the ground rises towards +axis (east or south) from (x, y), -1 if towards -axis. */
function uphillAlong(map, x, y, eastWest) {
  const [dx, dy] = eastWest ? [1, 0] : [0, 1];
  const ahead = isOpen(map, x + dx, y + dy) ? elevationAt(map, x + dx, y + dy) : -Infinity;
  const behind = isOpen(map, x - dx, y - dy) ? elevationAt(map, x - dx, y - dy) : -Infinity;
  return behind > ahead ? -1 : 1;
}

/**
 * How to draw an object: `quarterTurns` clockwise from its painter's base orientation, and `mirror`
 * to flip it left-right first. Base orientations: bars, doors, stairs, coffins and tables lie
 * east-west; the ramp is an upright side-view wedge rising to the east.
 */
export function objectPose(map, x, y, item) {
  const turns = userTurns(item);
  if (item.t === "ramp") {
    // The wedge stays upright and, on east-west ramps, rises towards the high side.
    const eastWest = standsVertically(map, x, y, item.t);
    return { quarterTurns: turns, mirror: eastWest && uphillAlong(map, x, y, true) < 0 };
  }
  if (AUTO_ORIENTED_OBJECTS.has(item.t)) {
    const base = standsVertically(map, x, y, item.t) ? 1 : 0;
    return { quarterTurns: (base + turns) % QUARTER_TURNS, mirror: false };
  }
  return { quarterTurns: turns, mirror: false };
}
