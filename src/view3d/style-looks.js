/**
 * How each map style looks in 3D: the floor (plain Floor squares, and the base of Rubble, Web and
 * Crystal; Tiles and Cobbles take its colours), rock walls, the tops of rock (cut tops, the indoor
 * roof seen from above) and ceilings (rock seen from below; dark rock unless given). Keyed by map
 * style key. Each part is a texture recipe for textures.js: `kind` (painter),
 * colours c1/c2 (hex), optional painter settings (period, speck, speckK) and `rough`.
 * A style with no entry, or a missing part, falls back to colours derived from the 2D style.
 *
 * Built places get masonry walls (bricks), wild ones natural rock or, where the "rock" of the map
 * is really thick woods, foliage.
 */
export const STYLE_LOOKS = {
  stone: {
    floor: { kind: "flag", c1: "#86827b", c2: "#a8a49b" },
    wall: { kind: "rock", c1: "#36373a", c2: "#5c5d61" },
  },
  parchment: {
    floor: { kind: "flag", c1: "#a38c66", c2: "#c4ad84" },
    wall: { kind: "rock", c1: "#56432e", c2: "#7d6548" },
  },
  torch: {
    floor: { kind: "flag", c1: "#544c44", c2: "#6e6458" },
    wall: { kind: "rock", c1: "#29251f", c2: "#433d36" },
  },
  frost: {
    floor: { kind: "cracks", c1: "#aac2d0", c2: "#dbe8ef", rough: 0.35 },
    wall: { kind: "rock", c1: "#3b5166", c2: "#6c879e" },
    top: { kind: "ground", c1: "#d7e1ea", c2: "#f4f8fb", speck: 0.03, speckK: 0.92 },
  },
  void: {
    floor: { kind: "flag", c1: "#28203a", c2: "#3d3253" },
    wall: { kind: "rock", c1: "#120d1c", c2: "#2c2140" },
  },
  molten: {
    floor: { kind: "cracks", c1: "#2a211e", c2: "#463833", rough: 0.9 },
    wall: { kind: "rock", c1: "#1c1311", c2: "#3b2a23" },
    top: { kind: "ground", c1: "#3c3936", c2: "#5d5a56", rough: 1 },
  },
  plague: {
    floor: { kind: "flag", c1: "#474d45", c2: "#5e6559" },
    wall: { kind: "bricks", c1: "#292f2b", c2: "#404840" },
  },
  hellfire: {
    floor: { kind: "flag", c1: "#7e523a", c2: "#a06c4c" },
    wall: { kind: "rock", c1: "#4a1c12", c2: "#70301d" },
    top: { kind: "ground", c1: "#2a1510", c2: "#4a261a" },
  },
  titan: {
    floor: { kind: "tile", c1: "#9fa6b1", c2: "#c0c6cf", rough: 0.5 },
    wall: { kind: "bricks", c1: "#38404c", c2: "#56606e" },
  },
  jungle: {
    floor: { kind: "flag", c1: "#878259", c2: "#a39e76" },
    wall: { kind: "bricks", c1: "#3c4934", c2: "#5a6748" },
    top: { kind: "grass", c1: "#3f6230", c2: "#26391b" },
  },
  moon: {
    floor: { kind: "ground", c1: "#636c80", c2: "#8b94a8", period: 5 },
    wall: { kind: "rock", c1: "#29234a", c2: "#463d6a" },
    top: { kind: "foliage", c1: "#1d2b32", c2: "#38504f" },
    ceiling: { kind: "foliage", c1: "#151f25", c2: "#2a3c3c" },
  },
  forge: {
    floor: { kind: "tile", c1: "#7b7062", c2: "#998d7b", rough: 0.7 },
    wall: { kind: "bricks", c1: "#3a2e25", c2: "#5c4b3d" },
  },
  scarlet: {
    floor: { kind: "tile", c1: "#c9c0ae", c2: "#e8e1d2", rough: 0.35 },
    wall: { kind: "bricks", c1: "#857d70", c2: "#a59d8e" },
    top: { kind: "shingle", c1: "#4a1416", c2: "#6e2226" },
  },
  tide: {
    floor: { kind: "flag", c1: "#5f8a84", c2: "#86afa7", rough: 0.5 },
    wall: { kind: "rock", c1: "#103b45", c2: "#2b6670" },
  },
  desert: {
    floor: { kind: "flag", c1: "#bb9a6b", c2: "#d9bc8c" },
    wall: { kind: "bricks", c1: "#99693a", c2: "#bb8a5c" },
    top: { kind: "ground", c1: "#b89a63", c2: "#d6bd86", period: 6, speck: 0.12, speckK: 0.8 },
  },
  icecrown: {
    floor: { kind: "tile", c1: "#465e70", c2: "#647e92", rough: 0.3 },
    wall: { kind: "bricks", c1: "#1b2b3b", c2: "#35495f" },
    top: { kind: "ground", c1: "#9fb3c4", c2: "#d4e0ea", speck: 0.03, speckK: 0.92 },
  },
  forest: {
    floor: { kind: "leaves", c1: "#5e4a2a", c2: "#8a6a38", rough: 0.95 },
    wall: { kind: "foliage", c1: "#1c3519", c2: "#3d5e2b" },
    top: { kind: "foliage", c1: "#22401d", c2: "#4a6e30" },
    ceiling: { kind: "foliage", c1: "#16290f", c2: "#2e4a20" },
  },
  bog: {
    floor: { kind: "ground", c1: "#46432a", c2: "#625d3a", rough: 0.6, speck: 0.05 },
    wall: { kind: "foliage", c1: "#232c1c", c2: "#414b2b" },
    top: { kind: "foliage", c1: "#29331f", c2: "#4b5430" },
    ceiling: { kind: "foliage", c1: "#1c2416", c2: "#343c22" },
  },
  fungal: {
    floor: { kind: "ground", c1: "#35293a", c2: "#544060", period: 5 },
    wall: { kind: "rock", c1: "#1c1424", c2: "#3a2c4a" },
  },
  mountain: {
    floor: { kind: "ground", c1: "#88857e", c2: "#a9a69e", speck: 0.16, speckK: 0.7 },
    wall: { kind: "rock", c1: "#50545a", c2: "#7f838a" },
    top: { kind: "ground", c1: "#6c7077", c2: "#8f939a", speck: 0.12, speckK: 0.75 },
  },
  coast: {
    floor: { kind: "ground", c1: "#cfb684", c2: "#ead7a8", period: 6, speck: 0.1, speckK: 0.85 },
    wall: { kind: "rock", c1: "#aaa392", c2: "#d6d0c0" },
    top: { kind: "grass", c1: "#6d8c3c", c2: "#4a6528" },
  },
  grassland: {
    floor: { kind: "grass", c1: "#6c8445", c2: "#4b5f30" },
    wall: { kind: "foliage", c1: "#27451f", c2: "#4a7032" },
    top: { kind: "foliage", c1: "#2c4e22", c2: "#557a36" },
    ceiling: { kind: "foliage", c1: "#1e3816", c2: "#3a5a28" },
  },
  canyon: {
    floor: { kind: "ground", c1: "#9c6440", c2: "#c49a6c", period: 6, speck: 0.14, speckK: 0.75 },
    wall: { kind: "rock", c1: "#843d22", c2: "#b8663c" },
    top: { kind: "ground", c1: "#9a5a32", c2: "#b87244", period: 5 },
  },
  city: {
    floor: { kind: "cobble", c1: "#77746e", c2: "#9c9890" },
    wall: { kind: "bricks", c1: "#6b4637", c2: "#8f6650" },
    top: { kind: "shingle", c1: "#4a3532", c2: "#6e4c45" },
  },
  sewer: {
    floor: { kind: "flag", c1: "#495449", c2: "#626d5c", rough: 0.4 },
    wall: { kind: "bricks", c1: "#353b32", c2: "#50584a" },
  },
  castle: {
    floor: { kind: "flag", c1: "#8a8373", c2: "#aaa292" },
    wall: { kind: "bricks", c1: "#69655d", c2: "#8e897f" },
    top: { kind: "shingle", c1: "#3c4148", c2: "#575d66" },
  },
  tavern: {
    floor: { kind: "plank", c1: "#6a4524", c2: "#94653a" },
    wall: { kind: "timber", c1: "#d6cbb2", c2: "#4a3120" },
    top: { kind: "shingle", c1: "#5e4a2c", c2: "#866c40" },
  },
  harbor: {
    floor: { kind: "plank", c1: "#625a50", c2: "#8a8073" },
    wall: { kind: "bricks", c1: "#474b4f", c2: "#666b70" },
    top: { kind: "shingle", c1: "#363c44", c2: "#505862" },
  },
  sketch: {
    floor: { kind: "tile", c1: "#c9c6bd", c2: "#e6e3da", rough: 0.6 },
    wall: { kind: "rock", c1: "#8a8780", c2: "#b4b1a9" },
    top: { kind: "ground", c1: "#d6d2c8", c2: "#eeebe3" },
  },
  crystal: {
    floor: { kind: "cracks", c1: "#2e2a3c", c2: "#4a4460", rough: 0.4 },
    wall: { kind: "rock", c1: "#1a1426", c2: "#3a2e50" },
  },
  mine: {
    floor: { kind: "ground", c1: "#6e5a44", c2: "#8f7a5e", speck: 0.12, speckK: 0.75 },
    wall: { kind: "rock", c1: "#3a2e24", c2: "#5e4a3a" },
    top: { kind: "ground", c1: "#5a4a3a", c2: "#7a6650", rough: 1 },
  },
  marble: {
    floor: { kind: "tile", c1: "#d8d6d0", c2: "#f4f3ef", rough: 0.25 },
    wall: { kind: "bricks", c1: "#b8b5ae", c2: "#dcd9d2" },
    top: { kind: "shingle", c1: "#bdb8ac", c2: "#dedad0" },
  },
  barrow: {
    floor: { kind: "flag", c1: "#6e6a58", c2: "#8e8a74" },
    wall: { kind: "rock", c1: "#33392a", c2: "#545c44" },
    top: { kind: "grass", c1: "#4e6a34", c2: "#334a22" },
  },
  village: {
    floor: { kind: "ground", c1: "#8e7a52", c2: "#b09a6a", period: 6, speck: 0.08 },
    wall: { kind: "timber", c1: "#e0d4b4", c2: "#5a4024" },
    top: { kind: "shingle", c1: "#9a8240", c2: "#c0a65a" },
  },
  palace: {
    floor: { kind: "tile", c1: "#cfc4ae", c2: "#efe6d2", rough: 0.3 },
    wall: { kind: "bricks", c1: "#6e2236", c2: "#8e3a4e" },
    top: { kind: "shingle", c1: "#3a2a5a", c2: "#544078" },
  },
  shadow: {
    floor: { kind: "flag", c1: "#3e3e42", c2: "#58585e" },
    wall: { kind: "rock", c1: "#1c1c20", c2: "#38383e" },
    top: { kind: "ground", c1: "#2c2c30", c2: "#444449" },
  },
  fairy: {
    floor: { kind: "grass", c1: "#3a7a6a", c2: "#24504a" },
    wall: { kind: "foliage", c1: "#3a1a4a", c2: "#6a3a7a" },
    top: { kind: "foliage", c1: "#4a2060", c2: "#7a4a8a" },
    ceiling: { kind: "foliage", c1: "#2a1036", c2: "#4a2a5a" },
  },
  flesh: {
    floor: { kind: "ground", c1: "#5a2a34", c2: "#7e3e4a", period: 5, rough: 0.35 },
    wall: { kind: "rock", c1: "#3a121c", c2: "#6a2632" },
    top: { kind: "ground", c1: "#4a1822", c2: "#6e2a36", period: 4 },
  },
  stars: {
    floor: { kind: "tile", c1: "#1e2748", c2: "#303c66", rough: 0.3 },
    wall: { kind: "rock", c1: "#0c1228", c2: "#222c50" },
    top: { kind: "ground", c1: "#141a34", c2: "#e8eeff", speck: 0.03, speckK: 0.95 },
  },
  snowy: {
    floor: { kind: "ground", c1: "#c9d2dc", c2: "#eef2f6", speck: 0.03, speckK: 0.92 },
    wall: { kind: "rock", c1: "#6a7684", c2: "#9aa6b4" },
    top: { kind: "ground", c1: "#e4eaf0", c2: "#ffffff", speck: 0.03, speckK: 0.92 },
  },
  slate: {
    floor: { kind: "flag", c1: "#5e6670", c2: "#7c8590", rough: 0.4 },
    wall: { kind: "rock", c1: "#1e242c", c2: "#3a434e" },
    top: { kind: "ground", c1: "#2e353e", c2: "#48515c" },
  },
  volcanic: {
    floor: { kind: "ground", c1: "#4a4644", c2: "#6e6a66", rough: 1, speck: 0.1 },
    wall: { kind: "rock", c1: "#1a1716", c2: "#38322f" },
    top: { kind: "ground", c1: "#2a2725", c2: "#45403c", rough: 1 },
  },
  quarry: {
    floor: { kind: "flag", c1: "#b4a88c", c2: "#d4c9ae" },
    wall: { kind: "bricks", c1: "#9a8a6a", c2: "#bcae8e" },
    top: { kind: "ground", c1: "#a69878", c2: "#c4b898" },
  },
  highland: {
    floor: { kind: "ground", c1: "#7e7c6a", c2: "#a19e88", period: 5 },
    wall: { kind: "rock", c1: "#3e4a3a", c2: "#64705c" },
    top: { kind: "foliage", c1: "#4e3e52", c2: "#6e5a6e" },
  },
  shore: {
    floor: { kind: "ground", c1: "#8a8e8c", c2: "#b4b8b4", speck: 0.2, speckK: 0.7 },
    wall: { kind: "rock", c1: "#3e464c", c2: "#666e74" },
    top: { kind: "ground", c1: "#dfe6ea", c2: "#f6f9fa", speck: 0.04, speckK: 0.9 },
  },
  reef: {
    floor: { kind: "ground", c1: "#c9b48a", c2: "#e6d4aa", period: 6, speck: 0.1, speckK: 0.85 },
    wall: { kind: "rock", c1: "#a0443a", c2: "#d4786a" },
    top: { kind: "ground", c1: "#c06a5a", c2: "#e09080", period: 4 },
  },
  wreck: {
    floor: { kind: "plank", c1: "#3a3226", c2: "#54483a" },
    wall: { kind: "rock", c1: "#142230", c2: "#2c3e50" },
    top: { kind: "ground", c1: "#1c2a36", c2: "#34465a" },
  },
  river: {
    floor: { kind: "ground", c1: "#7a6a48", c2: "#9a8a62", rough: 0.6, speck: 0.05 },
    wall: { kind: "foliage", c1: "#2a5a2a", c2: "#4e8a3e" },
    top: { kind: "foliage", c1: "#2e6a2e", c2: "#5a9a44" },
    ceiling: { kind: "foliage", c1: "#1e4a1e", c2: "#3a6a2e" },
  },
  autumn: {
    floor: { kind: "leaves", c1: "#6a4220", c2: "#9a6a34", rough: 0.95 },
    wall: { kind: "foliage", c1: "#6a2a10", c2: "#b8601e" },
    top: { kind: "foliage", c1: "#8a3a14", c2: "#d08030" },
    ceiling: { kind: "foliage", c1: "#4a1e0c", c2: "#7a3a16" },
  },
  meadow: {
    floor: { kind: "grass", c1: "#7a9a4a", c2: "#5a7a34" },
    wall: { kind: "foliage", c1: "#6a4a7a", c2: "#a07ab0" },
    top: { kind: "foliage", c1: "#7a5a8a", c2: "#c08ac0" },
    ceiling: { kind: "foliage", c1: "#4a3456", c2: "#6e5080" },
  },
  savanna: {
    floor: { kind: "grass", c1: "#b09a4a", c2: "#8a7a34" },
    wall: { kind: "foliage", c1: "#5a6a2a", c2: "#8a9a40" },
    top: { kind: "grass", c1: "#b8a048", c2: "#8e7a30" },
  },
  birch: {
    floor: { kind: "leaves", c1: "#8a8a5a", c2: "#b4b07a", rough: 0.9 },
    wall: { kind: "foliage", c1: "#5a7a3a", c2: "#9cbc6a" },
    top: { kind: "foliage", c1: "#6a8a40", c2: "#a8c870" },
    ceiling: { kind: "foliage", c1: "#3e5a2a", c2: "#6a8a44" },
  },
  grotto: {
    floor: { kind: "flag", c1: "#7e7b72", c2: "#9c998f", rough: 0.35 },
    wall: { kind: "rock", c1: "#b8ac90", c2: "#dcd0b4" },
  },
};
