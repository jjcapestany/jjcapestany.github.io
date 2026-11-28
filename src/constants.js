/** Size of one grid square in map pixels (1 square = 5 ft). */
export const CELL = 32;

/** Margin around the map in exported images, in map pixels. */
export const EXPORT_PADDING = 16;

export const FONT = '"Spline Sans",system-ui,sans-serif';

export const MAP_SIZE = { min: 4, max: 200, editorMin: 8, editorMax: 150 };

export const MAX_TITLE_LENGTH = 80;
export const MAX_LABEL_LENGTH = 120;
export const MAX_NOTE_LENGTH = 4000;

/** Elevation levels per square and the feet each level can stand for. */
export const ELEVATION = { min: -2, max: 3, steps: [10, 5], defaultStep: 10 };
