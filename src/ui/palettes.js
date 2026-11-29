/** Side panel pickers: terrain, objects and map styles, each with a small canvas preview. */
import { CELL, FONT } from "../constants.js";
import { TERRAINS, TERRAIN_GROUPS, ROCK } from "../data/terrain.js";
import { OBJECT_LABELS } from "../data/objects.js";
import { MAP_STYLES, MAP_STYLE_NAMES, MAP_STYLE_SUITS, MAP_STYLE_GROUPS } from "../data/map-styles.js";
import { editor } from "../app/state.js";
import { emit } from "../app/events.js";
import { recordUndo } from "../app/history.js";
import { drawTerrainCell } from "../render/terrain.js";
import { drawObject } from "../render/objects.js";
import { styleOf } from "../render/map-renderer.js";
import { byId, createElement } from "./dom.js";
import { setTool, TERRAIN_TOOLS } from "./tools.js";

const SWATCH_SIZE = 36;
const STYLE_PREVIEW = { width: 72, height: 44 };
/** Water terrains are listed shallow to deep; everything else keeps table order. */

let onStylePicked = () => {};

/** Prepares a swatch canvas so `draw(ctx)` can paint one CELL-sized square. */
function drawSwatch(canvas, draw) {
  const scale = devicePixelRatio || 1;
  canvas.width = SWATCH_SIZE * scale;
  canvas.height = SWATCH_SIZE * scale;
  const ctx = canvas.getContext("2d");
  ctx.setTransform((SWATCH_SIZE * scale) / CELL, 0, 0, (SWATCH_SIZE * scale) / CELL, 0, 0);
  draw(ctx);
}

function drawRockSwatch(ctx, style) {
  ctx.fillStyle = style.rock;
  ctx.fillRect(0, 0, CELL, CELL);
  ctx.strokeStyle = style.hatch || style.rgrid;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let k = -CELL; k < CELL; k += 7) {
    ctx.moveTo(k, CELL);
    ctx.lineTo(k + CELL, 0);
  }
  ctx.stroke();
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

/** A miniature room in the given style. */
function drawStylePreview(canvas, style) {
  const { width, height } = STYLE_PREVIEW;
  const scale = devicePixelRatio || 1;
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext("2d");
  ctx.setTransform(scale, 0, 0, scale, 0, 0);

  ctx.fillStyle = style.rock;
  ctx.fillRect(0, 0, width, height);
  if (style.hatch || style.rgrid) {
    ctx.strokeStyle = style.hatch || style.rgrid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let k = -height; k < width; k += 5) {
      ctx.moveTo(k, height);
      ctx.lineTo(k + height, 0);
    }
    ctx.stroke();
  }
  ctx.fillStyle = style.floor;
  ctx.fillRect(10, 8, 52, 28);
  ctx.fillStyle = style.water;
  ctx.fillRect(46, 22, 16, 14);
  ctx.strokeStyle = style.grid;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 23; x < 62; x += 13) {
    ctx.moveTo(x, 8);
    ctx.lineTo(x, 36);
  }
  ctx.moveTo(10, 22);
  ctx.lineTo(62, 22);
  ctx.stroke();
  ctx.strokeStyle = style.wall;
  ctx.lineWidth = 2.5;
  if (style.glow) {
    ctx.shadowColor = style.glow;
    ctx.shadowBlur = 6;
  }
  ctx.strokeRect(10, 8, 52, 28);
  ctx.shadowBlur = 0;
  ctx.fillStyle = style.ink;
  ctx.font = `700 11px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("1", 23, 16);
}

function pickStyle(key) {
  if (editor.map.style === key) return;
  recordUndo();
  editor.map.style = key;
  onStylePicked();
  emit("map");
}

export function renderStylePicker() {
  const container = byId("style-picker");
  container.textContent = "";
  for (const [heading, keys] of MAP_STYLE_GROUPS) {
    const grid = createElement("div", { className: "palette styles" });
    container.append(createElement("p", { className: "group-label", textContent: heading }), grid);
    for (const key of keys) {
      const preview = createElement("canvas");
      const suits = MAP_STYLE_SUITS[key] ? ` · ${MAP_STYLE_SUITS[key]}` : "";
      grid.append(
        createElement(
          "button",
          {
            className: key === editor.map.style ? "active" : "",
            title: MAP_STYLE_NAMES[key] + suits,
            onclick: () => pickStyle(key),
          },
          [preview, createElement("span", { textContent: MAP_STYLE_NAMES[key] })],
        ),
      );
      drawStylePreview(preview, MAP_STYLES[key]);
    }
  }
}

/** `callback` runs when the user picks a style by hand (auto-build stops choosing one then). */
export function onStylePickedByHand(callback) {
  onStylePicked = callback;
}
