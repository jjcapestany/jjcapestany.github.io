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
      "The mountain has split open over a lake of lava, and somewhere below the ash, a forgotten shrine is still burning.",
    load: () => import("./templates/molten-chasm.js"),
  },
  {
    name: "Tideheart Sanctum",
    description:
      "Far beneath the waves, a drowned god's temple overlooks the abyss, where its throne waits for something vast to rise.",
    load: () => import("./templates/tideheart-sanctum.js"),
  },
  {
    name: "Stormreach Spire",
    description:
      "High above the clouds floats a white citadel of swaying bridges, where a single wrong step means a very long fall.",
    load: () => import("./templates/stormreach-spire.js"),
  },
  {
    name: "The Shattered Core",
    description:
      "Deep underground, the stone itself has started to move, and at the centre of it all a cracked crater beats like a heart.",
    load: () => import("./templates/shattered-core.js"),
  },
  {
    name: "Redmourn Abbey",
    description:
      "Sinners climb the hill to confess at the crimson abbey, but none of those who kneel at its altar ever come back down.",
    load: () => import("./templates/redmourn-abbey.js"),
  },
];
