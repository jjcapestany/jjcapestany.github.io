/**
 * Ready-made maps offered by the Templates button. Each one is a map file (src/map/map-file.js) in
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
];
