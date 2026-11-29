/** The map style picker: a miniature room drawn in each style, grouped as in MAP_STYLE_GROUPS. */
import { FONT } from "../constants.js";
import { MAP_STYLES, MAP_STYLE_NAMES, MAP_STYLE_SUITS, MAP_STYLE_GROUPS } from "../data/map-styles.js";
import { editor } from "../app/state.js";
import { emit } from "../app/events.js";
import { recordUndo } from "../app/history.js";
import { strokeHatching } from "../render/canvas-utils.js";
import { byId, createElement } from "./dom.js";

const STYLE_PREVIEW = { width: 72, height: 44 };

let onStylePicked = () => {};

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
    strokeHatching(ctx, width, height, 5);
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

/** Picking a style is one undo step; it doesn't end an auto-build session (it stops auto style). */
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
