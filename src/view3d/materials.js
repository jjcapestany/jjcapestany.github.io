/**
 * PBR materials for the 3D view: one per terrain (tinted by the map style), walls, cliffs and the
 * materials objects are built from. Textures come from textures.js and are cached.
 *
 * Terrain recipe fields:
 *   kind, overlay   painters in textures.js
 *   c1, c2, c3      colours (hex); "floor" means the style's floor stone, "floor2" a lighter variant
 *   styleFloor      the painter and finish come from the map style's floor (style-looks.js)
 *   rough, metal    surface finish
 *   depth           liquids: how high they fill up from their floor, in squares (5 ft); 0.92 fills the level
 *   sink            how far a hollow goes down into the rock under the floor (pits, under grates)
 *   see             see-through grating: the floor is the bars, with holes to what is below
 *   glow, glowK     emissive colour and strength
 *   flow            texture drift speed (liquids)
 *   opacity         see-through liquids
 *   scatter         small 3D props scattered on the squares (see scene-builder.js)
 *   webs            cobweb sheets fill the space above the floor (see webs.js)
 */
import * as THREE from "three";
import { TERRAINS } from "../data/terrain.js";
import { MAP_STYLES } from "../data/map-styles.js";
import { STYLE_LOOKS } from "./style-looks.js";
import { paintRecipe, hexToRgb, mixRgb, TEXTURE_SQUARES } from "./textures.js";

/** Neutral stone the style colours are pulled towards, so floors read as stone rather than paint. */
const STONE = hexToRgb("#8b857b");
const DARK_STONE = hexToRgb("#3f3b36");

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
};

const FALLBACK = RECIPES.Floor;

export const recipeFor = (terrain) => RECIPES[TERRAINS[terrain]?.name] || FALLBACK;

/** How far a terrain's hollow (pit, space under a grate) goes below the floor, in squares. */
export const sinkOf = (terrain) => recipeFor(terrain).sink || 0;

/** How high a liquid fills up from its floor, in squares (0 for solid ground). */
export const depthOf = (terrain) => recipeFor(terrain).depth || 0;

const STYLE_KEYS = new Map(Object.entries(MAP_STYLES).map(([key, style]) => [style, key]));

/** The 3D look of a map style (style-looks.js); {} when it has none. */
const lookOf = (style) => STYLE_LOOKS[STYLE_KEYS.get(style)] || {};

/** Painter settings a style's floor or rock part passes on to its texture recipe. */
const PAINTER_SETTINGS = ["kind", "period", "speck", "speckK"];
const painterSettings = (part) =>
  Object.fromEntries(
    PAINTER_SETTINGS.filter((name) => part[name] !== undefined).map((name) => [name, part[name]]),
  );

/** Floor stone colours for a map style: its look's floor, or its 2D floor colour pulled towards real stone. */
export function styleStone(style) {
  const look = lookOf(style).floor;
  if (look) return { floor: hexToRgb(look.c1), floor2: hexToRgb(look.c2) };
  const floor = mixRgb(hexToRgb(style.floor), STONE, 0.72);
  return { floor, floor2: mixRgb(floor, [1, 1, 1], 0.18) };
}

/** Rock wall colours for a map style: its look's walls, or its 2D rock colour pulled towards dark stone. */
export function styleRock(style) {
  const look = lookOf(style).wall;
  if (look) return { rock: hexToRgb(look.c1), rock2: hexToRgb(look.c2) };
  const rock = mixRgb(hexToRgb(style.rock), DARK_STONE, 0.82);
  return { rock, rock2: mixRgb(rock, hexToRgb("#8a8378"), 0.35) };
}

/** Cache key part for a style's look (its key, or its colours for an unknown style object). */
const styleKey = (style) =>
  STYLE_KEYS.get(style) ?? rgbKey(styleStone(style).floor) + rgbKey(styleRock(style).rock);

const rgbKey = (c) => c.map((v) => v.toFixed(3)).join(",");

const textureCache = new Map();
let maxAnisotropy = 4;
export function setMaxAnisotropy(value) {
  maxAnisotropy = value;
}

