/** Object drawing. Objects are drawn centred on their square, on top of the terrain. */
import { CELL, FONT } from "../constants.js";
import { MAP_STYLES, PRINT_STYLE } from "../data/map-styles.js";
import { dot } from "./canvas-utils.js";

/**
 * Painters per object type, each drawing in its base orientation (drawObject rotates the canvas for
 * turned objects). Each gets the square's origin (px, py) and centre (cx, cy), print (true in the
 * print style), and two helpers:
 *   poly(points)           path through [dx, dy] offsets from the centre
 *   bar(length, thickness) [x, y, w, h] of an east-west bar centred in the square
 * Stroke is preset to the style's ink at width 2, fill to the floor colour.
 */
/** Fills a pair of curved horns rising from either side of (cx, cy). */
function horns(ctx, cx, cy, spread, length) {
  for (const k of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + k * (spread - 3), cy);
    ctx.quadraticCurveTo(cx + k * (spread + 5), cy - length * 0.4, cx + k * (spread + 3), cy - length);
    ctx.quadraticCurveTo(cx + k * (spread + 1), cy - length * 0.45, cx + k * (spread - 7), cy - 2);
    ctx.closePath();
    ctx.fill();
  }
}

const OBJECT_PAINTERS = {
  door(ctx, { bar }) {
    const r = bar(26, 10);
    ctx.fillRect(...r);
    ctx.strokeRect(...r);
  },
  secret(ctx, { style, cx, cy }) {
    ctx.fillStyle = style.ink;
    ctx.font = "700 20px " + FONT;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("S", cx, cy + 1);
  },
  bars(ctx, { style, cx, cy }) {
    ctx.fillStyle = style.ink;
    for (let i = 0; i < 5; i++) dot(ctx, cx - 12 + i * 6, cy, 2.2);
  },
  stairs(ctx, { px, py }) {
    // Treads run east-west, so you walk north-south.
    ctx.strokeRect(px + 3, py + 3, CELL - 6, CELL - 6);
    ctx.beginPath();
    for (let i = 1; i < 6; i++) {
      const t = 3 + (i * (CELL - 6)) / 6;
      ctx.moveTo(px + 3, py + t);
      ctx.lineTo(px + CELL - 3, py + t);
    }
    ctx.stroke();
  },
  pillar(ctx, { style, cx, cy }) {
    ctx.fillStyle = style.ink;
    dot(ctx, cx, cy, 9);
  },
  statue(ctx, { style, cx, cy, poly }) {
    // An obelisk on a base, seen from the side, its right face in shade.
    ctx.lineJoin = "round";
    ctx.fillRect(cx - 10, cy + 8, 20, 4);
    ctx.strokeRect(cx - 10, cy + 8, 20, 4);
    poly([
      [-5, 8],
      [-3.5, -8],
      [0, -12],
      [3.5, -8],
      [5, 8],
    ]);
    ctx.fill();
    ctx.stroke();
    poly([
      [0, -12],
      [3.5, -8],
      [5, 8],
      [0, 8],
    ]);
    ctx.fillStyle = style.ink;
    ctx.globalAlpha = 0.35;
    ctx.fill();
    ctx.globalAlpha = 1;
  },
  chest(ctx, { style, cx, cy }) {
    ctx.fillStyle = style.gold;
    ctx.fillRect(cx - 9, cy - 6, 18, 12);
    ctx.strokeRect(cx - 9, cy - 6, 18, 12);
    ctx.beginPath();
    ctx.moveTo(cx - 9, cy - 1);
    ctx.lineTo(cx + 9, cy - 1);
    ctx.stroke();
  },
  trap(ctx, { style, px, py }) {
    ctx.strokeStyle = style.danger;
    ctx.setLineDash([3, 2]);
    ctx.strokeRect(px + 5, py + 5, CELL - 10, CELL - 10);
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(px + 10, py + 10);
    ctx.lineTo(px + CELL - 10, py + CELL - 10);
    ctx.moveTo(px + CELL - 10, py + 10);
    ctx.lineTo(px + 10, py + CELL - 10);
    ctx.stroke();
  },
  altar(ctx, { style, cx, cy }) {
    ctx.fillStyle = style.ink;
    ctx.fillRect(cx - 11, cy - 6, 22, 12);
    ctx.fillStyle = style.floor;
    ctx.fillRect(cx - 1.5, cy - 4, 3, 8);
    ctx.fillRect(cx - 4, cy - 1.5, 8, 3);
  },
  boss(ctx, { style, cx, cy, poly }) {
    // A horned skull: the monster's head, bigger and meaner.
    ctx.fillStyle = style.danger;
    horns(ctx, cx, cy - 3, 7, 11);
    dot(ctx, cx, cy - 1, 8.5);
    ctx.fillRect(cx - 5.5, cy + 4, 11, 7);
    ctx.fillStyle = style.floor;
    dot(ctx, cx - 3.8, cy - 1, 2.6);
    dot(ctx, cx + 3.8, cy - 1, 2.6);
    poly([
      [0, 2.5],
      [-1.6, 5],
      [1.6, 5],
    ]);
    ctx.fill();
    for (const dx of [-2.5, 0, 2.5]) ctx.fillRect(cx + dx - 0.6, cy + 7.5, 1.2, 3.5);
  },
  mob(ctx, { style, cx, cy, poly }) {
    // A small horned head with slanted eyes.
    ctx.fillStyle = style.danger;
    horns(ctx, cx, cy - 1, 6, 10);
    dot(ctx, cx, cy + 3, 7.5);
    ctx.fillStyle = style.floor;
    poly([
      [-5, 1],
      [-1.2, 3],
      [-4.5, 4],
    ]);
    ctx.fill();
    poly([
      [5, 1],
      [1.2, 3],
      [4.5, 4],
    ]);
    ctx.fill();
  },
  portal(ctx, { style, cx, cy, print }) {
    const pc = print ? style.ink : "#8a4fe0";
    ctx.fillStyle = print ? "rgba(0,0,0,.1)" : "rgba(138,79,224,.3)";
    dot(ctx, cx, cy, 12);
    ctx.strokeStyle = pc;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 12, 0, 7);
    ctx.stroke();
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy, 7.5, 0, 4.4);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 3.5, 3, 7.6);
    ctx.stroke();
  },
  brazier(ctx, { style, cx, cy, print }) {
    ctx.fillStyle = style.ink;
    dot(ctx, cx, cy, 10.5);
    ctx.fillStyle = print ? "#fff" : style.lava;
    dot(ctx, cx, cy, 7.5);
    ctx.fillStyle = print ? style.ink : style.lava2;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 7);
    ctx.quadraticCurveTo(cx + 5.5, cy + 1, cx, cy + 4.5);
    ctx.quadraticCurveTo(cx - 5.5, cy + 1, cx, cy - 7);
    ctx.fill();
  },
  crate(ctx, { cx, cy, print }) {
    ctx.fillStyle = print ? "#fff" : "#b9824a";
    ctx.fillRect(cx - 10, cy - 10, 20, 20);
    ctx.strokeRect(cx - 10, cy - 10, 20, 20);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy - 10);
    ctx.lineTo(cx + 10, cy + 10);
    ctx.moveTo(cx + 10, cy - 10);
    ctx.lineTo(cx - 10, cy + 10);
    ctx.stroke();
  },
  barrel(ctx, { cx, cy, print }) {
    ctx.fillStyle = print ? "#fff" : "#9c6b3a";
    dot(ctx, cx, cy, 10);
    ctx.beginPath();
    ctx.arc(cx, cy, 10, 0, 7);
    ctx.stroke();
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(cx, cy, 6, 0, 7);
    ctx.stroke();
  },
  tree(ctx, { style, cx, cy, print }) {
    // Seven leafy lobes around the crown (0.8976 rad is about a seventh of a turn), outlined in ink.
    const lobes = [];
    for (let i = 0; i < 7; i++) {
      const angle = i * 0.8976;
      lobes.push([cx + Math.cos(angle) * 7.5, cy + Math.sin(angle) * 7.5]);
    }
    ctx.fillStyle = style.ink;
    for (const [x, y] of lobes) dot(ctx, x, y, 6.7);
    dot(ctx, cx, cy, 9);
    ctx.fillStyle = print ? "#fff" : "#4f8a3a";
    for (const [x, y] of lobes) dot(ctx, x, y, 5.2);
    dot(ctx, cx, cy, 8);
    ctx.fillStyle = print ? style.ink : "#2f5f22";
    dot(ctx, cx - 2, cy - 2, 2.4);
    dot(ctx, cx + 3, cy + 2.5, 1.9);
  },
  boulder(ctx, { cx, cy, print, poly }) {
    ctx.fillStyle = print ? "#fff" : "#9a948a";
    poly([
      [-10, -3],
      [-6, -10],
      [3, -11],
      [10, -5],
      [11, 4],
      [5, 10],
      [-5, 10],
      [-11, 4],
    ]);
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx - 3, cy - 4);
    ctx.lineTo(cx + 2, cy);
    ctx.lineTo(cx + 1, cy + 5);
    ctx.stroke();
  },
  coffin(ctx, { style, cx, cy, print, poly }) {
    // Lies east-west with the head (narrow end) to the west.
    ctx.fillStyle = print ? "#fff" : "#5a3a22";
    poly([
      [-13, -4],
      [-13, 4],
      [-6, 7],
      [13, 4],
      [13, -4],
      [-6, -7],
    ]);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = print ? style.ink : style.gold;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy);
    ctx.lineTo(cx + 7, cy);
    ctx.moveTo(cx - 4, cy - 3);
    ctx.lineTo(cx - 4, cy + 3);
    ctx.stroke();
  },
  table(ctx, { print, bar }) {
    const r = bar(26, 14);
    ctx.fillStyle = print ? "#fff" : "#a9773f";
    ctx.fillRect(...r);
    ctx.strokeRect(...r);
  },
  ramp(ctx, { style, px, py, cx, cy }) {
    // Same frame as stairs, with a ramp seen from the side: a right-angled wedge rising to the east.
    ctx.strokeRect(px + 3, py + 3, CELL - 6, CELL - 6);
    ctx.beginPath();
    ctx.moveTo(cx - 11, cy + 7);
    ctx.lineTo(cx + 11, cy + 7);
    ctx.lineTo(cx + 11, cy - 8);
    ctx.closePath();
    ctx.fillStyle = style.ink;
    ctx.fill();
  },
  lever(ctx, { style, cx, cy }) {
    ctx.fillStyle = style.ink;
    ctx.fillRect(cx - 7, cy + 4, 14, 6);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, cy + 5);
    ctx.lineTo(cx + 7, cy - 8);
    ctx.stroke();
    ctx.fillStyle = style.danger;
    dot(ctx, cx + 7, cy - 8, 3.5);
  },
};

