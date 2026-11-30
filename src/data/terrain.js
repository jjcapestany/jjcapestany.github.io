/**
 * Terrain types. A map cell stores an index into TERRAINS, so saved maps depend on this order:
 * never reorder or remove entries, only append. Hidden entries stay so their indexes stay taken (readMapFile turns them into water).
 *
 * name     label in the palette
 * pattern  how drawTerrainCell decorates the square (Water, Lava, Pit and Rubble have none: they are
 *          drawn in the map style's colours, see src/render/terrain.js)
 * fill     background colour as [normal, print]; omitted = the map style's floor colour
 * marks    pattern colour as [normal, print]; omitted = the map style's ink colour
 * note     D&D rules suggestion shown in the status bar
 * hidden   kept only so old maps load; not offered in the palette
 */
export const TERRAINS = [
  {
    name: "Rock",
    note: "Solid rock",
  },
  {
    name: "Floor",
    note: "Open floor",
  },
  {
    name: "Water",
    note: "Water: swim or wade, difficult terrain",
  },
  {
    name: "Lava",
    note: "Lava: fire damage on entry",
  },
  {
    name: "Pit",
    note: "Pit or chasm: falling damage",
  },
  {
    name: "Rubble",
    note: "Rubble: difficult terrain",
  },
  {
    name: "Deep water",
    pattern: "waves",
    fill: ["#2f6fb0", "#c4c4c4"],
    marks: ["#a9d6f7", "#000"],
    note: "Deep water: swim (Athletics), can go under",
  },
  {
    name: "Ice",
    pattern: "cracks",
    fill: ["#d4f1fb", "#fff"],
    marks: ["#6fb2cf", "#000"],
    note: "Slippery ice: difficult terrain, DC 10 Dex (Acrobatics) or prone",
  },
  {
    name: "Snow",
    pattern: "dots",
    fill: ["#f3f7fa", "#fff"],
    marks: ["#93adc2", "#777"],
    note: "Deep snow: difficult terrain",
  },
  {
    name: "Sand",
    pattern: "dots",
    fill: ["#e6cf96", "#f1f1f1"],
    marks: ["#b08f52", "#555"],
    note: "Loose sand: difficult terrain",
  },
  {
    name: "Grass",
    pattern: "tufts",
    fill: ["#8fbf5a", "#eee"],
    marks: ["#4b7a29", "#000"],
    note: "Open ground",
  },
  {
    name: "Mushrooms",
    pattern: "shrooms",
    marks: ["#a24fc2", "#000"],
    note: "Fungus: spores may poison",
  },
  {
    name: "Roots",
    pattern: "roots",
    marks: ["#6b4a26", "#000"],
    note: "Tangled roots: difficult terrain",
  },
  {
    name: "Web",
    pattern: "web",
    marks: ["#7f858f", "#555"],
    note: "Webs fill the space: difficult terrain, may restrain",
  },
  {
    name: "Crystal",
    pattern: "shards",
    marks: ["#6f9cff", "#000"],
    note: "Crystals: dim glow, sharp edges",
  },
  {
    name: "Swamp",
    pattern: "reeds",
    fill: ["#6f7a3e", "#d2d2d2"],
    marks: ["#363d1b", "#000"],
    note: "Bog: difficult terrain",
  },
  {
    name: "Slime",
    pattern: "bubbles",
    fill: ["#b5d63a", "#e3e3e3"],
    marks: ["#5f7d0c", "#000"],
    note: "Plague slime: poison damage on contact",
  },
  {
    name: "Green lava",
    pattern: "lavadots",
    fill: ["#38c95a", "#d9d9d9"],
    marks: ["#c6ffa3", "#000"],
    note: "Green lava: fire damage on entry",
  },
  {
    name: "Void",
    pattern: "swirl",
    fill: ["#3b2457", "#9a9a9a"],
    marks: ["#b08ae6", "#fff"],
    note: "Shadow: darkness, necrotic damage",
  },
  {
    name: "Bones",
    pattern: "bones",
    marks: ["#7d7668", "#000"],
    note: "Bone piles: difficult terrain",
  },
  {
    name: "Wood",
    pattern: "planks",
    fill: ["#a9773f", "#f0f0f0"],
    marks: ["#5a3814", "#000"],
    note: "Wooden floor or bridge",
  },
  {
    name: "Tiles",
    pattern: "tiles",
    marks: ["rgba(0,0,0,.3)", "rgba(0,0,0,.55)"],
    note: "Worked stone floor",
  },
  {
    name: "Carpet",
    pattern: "carpet",
    fill: ["#9e2a2b", "#e6e6e6"],
    marks: ["#e0b341", "#000"],
    note: "Carpet or rug",
  },
  {
    name: "Shallow water",
    pattern: "ripples",
    fill: ["#cdeaf6", "#f3f8fb"],
    marks: ["#5aa1cf", "#000"],
    note: "Shallow water: wade, difficult terrain",
  },
  {
    name: "Rapids",
    pattern: "streaks",
    fill: ["#4d9fe0", "#d6d6d6"],
    marks: ["#eaf6ff", "#000"],
    note: "Rapids: strong current, Athletics or be swept along",
    hidden: true,
  },
  {
    name: "Mud",
    pattern: "blobs",
    fill: ["#7a5a3a", "#d0d0d0"],
    marks: ["#5a4028", "#000"],
    note: "Mud: difficult terrain",
  },
  {
    name: "Cooled lava",
    pattern: "glowcracks",
    fill: ["#2a2422", "#808080"],
    marks: ["#ff7a2b", "#fff"],
    note: "Cooled lava: hot crust, may crack",
  },
  {
    name: "Ash",
    pattern: "embers",
    fill: ["#8d8a86", "#e8e8e8"],
    marks: ["#4a4845", "#555"],
    note: "Ash: lightly obscured when stirred up",
  },
  {
    name: "Oil",
    pattern: "sheen",
    fill: ["#27242c", "#a0a0a0"],
    marks: ["#7f95d8", "#fff"],
    note: "Oil: slippery and flammable",
  },
  {
    name: "Blood",
    pattern: "blobs",
    fill: ["#7e161b", "#c9c9c9"],
    marks: ["#b9333a", "#000"],
    note: "Blood pool: slippery",
  },
  {
    name: "Quicksand",
    pattern: "rings",
    fill: ["#d2b06a", "#ededed"],
    marks: ["#9a7a3c", "#000"],
    note: "Quicksand: sink and become restrained",
  },
  {
    name: "Thorns",
    pattern: "thorns",
    marks: ["#5d4a1f", "#000"],
    note: "Thorns: difficult terrain, piercing damage",
  },
  {
    name: "Dirt",
    pattern: "dots",
    fill: ["#b69a74", "#f2f2f2"],
    marks: ["#76603f", "#666"],
    note: "Dirt: open ground",
  },
  {
    name: "Moss",
    pattern: "clumps",
    fill: ["#5f8a4a", "#e3e3e3"],
    marks: ["#86ba62", "#999"],
    note: "Moss: soft ground, quiet footsteps",
  },
  {
    name: "Cobbles",
    pattern: "cobbles",
    marks: ["rgba(0,0,0,.45)", "#000"],
    note: "Cobblestones: worked floor",
  },
  {
    name: "Grate",
    pattern: "grate",
    fill: ["#6d737a", "#dcdcdc"],
    marks: ["#2c3035", "#000"],
    note: "Metal grating: you can see below",
  },
  {
    name: "Arcane",
    pattern: "rune",
    fill: ["#2c3a78", "#e6e6e6"],
    marks: ["#8fd3ff", "#000"],
    note: "Arcane runes: magical effects",
  },
  {
    name: "Sacred",
    pattern: "rune",
    fill: ["#f3e3a4", "#fff"],
    marks: ["#c4921a", "#000"],
    note: "Holy ground: radiant effects",
  },
  {
    // A square with no floor of its own: you see (and fall) down to the level below.
    name: "Open air",
    pattern: "air",
    note: "Open air: no floor here, it drops to the level below",
  },
  {
    name: "Blue lava",
    pattern: "lavadots",
    fill: ["#2f7fe0", "#d9d9d9"],
    marks: ["#b8ecff", "#000"],
    note: "Blue lava: fire damage on entry",
  },
  {
    name: "Tall grass",
    pattern: "tallgrass",
    fill: ["#6e9a3e", "#e6e6e6"],
    marks: ["#2f5419", "#000"],
    note: "Tall grass: lightly obscured, difficult terrain",
  },
  {
    name: "Sewer water",
    pattern: "sewage",
    fill: ["#5c5934", "#cfcfcf"],
    marks: ["#2f2d17", "#000"],
    note: "Sewer water: difficult terrain, filth may cause disease",
  },
  {
    name: "Treasure",
    pattern: "coins",
    fill: ["#d4ab45", "#f2f2f2"],
    marks: ["#7a5510", "#000"],
    note: "Treasure hoard: coins underfoot, difficult terrain",
  },
  {
    name: "Marble",
    pattern: "marble",
    fill: ["#ece7df", "#fff"],
    marks: ["#8f8478", "#666"],
    note: "Polished marble floor",
  },
  {
    name: "Straw",
    pattern: "straw",
    fill: ["#d9bd6c", "#f0f0f0"],
    marks: ["#94742a", "#555"],
    note: "Loose straw: flammable",
  },
  {
    name: "Spikes",
    pattern: "spikes",
    marks: ["rgba(0,0,0,.65)", "#000"],
    note: "Spikes: difficult terrain, piercing damage on entry",
  },
];

