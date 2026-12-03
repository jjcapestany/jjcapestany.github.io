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
    version: "1.3",
    date: "2026-12-02",
    title: "Doors and depths",
    notes: [
      "New template: The Shattered Core, a seven-level cave around a chasm and a sunken heart.",
      "Tideheart Sanctum is rebuilt around a spiral-stair atrium and a terrace over the abyss; Molten Chasm and Redmourn Abbey got a polish pass.",
      "Templates open on the level that shows them best.",
      "3D: water, lava and other liquids now sit sunk in pools instead of building up.",
      "New icons for statues (an obelisk), monsters and bosses.",
      "3D: doors fill a 10 ft opening, the wall above doors lines up with the walls around it, and secret doors finally blend in.",
    ],
  },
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
