/** Shared editor state. Mutate the properties; call emit() from events.js to tell the UI. */
import { FLOOR } from "../data/terrain.js";

export const editor = {
  /** The map being edited (see src/map/model.js). */
  map: null,
  /** Active tool id (see TOOLS in src/ui/toolbar.js). */
  tool: "paint",
  /** Terrain index painted by the terrain tools. */
  terrain: FLOOR,
  /** Object stamped by the object tool. */
  stamp: "door",
  /** Brush size in squares (1-3). */
  brush: 1,
  /** Height tool: how many levels above (or below) the current level it moves floors to. */
  heightRise: 1,
  /** Height tool mode: "paint" with the brush or "fill" a connected area. */
  heightMode: "paint",
  /** Grid square under the pointer, or null. */
  hover: null,
  /** Current pointer gesture, or null (see src/ui/pointer.js). */
  drag: null,
  /** Space bar held: drag pans. */
  spaceHeld: false,
};

/** Screen offset (x, y in CSS pixels) and zoom of the map in the editor canvas. */
export const view = { x: 0, y: 0, z: 1 };

export const ZOOM_LIMITS = { min: 0.15, max: 4 };

/** The screenshot shown over the map: position and scale in map pixels. */
export const reference = { image: null, x: 0, y: 0, scale: 1, opacity: 0.5, visible: true };