/** Palette sections in order: [heading, terrain names in order]. Only the palette uses this, so regroup freely. */
export const TERRAIN_GROUPS = [
  ["Basics", ["Rock", "Floor", "Open air", "Pit"]],
  ["Built floors", ["Tiles", "Marble", "Cobbles", "Wood", "Straw", "Carpet", "Grate"]],
  ["Ground", ["Dirt", "Rubble", "Sand", "Mud", "Snow", "Ice"]],
  ["Plants", ["Grass", "Tall grass", "Moss", "Roots", "Thorns", "Mushrooms"]],
  ["Water", ["Shallow water", "Water", "Deep water", "Swamp", "Sewer water"]],
  ["Fire", ["Lava", "Cooled lava", "Ash", "Green lava", "Blue lava"]],
  ["Hazards", ["Spikes", "Quicksand", "Slime", "Oil", "Blood", "Bones", "Treasure", "Web"]],
  ["Magic", ["Arcane", "Sacred", "Crystal", "Void"]],
];

/** The index of the terrain called `name` (-1 if there is none). */
export const terrainIndex = (name) => TERRAINS.findIndex((info) => info.name === name);

export const ROCK = 0;
export const FLOOR = 1;
export const WATER = 2;
export const LAVA = 3;
export const PIT = 4;
export const RUBBLE = 5;
/** No floor: open down to the level below (see src/map/levels.js). */
export const AIR = 38;
