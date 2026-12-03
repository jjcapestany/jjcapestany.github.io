/**
 * Ready-made maps offered by New ▾ → From a template…. Each one is a map file (src/map/map-file.js) in
 * src/data/templates/, loaded only when the Templates dialog opens. To add one, save the map, wrap the
 * file's JSON as `export default {...};` in a new module there and list it here; keep the import a plain
 * "./templates/name.js" string so the deploy versions it. Descriptions read as a short adventure hook.
 */
export const TEMPLATES = [
  {
    name: "Molten Chasm",
    description:
      "The mountain has split open and the lava is still cooling. Somewhere below the ash, a forgotten shrine keeps burning, and whatever tends its fires has noticed the intruders.",
    load: () => import("./templates/molten-chasm.js"),
  },
  {
    name: "Tideheart Sanctum",
    description:
      "Far beneath the waves, a temple to a drowned god still holds its air. A sea witch guards the lower halls, a great stair winds up the atrium wall, and on the terrace above the abyss the sanctum's lord sits waiting for something vast to rise from the deep.",
    load: () => import("./templates/tideheart-sanctum.js"),
  },
  {
    name: "Redmourn Abbey",
    description:
      "Sinners climb the hill to confess in the crimson abbey, and none of them come back down. Past the drowned gardens and the long nave, its inquisitor weighs every soul on the altar above, and the channel of blood never runs dry.",
    load: () => import("./templates/redmourn-abbey.js"),
  },
  {
    name: "Stormreach Spire",
    description:
      "High above the clouds, a citadel of white stone floats on the winds that built it. Its bridges sway, its shrines still answer the storm, and one wrong step is a very long fall.",
    load: () => import("./templates/stormreach-spire.js"),
  },
];