function makeTexture(canvas, srgb) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = maxAnisotropy;
  if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Colour, bump and glow textures for a resolved recipe (colours already rgb arrays). */
function texturesFor(recipe) {
  const key = JSON.stringify(recipe);
  if (!textureCache.has(key)) {
    const painted = paintRecipe(recipe);
    textureCache.set(key, {
      map: makeTexture(painted.color, true),
      bump: makeTexture(painted.height, false),
      glow: painted.glow ? makeTexture(painted.glow, true) : null,
    });
  }
  return textureCache.get(key);
}

function resolveColours(recipe, stone) {
  const colour = (value) => {
    if (value === "floor") return stone.floor;
    if (value === "floor2") return stone.floor2;
    return value ? hexToRgb(value) : undefined;
  };
  return {
    ...recipe,
    c1: colour(recipe.c1),
    c2: colour(recipe.c2),
    c3: colour(recipe.c3),
    seed: recipe.seed ?? 11,
  };
}

const materialCache = new Map();

function cachedMaterial(key, create) {
  if (!materialCache.has(key)) materialCache.set(key, create());
  return materialCache.get(key);
}

/** Material for a terrain's top surface in a map style. */
export function terrainMaterial(terrain, style) {
  const floorLook = lookOf(style).floor;
  const base = recipeFor(terrain);
  const recipe =
    base.styleFloor && floorLook
      ? { ...base, ...painterSettings(floorLook), rough: floorLook.rough ?? base.rough }
      : base;
  const stone = styleStone(style);
  return cachedMaterial(`t${terrain}|${styleKey(style)}`, () => {
    const textures = texturesFor(resolveColours(recipe, stone));
    const material = new THREE.MeshStandardMaterial({
      map: textures.map,
      bumpMap: textures.bump,
      bumpScale: recipe.depth ? 0.6 : 2.2,
      roughness: recipe.rough ?? 0.85,
      metalness: recipe.metal ?? 0,
    });
    if (recipe.glow && textures.glow) {
      material.emissive = new THREE.Color(recipe.glow);
      material.emissiveMap = textures.glow;
      material.emissiveIntensity = recipe.glowK ?? 1;
    }
    if (recipe.opacity) {
      material.transparent = true;
      material.opacity = recipe.opacity;
    }
    if (recipe.see) {
      // The bars are the height map: use it to cut out the holes, seen from above and below.
      material.alphaMap = textures.bump;
      material.alphaTest = 0.5;
      material.side = THREE.DoubleSide;
    }
    material.userData.flow = recipe.flow || 0;
    material.userData.glowK = material.emissiveIntensity;
    return material;
  });
}

/** Rock wall faces, cliff faces, rock tops and ceilings (rock seen from below) for a map style. */
export function rockMaterials(style) {
  const look = lookOf(style);
  const { rock, rock2 } = styleRock(style);
  const stone = styleStone(style);
  return cachedMaterial(`rock|${styleKey(style)}`, () => {
    const wallKind = look.wall?.kind ?? "rock";
    const wallTex = texturesFor({
      kind: "rock",
      ...painterSettings(look.wall || {}),
      c1: rock,
      c2: rock2,
      seed: 5,
    });
    // Cliffs are the sides of raised floors: masonry in built places, otherwise rock between floor and wall colours.
    const cliffTex = texturesFor({
      kind: wallKind === "bricks" ? "bricks" : "rock",
      c1: mixRgb(stone.floor, rock, 0.55),
      c2: stone.floor,
      seed: 8,
    });
    // Rock below the surface seen from under it: a darker version of the wall colour.
    const shadowed = {
      kind: "ground",
      c1: mixRgb(rock, [0, 0, 0], 0.55),
      c2: mixRgb(rock, [0, 0, 0], 0.2),
      period: 5,
      seed: 6,
    };
    const fromLook = (part) => ({
      ...painterSettings(part),
      c1: hexToRgb(part.c1),
      c2: hexToRgb(part.c2),
      seed: 6,
    });
    const topTex = texturesFor(look.top ? fromLook(look.top) : shadowed);
    const ceilingTex = texturesFor(look.ceiling ? fromLook(look.ceiling) : shadowed);
    const make = (t, rough) =>
      new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 3, roughness: rough });
    return {
      wall: make(wallTex, look.wall?.rough ?? 0.92),
      cliff: make(cliffTex, 0.9),
      top: make(topTex, look.top?.rough ?? 1),
      ceiling: make(ceilingTex, look.ceiling?.rough ?? 1),
    };
  });
}

