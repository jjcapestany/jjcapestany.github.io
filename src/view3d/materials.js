/**
 * PBR materials for the 3D view: one per terrain (its recipe in terrain-recipes.js, tinted by the
 * map style's look in style-looks.js), walls, cliffs and the materials objects are built from.
 * Textures come from textures.js and are cached, as are the materials.
 */
import * as THREE from "three";
import { MAP_STYLES } from "../data/map-styles.js";
import { STYLE_LOOKS } from "./style-looks.js";
import { paintRecipe } from "./textures.js";
import { hexToRgb, mixRgb } from "./colour.js";
import { recipeFor } from "./terrain-recipes.js";

/** Neutral stone the style colours are pulled towards, so floors read as stone rather than paint. */
const STONE = hexToRgb("#8b857b");
const DARK_STONE = hexToRgb("#3f3b36");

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
      spike: standard({ color: "#9a9aa2", roughness: 0.35, metalness: 0.45 }),
      grassBlade: standard({ color: "#5d7f32", roughness: 0.9, side: THREE.DoubleSide }),
      rubble: standard({ map: statue.map, color: "#9a9184", roughness: 0.95, flatShading: true }),
    };
  });
}
