/** The example map shown on first visit. */
import { FLOOR, WATER, LAVA, PIT, RUBBLE } from "../data/terrain.js";
import { createBlankMap, cellKey } from "./model.js";
import { paintSquare, setSurfaceRise, ensureLevel } from "./levels.js";

export function createSampleMap() {
  const map = createBlankMap(36, 26);
  map.title = "The Drowned Vault";
  map.sample = true;

  const area = (x, y, width, height, terrain) => {
    for (let row = y; row < y + height; row++) {
      for (let col = x; col < x + width; col++) paintSquare(map, col, row, terrain);
    }
  };
  // Ground level, with a level below it (pools) and two above (headroom for the raised shrine).
  ensureLevel(map, -1);
  ensureLevel(map, map.level + 2);
  const place = (x, y, type, extra = {}) => {
    map.obj[cellKey(x, y)] = { t: type, ...extra };
  };

  area(2, 10, 7, 6, FLOOR); // 1 entry hall
  area(9, 12, 5, 1, FLOOR);
  area(14, 8, 9, 10, FLOOR); // 2 flooded gallery
  area(16, 10, 5, 6, WATER);
  area(14, 1, 10, 3, FLOOR); // 3 shrine
  area(18, 4, 1, 4, FLOOR);
  area(23, 12, 4, 1, FLOOR);
  area(27, 9, 8, 9, FLOOR); // 4 forge
  area(29, 11, 4, 4, LAVA);
  area(18, 18, 1, 4, FLOOR);
  area(12, 22, 14, 3, FLOOR); // 5 collapsed cells
  for (const [x, y] of [
    [22, 23],
    [23, 23],
    [24, 22],
    [23, 24],
    [33, 15],
    [34, 16],
  ]) {
    paintSquare(map, x, y, RUBBLE);
  }
  paintSquare(map, 15, 23, PIT);

  place(3, 12, "stairs");
  place(13, 12, "door");
  place(18, 7, "door");
  place(18, 4, "stairs");
  place(26, 12, "secret");
  place(18, 19, "bars");
  place(18, 20, "trap");
  for (const [x, y] of [
    [15, 9],
    [21, 9],
    [15, 16],
    [21, 16],
  ]) {
    place(x, y, "pillar");
  }
  place(19, 1, "altar");
  place(16, 1, "statue");
  place(22, 1, "statue");
  place(33, 10, "chest");
  place(25, 24, "chest");
  place(30, 16, "boss");
  place(5, 14, "mob");
  place(7, 11, "mob");
  place(17, 12, "mob");
  [
    [5, 11],
    [18, 9],
    [15, 2],
    [28, 10],
    [13, 23],
  ].forEach(([x, y], i) => place(x, y, "num", { n: i + 1 }));
  place(23, 13, "text", { text: "Secret door (DC 15)" });

  // Heights last (they carry the objects with them): the shrine is a dais one level (5 ft) up,
  // reached by stairs; the gallery pool and the forge's lava sit a level down.
  for (let y = 1; y <= 3; y++) for (let x = 14; x <= 23; x++) setSurfaceRise(map, x, y, 1);
  for (let y = 10; y <= 15; y++) for (let x = 16; x <= 20; x++) setSurfaceRise(map, x, y, -1);
  for (let y = 11; y <= 14; y++) for (let x = 29; x <= 32; x++) setSurfaceRise(map, x, y, -1);

  Object.assign(map.notes, {
    1: "Entry hall. Stairs up to the surface. Two goblin lookouts.",
    2: "Flooded gallery. Knee-deep water is difficult terrain; an eel waits in the pool.",
    3: "Shrine of the tide, on a dais 5 ft up. The altar holds the vault key; the statues wake if it is taken.",
    4: "Forge. Boss fight. Lava deals 10 (3d6) fire damage on entry.",
    5: "Collapsed cells. Rubble is difficult terrain; hidden pit (DC 13 Perception).",
  });
  return map;
}