/** Shared materials for object models. */
export function objectMaterials(style) {
  const stone = styleStone(style);
  return cachedMaterial(`objects|${styleKey(style)}`, () => {
    const wood = texturesFor({ kind: "plank", c1: hexToRgb("#4a2f17"), c2: hexToRgb("#7a512b"), seed: 21 });
    const statue = texturesFor({ kind: "rock", c1: hexToRgb("#77736b"), c2: hexToRgb("#a7a297"), seed: 23 });
    const dressed = texturesFor({
      kind: "bricks",
      c1: mixRgb(stone.floor, [0, 0, 0], 0.2),
      c2: stone.floor2,
      seed: 24,
    });
    const standard = (props) => new THREE.MeshStandardMaterial(props);
    return {
      wood: standard({ map: wood.map, bumpMap: wood.bump, bumpScale: 2, roughness: 0.8 }),
      darkWood: standard({
        map: wood.map,
        color: "#6b5b4b",
        bumpMap: wood.bump,
        bumpScale: 2,
        roughness: 0.85,
      }),
      iron: standard({ color: "#3b3b40", roughness: 0.45, metalness: 0.85 }),
      rust: standard({ color: "#4a3a30", roughness: 0.7, metalness: 0.6 }),
      gold: standard({ color: "#c9a03a", roughness: 0.32, metalness: 1 }),
      stone: standard({ map: statue.map, bumpMap: statue.bump, bumpScale: 2, roughness: 0.85 }),
      dressed: standard({ map: dressed.map, bumpMap: dressed.bump, bumpScale: 2, roughness: 0.9 }),
      bone: standard({ color: "#d6cdb6", roughness: 0.7 }),
      cloth: standard({ color: "#6b1f22", roughness: 0.95 }),
      leather: standard({ color: "#3e342c", roughness: 0.8 }),
      bossCloth: standard({ color: "#5a0f14", roughness: 0.9 }),
      skin: standard({ color: "#6d7a55", roughness: 0.7 }),
      foliage: standard({ color: "#2d4524", roughness: 0.95, flatShading: true }),
      bark: standard({ color: "#3d2c1e", roughness: 1 }),
      boulder: standard({
        map: statue.map,
        color: "#8f877c",
        bumpMap: statue.bump,
        bumpScale: 3,
        roughness: 0.95,
        flatShading: true,
      }),
      flame: new THREE.MeshBasicMaterial({
        color: "#ffae42",
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      ember: standard({ color: "#2a1a10", emissive: "#ff5a14", emissiveIntensity: 1.5 }),
      candle: standard({ color: "#e8dcc0", roughness: 0.6 }),
      portal: new THREE.MeshBasicMaterial({
        color: "#a064ff",
        transparent: true,
        opacity: 0.75,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
      portalRing: standard({ color: "#3a2a55", emissive: "#8a4fff", emissiveIntensity: 1.2, roughness: 0.4 }),
      trap: standard({ color: "#4a4440", roughness: 0.6, metalness: 0.5 }),
      danger: standard({ color: "#8e1b1b", emissive: "#5a0505", emissiveIntensity: 0.6, roughness: 0.6 }),
      crystal: standard({
        color: "#7fb0ff",
        emissive: "#4f7cff",
        emissiveIntensity: 1.4,
        roughness: 0.15,
        metalness: 0.1,
        flatShading: true,
      }),
      mushroomCap: standard({
        color: "#8a3fa6",
        emissive: "#5a1f7a",
        emissiveIntensity: 0.6,
        roughness: 0.7,
      }),
      mushroomStem: standard({ color: "#d9cfb8", roughness: 0.8 }),
      rubble: standard({ map: statue.map, color: "#9a9184", roughness: 0.95, flatShading: true }),
    };
  });
}

export { TEXTURE_SQUARES };
