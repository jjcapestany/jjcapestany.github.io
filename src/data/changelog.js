/**
 * Patch notes shown by the Patch notes button (bottom of the tool rail), newest first. A new entry is
 * added each time the app is pushed to main, after asking the user what the notes should say (see
 * CLAUDE.md, "Releasing").
 *
 *   { version: "1.1", date: "2026-12-01", title: "optional headline",
 *     notes: ["A plain line", { heading: "Fixed", items: ["A line under a heading"] }] }
 */
export const CHANGELOG = [
  {
    version: "1.2",
    date: "2026-11-30",
    title: "Sky, sea and stone",
    notes: [
      'Map settings has a new "Below the bottom" choice: solid rock, open sky, or water or lava far below.',
      "Three new templates: Tideheart Sanctum, Redmourn Abbey and Stormreach Spire.",
      "Stairs and ramps keep the direction you turn them.",
      "A tidier header: New ▾ holds blank maps, templates and screenshot tracing, and you switch between 2D and 3D from the corner of the map.",
    ],
  },
  {
    version: "1.1",
    date: "2026-11-29",
    title: "More styles, more terrain",
    notes: [
      "25 new map styles and 6 new terrains: tall grass, sewer water, treasure, marble, straw and spikes.",
      "A cleaner side panel that follows your tool, with map options moved to Map settings.",
      "A sharper new logo!",
    ],
  },
  {
    version: "1.0.1",
    date: "2026-11-28",
    notes: ["New logo!"],
  },
  {
    version: "1.0",
    date: "2026-11-28",
    notes: [
      "Griddle Map Maker is now live! Make grid battle maps for your games, one 5 ft square at a time, and export them as PNGs for your VTT.",
      {
        heading: "What you can do",
        items: [
          "Paint rooms, corridors and terrain: water, lava, pits, ice, grass, webs and more.",
          "Add doors, stairs, pillars, furniture, room numbers and labels.",
          "Stack levels on top of each other for balconies, pits and multi-floor dungeons.",
          "Pick from over 30 map styles, from forests and canyons to castles, sewers and frozen citadels.",
          "Trace a map from a screenshot: drop in a picture and build the floors from it automatically.",
          "Explore your map in 3D, or walk through it in first person.",
          "Start from a template, or from the empty room you get on your first visit.",
          "Save your map to a file and open it again later.",
        ],
      },
    ],
  },
];
