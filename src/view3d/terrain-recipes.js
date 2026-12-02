/**
 * How each terrain looks in 3D, keyed by terrain *name* (renaming a terrain means renaming its recipe).
 * A recipe is a texture recipe for textures.js plus how the square is built
 * (world.js, floor-geometry.js).
 *
 * Fields:
 *   kind, overlay   painters in textures.js
 *   c1, c2, c3      colours (hex); "floor" means the style's floor stone, "floor2" a lighter variant
 *   styleFloor      the painter and finish come from the map style's floor (style-looks.js)
 *   rough, metal    surface finish
 *   depth           liquids: how deep their basin goes under the floor, in squares (5 ft); 0.92 is nearly a level
 *   sink            how far a hollow goes down into the rock under the floor (pits, under grates)
 *   see             see-through grating: the floor is the bars, with holes to what is below
 *   glow, glowK     emissive colour and strength
 *   flow            texture drift speed (liquids)
 *   opacity         see-through liquids
 *   scatter         small 3D props scattered on the squares (see scatter.js)
 *   webs            cobweb sheets fill the space above the floor (see webs.js)
 */
import { TERRAINS } from "../data/terrain.js";

const RECIPES = {
  Floor: { kind: "flag", c1: "floor", c2: "floor2", rough: 0.85, styleFloor: true },
  Water: {
    kind: "liquid",
    c1: "#16384a",
    c2: "#2d6b80",
    rough: 0.06,
    depth: 0.5,
    flow: 0.012,
    opacity: 0.88,
  },
  Lava: {
    kind: "lava",
    c1: "#1c0d08",
    c2: "#ff6a12",
    glow: "#ff5a0a",
    glowK: 2.4,
    rough: 0.7,
    depth: 0.3,
    flow: 0.006,
  },
  Pit: { kind: "ground", c1: "#090807", c2: "#1a1714", rough: 1, sink: 3 },
  Rubble: { kind: "flag", c1: "floor", c2: "floor2", rough: 0.9, scatter: "rubble", styleFloor: true },
  "Deep water": {
    kind: "liquid",
    c1: "#081e30",
    c2: "#163f5c",
    rough: 0.05,
    depth: 0.92,
    flow: 0.008,
    opacity: 0.94,
  },
  Ice: { kind: "cracks", c1: "#b9d9e6", c2: "#e6f4fa", rough: 0.12, metal: 0.05 },
  Snow: { kind: "ground", c1: "#d9e2ea", c2: "#f6f9fb", rough: 0.9, speck: 0.03, speckK: 0.92 },
  Sand: { kind: "ground", c1: "#b89a63", c2: "#d6bd86", rough: 0.95, period: 6, speck: 0.12, speckK: 0.8 },
  Grass: { kind: "grass", c1: "#4f6f2f", c2: "#2e3d1c", rough: 0.95 },
  Mushrooms: { kind: "ground", c1: "#3b3530", c2: "#57493c", rough: 0.95, scatter: "mushrooms" },
  Roots: { kind: "ground", c1: "#4a3c2c", c2: "#5e4b35", c3: "#3a2614", overlay: "roots", rough: 0.95 },
  Web: { kind: "flag", c1: "floor", c2: "floor2", rough: 0.85, webs: true, styleFloor: true },
  Crystal: {
    kind: "flag",
    c1: "floor",
    c2: "floor2",
    c3: "#7fb0ff",
    overlay: "shards",
    styleFloor: true,
    glow: "#6f9cff",
    glowK: 1.2,
    scatter: "crystals",
  },
  Swamp: {
    kind: "liquid",
    c1: "#2c3118",
    c2: "#4a4f26",
    c3: "#6d7433",
    overlay: "reeds",
    rough: 0.35,
    depth: 0.15,
    flow: 0.003,
  },
  Slime: {
    kind: "liquid",
    c1: "#5f8a12",
    c2: "#9bc832",
    bubbles: true,
    glow: "#a8e03a",
    glowK: 0.6,
    rough: 0.25,
    depth: 0.2,
    flow: 0.004,
  },
  "Green lava": {
    kind: "lava",
    c1: "#0d1f10",
    c2: "#4dff6a",
    glow: "#3cff5a",
    glowK: 2,
    rough: 0.6,
    depth: 0.3,
    flow: 0.01,
    period: 7,
    seamWidth: 0.2,
  },
  "Blue lava": {
    kind: "lava",
    c1: "#050d1f",
    c2: "#46b4ff",
    glow: "#2f8cff",
    glowK: 2.2,
    rough: 0.65,
    depth: 0.3,
    flow: 0.007,
  },
  Void: { kind: "swirl", c1: "#0d0716", c2: "#7c4fc4", glow: "#9a63ff", glowK: 1.4, rough: 0.4, flow: 0.005 },
  Bones: { kind: "ground", c1: "#4a453d", c2: "#5d564b", c3: "#d4ccb6", overlay: "bones", rough: 0.9 },
  Wood: { kind: "plank", c1: "#5b3a1d", c2: "#8a5d32", rough: 0.75 },
  Tiles: { kind: "tile", c1: "floor", c2: "floor2", rough: 0.55 },
  Carpet: { kind: "carpet", c1: "#6e1b1d", c2: "#c69a3a", rough: 0.98 },
  "Shallow water": {
    kind: "liquid",
    c1: "#3d6c72",
    c2: "#6fa2a6",
    rough: 0.05,
    depth: 0.15,
    flow: 0.015,
    opacity: 0.72,
  },
  Rapids: { kind: "liquid", c1: "#2d6b80", c2: "#bfe0ea", rough: 0.1, depth: 0.5, flow: 0.05 },
  Mud: { kind: "ground", c1: "#3b2a1b", c2: "#5a4129", rough: 0.4, speck: 0.02 },
  "Cooled lava": {
    kind: "cracks",
    c1: "#1b1716",
    c2: "#3a3230",
    glow: "#ff6a1a",
    glowK: 1.6,
    crackGlow: 1,
    rough: 0.85,
  },
  Ash: { kind: "ground", c1: "#5d5a56", c2: "#86827c", rough: 1, embers: true, glow: "#ff5a1a", glowK: 1.2 },
  Oil: { kind: "liquid", c1: "#0b0a0e", c2: "#25233a", rough: 0.04, metal: 0.3, depth: 0.06, flow: 0.002 },
  Blood: { kind: "liquid", c1: "#3a0608", c2: "#6e1015", rough: 0.12, depth: 0.06, flow: 0.002 },
  Quicksand: {
    kind: "ground",
    c1: "#9c8150",
    c2: "#c2a56c",
    c3: "#6e5530",
    overlay: "rings",
    rough: 0.9,
  },
  Thorns: { kind: "ground", c1: "#3e3622", c2: "#57492c", c3: "#2a2211", overlay: "thorns", rough: 0.95 },
  Dirt: { kind: "ground", c1: "#5e4a33", c2: "#7d6447", rough: 0.97, speck: 0.1 },
  Moss: { kind: "grass", c1: "#4a6b32", c2: "#3a4a2a", rough: 0.95 },
  Cobbles: { kind: "cobble", c1: "floor", c2: "floor2", rough: 0.8 },
  Grate: { kind: "grate", c1: "#3a3d42", c2: "#5a4636", rough: 0.55, metal: 0.8, sink: 0.45, see: true },
  Arcane: { kind: "rune", c1: "#2c3352", c2: "#7fd0ff", glow: "#6fc8ff", glowK: 1.6, rough: 0.6 },
  Sacred: { kind: "rune", c1: "#a59a7a", c2: "#ffd36a", glow: "#ffcc55", glowK: 1.4, rough: 0.6 },
  "Tall grass": { kind: "grass", c1: "#4a6a28", c2: "#2a3a18", rough: 0.95, scatter: "grass" },
  "Sewer water": {
    kind: "liquid",
    c1: "#1f1d10",
    c2: "#4a4524",
    rough: 0.18,
    depth: 0.35,
    flow: 0.005,
    opacity: 0.96,
  },
  Treasure: { kind: "coins", c1: "#a07a28", c2: "#e8c25a", rough: 0.35, metal: 0.85, scatter: "coins" },
  Marble: { kind: "marble", c1: "#eeeae3", c2: "#cfc8bd", c3: "#8a8378", rough: 0.18, metal: 0.04 },
  Straw: { kind: "straw", c1: "#8a6a2a", c2: "#e2c776", rough: 0.98 },
  Spikes: { kind: "flag", c1: "floor", c2: "floor2", rough: 0.85, scatter: "spikes", styleFloor: true },
};

const FALLBACK = RECIPES.Floor;

/** The 3D recipe of a terrain index (plain Floor for unknown ones). */
export const recipeFor = (terrain) => RECIPES[TERRAINS[terrain]?.name] || FALLBACK;

/** How far a terrain's hollow (pit, space under a grate) goes below the floor, in squares. */
export const sinkOf = (terrain) => recipeFor(terrain).sink || 0;

/** How high a liquid fills up from its floor, in squares (0 for solid ground). */
export const depthOf = (terrain) => recipeFor(terrain).depth || 0;
