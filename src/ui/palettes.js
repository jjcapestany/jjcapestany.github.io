/** Side panel pickers for terrain and objects, each with a swatch drawn in the map's style. */
import { CELL } from "../constants.js";
import { TERRAINS, TERRAIN_GROUPS, ROCK } from "../data/terrain.js";
import { OBJECT_LABELS } from "../data/objects.js";
import { editor } from "../app/state.js";
import { emit } from "../app/events.js";
import { drawTerrainCell } from "../render/terrain.js";
import { drawObject } from "../render/objects.js";
import { styleOf, HATCH_SPACING } from "../render/map-renderer.js";
import { strokeHatching } from "../render/canvas-utils.js";
import { byId, createElement } from "./dom.js";
import { setTool, TERRAIN_TOOLS } from "./tools.js";

const SWATCH_SIZE = 36;

/** Prepares a swatch canvas so `draw(ctx)` can paint one CELL-sized square. */
function drawSwatch(canvas, draw) {
  const scale = devicePixelRatio || 1;
  canvas.width = SWATCH_SIZE * scale;
  canvas.height = SWATCH_SIZE * scale;
  const ctx = canvas.getContext("2d");
  ctx.setTransform((SWATCH_SIZE * scale) / CELL, 0, 0, (SWATCH_SIZE * scale) / CELL, 0, 0);
  draw(ctx);
}

/** Rock as the map shows it next to a room: hatched (or ruled with the rock grid). */
function drawRockSwatch(ctx, style) {
  ctx.fillStyle = style.rock;
  ctx.fillRect(0, 0, CELL, CELL);
  ctx.strokeStyle = style.hatch || style.rgrid;
  ctx.lineWidth = 1.2;
  strokeHatching(ctx, CELL, CELL, HATCH_SPACING);
}

function pickTerrain(terrain) {
  editor.terrain = terrain;
  if (TERRAIN_TOOLS.includes(editor.tool)) emit("tool");
  else setTool("paint");
}

function renderTerrainPalette(style) {
  const container = byId("terrain-palette");
  container.textContent = "";
  const indexOf = new Map(TERRAINS.map((info, index) => [info.name, index]));
  const listed = new Set(TERRAIN_GROUPS.flatMap(([, names]) => names));
  // Anything visible but not listed still shows, so a new terrain can't vanish from the palette.
  const unlisted = TERRAINS.filter((info) => !info.hidden && !listed.has(info.name)).map((info) => info.name);
  const groups = unlisted.length ? [...TERRAIN_GROUPS, ["Other", unlisted]] : TERRAIN_GROUPS;

  for (const [heading, names] of groups) {
    const grid = createElement("div", { className: "palette" });
    container.append(createElement("p", { className: "group-label", textContent: heading }), grid);
    for (const index of names.map((name) => indexOf.get(name)).filter((i) => i !== undefined)) {
      const info = TERRAINS[index];
      const swatch = createElement("canvas");
      const active = index === editor.terrain && editor.tool !== "stamp";
      grid.append(
        createElement(
          "button",
          { title: info.note, className: active ? "active" : "", onclick: () => pickTerrain(index) },
          [swatch, createElement("span", { textContent: info.name })],
        ),
      );
      drawSwatch(swatch, (ctx) =>
        index === ROCK ? drawRockSwatch(ctx, style) : drawTerrainCell(ctx, style, 0, 0, index),
      );
    }
  }
}

function renderObjectPalette(style) {
  const container = byId("object-palette");
  container.textContent = "";
  for (const [type, label] of Object.entries(OBJECT_LABELS)) {
    const swatch = createElement("canvas");
    const active = type === editor.stamp && editor.tool === "stamp";
    const pick = () => {
      editor.stamp = type;
      setTool("stamp");
    };
    container.append(
      createElement("button", { className: active ? "active" : "", onclick: pick }, [
        swatch,
        createElement("span", { textContent: label }),
      ]),
    );
    drawSwatch(swatch, (ctx) => {
      ctx.fillStyle = style.floor;
      ctx.fillRect(0, 0, CELL, CELL);
      drawObject(ctx, style, { t: type }, 0, 0);
    });
  }
}

/** Repaints terrain and object pickers (they follow the current map style and selection). */
export function renderPalettes() {
  const style = styleOf(editor.map);
  renderTerrainPalette(style);
  renderObjectPalette(style);
}
