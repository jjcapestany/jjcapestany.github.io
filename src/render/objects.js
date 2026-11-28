/** Object drawing. Objects are drawn centred on their square, on top of the terrain. */
import { CELL, FONT } from "../constants.js";
import { MAP_STYLES, PRINT_STYLE } from "../data/map-styles.js";
import { dot, star } from "./canvas-utils.js";

/**
 * Painters per object type. Each gets the square's origin (px, py) and centre (cx, cy), whether it is
 * drawn vertically, print (true in the print style), and two helpers:
 *   poly(points, rotate)  path through [dx, dy] offsets from the centre, swapped when rotate is true
 *   bar(length, thickness) [x, y, w, h] of a bar across the square, following `vertical`
 * Ramps also get `uphill` (+1: rises to the right/down, -1: to the left/up).
 * Stroke is preset to the style's ink at width 2, fill to the floor colour.
 */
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
  bars(ctx, { style, cx, cy, vertical }) {
    ctx.fillStyle = style.ink;
    for (let i = 0; i < 5; i++) {
      const t = -12 + i * 6;
      vertical ? dot(ctx, cx, cy + t, 2.2) : dot(ctx, cx + t, cy, 2.2);
    }
  },
  stairs(ctx, { px, py, vertical }) {
    ctx.strokeRect(px + 3, py + 3, CELL - 6, CELL - 6);
    ctx.beginPath();
    for (let i = 1; i < 6; i++) {
      const t = 3 + (i * (CELL - 6)) / 6;
      if (vertical) {
        ctx.moveTo(px + t, py + 3);
        ctx.lineTo(px + t, py + CELL - 3);
      } else {
        ctx.moveTo(px + 3, py + t);
        ctx.lineTo(px + CELL - 3, py + t);
      }
    }
    ctx.stroke();
  },
  pillar(ctx, { style, cx, cy }) {
    ctx.fillStyle = style.ink;
    dot(ctx, cx, cy, 9);
  },
  statue(ctx, { style, cx, cy }) {
    star(ctx, cx, cy, 12, 5);
    ctx.fillStyle = style.ink;
    ctx.fill();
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
  boss(ctx, { style, cx, cy }) {
    ctx.fillStyle = style.danger;
    dot(ctx, cx, cy - 2, 10);
    ctx.fillRect(cx - 6, cy + 4, 12, 7);
    ctx.fillStyle = style.floor;
    dot(ctx, cx - 4, cy - 2, 2.8);
    dot(ctx, cx + 4, cy - 2, 2.8);
    ctx.fillRect(cx - 1, cy + 6, 2, 5);
  },
  mob(ctx, { style, cx, cy }) {
    ctx.strokeStyle = style.danger;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, 7);
    ctx.stroke();
    ctx.fillStyle = style.danger;
    dot(ctx, cx, cy, 3);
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
    const P = [];
    for (let i = 0; i < 7; i++) {
      const a = i * 0.8976;
      P.push([cx + Math.cos(a) * 7.5, cy + Math.sin(a) * 7.5]);
    }
    ctx.fillStyle = style.ink;
    for (const [a, b] of P) dot(ctx, a, b, 6.7);
    dot(ctx, cx, cy, 9);
    ctx.fillStyle = print ? "#fff" : "#4f8a3a";
    for (const [a, b] of P) dot(ctx, a, b, 5.2);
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
  coffin(ctx, { style, vertical, print, poly }) {
    ctx.fillStyle = print ? "#fff" : "#5a3a22";
    poly(
      [
        [-4, -13],
        [4, -13],
        [7, -6],
        [4, 13],
        [-4, 13],
        [-7, -6],
      ],
      !vertical,
    );
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = print ? style.ink : style.gold;
    ctx.lineWidth = 1.5;
    poly(
      [
        [0, -8],
        [0, 7],
      ],
      !vertical,
    );
    ctx.stroke();
    poly(
      [
        [-3, -4],
        [3, -4],
      ],
      !vertical,
    );
    ctx.stroke();
  },
  table(ctx, { print, bar }) {
    const r = bar(26, 14);
    ctx.fillStyle = print ? "#fff" : "#a9773f";
    ctx.fillRect(...r);
    ctx.strokeRect(...r);
  },
  ramp(ctx, { style, px, py, cx, cy, vertical, print, uphill }) {
    // Walked across the treads: horizontally when `vertical`. Chevrons point uphill.
    ctx.save();
    ctx.fillStyle = print ? "rgba(0,0,0,.08)" : "rgba(0,0,0,.12)";
    ctx.fillRect(px + 3, py + 3, CELL - 6, CELL - 6);
    ctx.strokeStyle = style.ink;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(px + 3, py + 3, CELL - 6, CELL - 6);
    ctx.lineWidth = 2;
    ctx.lineJoin = "round";
    ctx.beginPath();
    for (const offset of [-7, 0, 7]) {
      const along = offset - 2.5 * uphill;
      const tip = offset + 2.5 * uphill;
      const point = (a, b) => (vertical ? [cx + a, cy + b] : [cx + b, cy + a]);
      ctx.moveTo(...point(along, -6));
      ctx.lineTo(...point(tip, 0));
      ctx.lineTo(...point(along, 6));
    }
    ctx.stroke();
    ctx.restore();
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

/** Draws an object at grid position (x, y). */
export function drawObject(ctx, style, item, x, y, vertical, uphill = 1) {
  const px = x * CELL;
  const py = y * CELL;
  const cx = px + CELL / 2;
  const cy = py + CELL / 2;
  const print = style === MAP_STYLES[PRINT_STYLE];
  ctx.lineWidth = 2;
  ctx.strokeStyle = style.ink;
  ctx.fillStyle = style.floor;

  const poly = (points, rotate) => {
    ctx.beginPath();
    points.forEach(([a, b], i) => {
      const px2 = cx + (rotate ? b : a);
      const py2 = cy + (rotate ? a : b);
      if (i) ctx.lineTo(px2, py2);
      else ctx.moveTo(px2, py2);
    });
    ctx.closePath();
  };
  const bar = (length, thickness) =>
    vertical
      ? [cx - thickness / 2, py + (CELL - length) / 2, thickness, length]
      : [px + (CELL - length) / 2, cy - thickness / 2, length, thickness];

  OBJECT_PAINTERS[item.t]?.(ctx, { style, px, py, cx, cy, vertical, print, poly, bar, uphill });
}