/** Objects drawn upright whatever their turns (the secret door's "S" would be unreadable sideways). */
// Letters and side-view figures would read wrong lying on their side.
const ALWAYS_UPRIGHT = new Set(["secret", "statue", "boss", "mob"]);

/**
 * Draws an object at grid position (x, y), turned `quarterTurns` clockwise around the square's centre
 * and, with `mirror`, flipped left-right first (see objectPose in src/map/orientation.js).
 */
export function drawObject(ctx, style, item, x, y, { quarterTurns = 0, mirror = false } = {}) {
  const px = x * CELL;
  const py = y * CELL;
  const cx = px + CELL / 2;
  const cy = py + CELL / 2;
  const print = style === MAP_STYLES[PRINT_STYLE];

  ctx.save();
  if (!ALWAYS_UPRIGHT.has(item.t) && (quarterTurns || mirror)) {
    ctx.translate(cx, cy);
    ctx.rotate((quarterTurns * Math.PI) / 2);
    if (mirror) ctx.scale(-1, 1);
    ctx.translate(-cx, -cy);
  }
  ctx.lineWidth = 2;
  ctx.strokeStyle = style.ink;
  ctx.fillStyle = style.floor;

  const poly = (points) => {
    ctx.beginPath();
    points.forEach(([dx, dy], i) => {
      if (i) ctx.lineTo(cx + dx, cy + dy);
      else ctx.moveTo(cx + dx, cy + dy);
    });
    ctx.closePath();
  };
  const bar = (length, thickness) => [px + (CELL - length) / 2, cy - thickness / 2, length, thickness];

  OBJECT_PAINTERS[item.t]?.(ctx, { style, px, py, cx, cy, print, poly, bar });
  ctx.restore();
}
