/**
 * Minimal event hub so modules can react to changes without importing each other.
 *
 * Events:
 *   "map"      the map changed (terrain, objects, size, style, title...): redraw and save
 *   "history"  the undo/redo stacks changed
 *   "tool"     the active tool, terrain, object or brush changed
 *   "view"     pan/zoom or hover changed: redraw only
 */
const listeners = new Map();

export function on(event, listener) {
  if (!listeners.has(event)) listeners.set(event, []);
  listeners.get(event).push(listener);
}

export function emit(event) {
  for (const listener of listeners.get(event) || []) listener();
}
