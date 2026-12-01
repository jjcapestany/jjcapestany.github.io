/**
 * Which way objects face.
 *
 * Every object stores `r`, the number of quarter turns clockwise the user gave it (0-3; clicking an
 * object again with the same stamp adds one). Doors, secret doors, bars, coffins and tables also line
 * themselves up across the corridor they are in before any turns.
 *
 * Stairs and ramps (CLIMBING_OBJECTS) instead store `up`: the side their top is on (0 north, 1 east,
 * 2 south, 3 west). They start going up to the north, stamping again turns them to the next side, and
 * nothing else changes it: they never line up with the floors around them (guessUp is only for maps
 * saved before `up` existed).
 * Painters draw objects in one base orientation; drawing rotates them by the pose from objectPose().
 */
import { AUTO_ORIENTED_OBJECTS, CLIMBING_OBJECTS } from "../data/objects.js";
import { isOpen, elevationAt } from "./squares.js";

export const QUARTER_TURNS = 4;

/** Quarter turns the user gave an object. */
export const userTurns = (item) => (item.r | 0) & 3;

/** The next quarter turn clockwise, wrapping back to 0 after a full circle. */
export const nextTurn = (item) => (userTurns(item) + 1) % QUARTER_TURNS;

/** Steps towards each `up` side: north, east, south, west. */
export const UP_STEPS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

/** Whether the open square next to (x, y) in direction (dx, dy) is at a different height. */
const heightChanges = (map, x, y, dx, dy) =>
  isOpen(map, x + dx, y + dy) && elevationAt(map, x + dx, y + dy) !== elevationAt(map, x, y);

/**
 * Whether an auto-oriented object at (x, y) stands vertically before any user turns
 * (e.g. a door across an east-west corridor, stairs against a cliff to their east or west).
 */
export function standsVertically(map, x, y, type) {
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
 * For maps saved before `up` existed: the side 1.0 sent stairs or a ramp at (x, y) of level view `map`
 * up to, from their turns and the floors around them (the cliff's axis, else the corridor rule, odd
 * `turns` swapping it; towards the higher neighbour, else away from a lower one, else east or south).
 */
export function guessUp(map, x, y, type, turns = 0) {
  const eastWest = standsVertically(map, x, y, type) !== (turns % 2 === 1);
  const [dx, dy] = eastWest ? [1, 0] : [0, 1];
  const height = (sx, sy) => (isOpen(map, sx, sy) ? elevationAt(map, sx, sy) : null);
  const here = elevationAt(map, x, y);
  const ahead = height(x + dx, y + dy);
  const behind = height(x - dx, y - dy);
  const highest = Math.max(ahead ?? -Infinity, behind ?? -Infinity);
  const lowest = Math.min(ahead ?? Infinity, behind ?? Infinity);
  let forward = true;
  if (highest > here) forward = highest === ahead;
  else if (lowest < here) forward = lowest !== ahead;
  return (eastWest ? 1 : 2) + (forward ? 0 : 2);
}

/** The side a climbing object goes up to (an object without `up` gets the guess for where it stands). */
export const upOf = (map, x, y, item) =>
  Number.isInteger(item.up) ? item.up & 3 : guessUp(map, x, y, item.t, userTurns(item));

/**
 * Direction you walk across stairs or a ramp: "horizontal" (east-west) or "vertical" (north-south).
 * Cliff edges are left open across this direction.
 */
export const walkAxis = (map, x, y, item) => (upOf(map, x, y, item) % 2 === 1 ? "horizontal" : "vertical");

/**
 * How to draw an object: `quarterTurns` clockwise from its painter's base orientation, and `mirror`
 * to flip it left-right first. Base orientations: bars, doors, stairs, coffins and tables lie
 * east-west; the ramp is an upright side-view wedge rising to the east.
 */
export function objectPose(map, x, y, item) {
  if (CLIMBING_OBJECTS.has(item.t)) {
    const up = upOf(map, x, y, item);
    // Stairs turn to their walking axis; the ramp's wedge stays upright, rising towards a west or east top.
    if (item.t === "ramp") return { quarterTurns: 0, mirror: up === 3 };
    return { quarterTurns: up % 2, mirror: false };
  }
  const turns = userTurns(item);
  if (AUTO_ORIENTED_OBJECTS.has(item.t)) {
    const base = standsVertically(map, x, y, item.t) ? 1 : 0;
    return { quarterTurns: (base + turns) % QUARTER_TURNS, mirror: false };
  }
  return { quarterTurns: turns, mirror: false };
}
