/**
 * Editing marks drawn over the 3D scene, as in 2D: a yellow brush-sized outline on the square under
 * the cursor, and the yellow preview of a room or corridor being dragged out.
 */
import * as THREE from "three";
import { editor } from "../app/state.js";
import { ROCK } from "../data/terrain.js";
import { inBounds } from "../map/squares.js";
import { brushCells } from "../map/editing.js";
import { surfaceAt } from "../map/level-view.js";
import { shapeCells, hoverSize, isNavigationTool } from "../ui/tools.js";
import { session, levelY } from "./viewer-state.js";

const HIGHLIGHT = "#ffd23f";
/** How far the marks float over the surface, so they don't flicker against it. */
const LIFT = 0.03;

export const overlay = new THREE.Group();
const hoverOutline = new THREE.LineLoop(
  new THREE.BufferGeometry(),
  new THREE.LineBasicMaterial({ color: HIGHLIGHT, depthTest: false, transparent: true }),
);
hoverOutline.renderOrder = 10;
const shapePreview = new THREE.Mesh(
  new THREE.BufferGeometry(),
  new THREE.MeshBasicMaterial({ color: HIGHLIGHT, transparent: true, opacity: 0.45, depthWrite: false }),
);
shapePreview.renderOrder = 9;
overlay.add(hoverOutline, shapePreview);

/** World height of the surface seen at a square from the current level (rock: the top of its block). */
function topAt(x, y) {
  const { map } = editor;
  const surface = surfaceAt(map, x, y, map.level);
  return levelY(surface.terrain === ROCK ? map.level + 1 : surface.level);
}

function updateHoverOutline() {
  const cell = editor.hover;
  const { drag } = session;
  if (!cell || isNavigationTool(editor.tool) || (drag && drag.type !== "paint")) {
    hoverOutline.visible = false;
    return;
  }
  const size = hoverSize();
  const [[left, top]] = brushCells(cell, size);
  const h = topAt(cell.x, cell.y) + LIFT;
  hoverOutline.geometry.setFromPoints([
    new THREE.Vector3(left, h, top),
    new THREE.Vector3(left + size, h, top),
    new THREE.Vector3(left + size, h, top + size),
    new THREE.Vector3(left, h, top + size),
  ]);
  hoverOutline.visible = true;
}

function updateShapePreview() {
  const { drag } = session;
  if (drag?.type !== "shape") {
    shapePreview.visible = false;
    return;
  }
  const positions = [];
  for (const [x, y] of shapeCells(drag.from, drag.to)) {
    if (!inBounds(editor.map, x, y)) continue;
    const h = topAt(x, y) + LIFT;
    positions.push(x, h, y, x + 1, h, y + 1, x + 1, h, y, x, h, y, x, h, y + 1, x + 1, h, y + 1);
  }
  shapePreview.geometry.dispose();
  shapePreview.geometry = new THREE.BufferGeometry();
  shapePreview.geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  shapePreview.visible = true;
}

/** Redraws the outline and preview for the current hover, tool and drag. */
export function updateOverlay() {
  if (!session.built) return;
  updateHoverOutline();
  updateShapePreview();
}
