/**
 * Terrain drawing. Each square is filled with its terrain colour and then decorated:
 *  - Water, Lava, Pit and Rubble (the first terrains) are drawn in the map style's own colours
 *    (BUILT_IN_DECORATIONS), so every style has its own water and lava,
 *  - every other terrain has a `pattern` (src/data/terrain.js) drawn by TERRAIN_PATTERNS in its
 *    `marks` colour, or the style's ink.
 * Decorations are positioned with a per-square hash so neighbouring squares don't look identical.
 * Painters draw on one CELL-sized square (32 map pixels), so their offsets are in map pixels.
 */
import { CELL } from "../constants.js";
import { TERRAINS, FLOOR, WATER, LAVA, PIT, RUBBLE } from "../data/terrain.js";
import { MAP_STYLES, PRINT_STYLE } from "../data/map-styles.js";
import { dot, cellHash } from "./canvas-utils.js";

/**
 * Pattern painters for terrains with a `pattern`. Each gets the square's pixel origin (px, py),
 * its hash, rand(i) (a 0-19 value derived from the hash), print (1 in the print style) and the
 * mark colour already set as ctx stroke and fill.
 */
const TERRAIN_PATTERNS = {
  /** Three wavy lines (Deep water). */
  waves(ctx, { px, py, hash }) {
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const yy = py + 7 + i * 9 + (hash % 3);
      const xx = px + 4 + ((hash >>> (i * 4)) % 8);
      ctx.moveTo(xx, yy);
      ctx.quadraticCurveTo(xx + 4, yy - 4, xx + 8, yy);
      ctx.quadraticCurveTo(xx + 12, yy + 4, xx + 16, yy);
    }
    ctx.stroke();
  },
  /** Branching cracks (Ice). */
  cracks(ctx, { px, py, rand, print }) {
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    const a = px + 6 + (rand(0) % 10);
    const b = px + 14 + (rand(1) % 12);
    ctx.moveTo(a, py + 3);
    ctx.lineTo(a + 5, py + 14);
    ctx.lineTo(a + 1, py + 22);
    ctx.moveTo(a + 5, py + 14);
    ctx.lineTo(b, py + 19);
    ctx.lineTo(b + 3, py + 29);
    ctx.stroke();
    ctx.strokeStyle = print ? "#000" : "#fff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px + 4, py + CELL - 6);
    ctx.lineTo(px + 10, py + CELL - 12);
    ctx.stroke();
  },
  /** Scattered specks (Snow, Sand, Dirt). */
  dots(ctx, { px, py, hash }) {
    for (let i = 0; i < 7; i++)
      dot(ctx, px + 4 + ((hash >>> (i * 3)) % 24), py + 4 + ((hash >>> (i * 4 + 2)) % 24), 1.1);
  },
  /** Three grass tufts (Grass). */
  tufts(ctx, { px, py, hash }) {
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const cx = px + 6 + ((hash >>> (i * 5)) % 20);
      const cy = py + 9 + ((hash >>> (i * 6 + 1)) % 17);
      ctx.moveTo(cx - 3, cy - 5);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + 3, cy - 5);
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx, cy - 6);
    }
    ctx.stroke();
  },
  /** Two mushroom caps on stalks (Mushrooms). */
  shrooms(ctx, { px, py, hash }) {
    for (let i = 0; i < 2; i++) {
      const cx = px + 8 + ((hash >>> (i * 5)) % 16);
      const cy = py + 12 + ((hash >>> (i * 7)) % 12);
      const r = 4 + i;
      ctx.beginPath();
      ctx.arc(cx, cy, r, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(cx - 1, cy, 2, r);
    }
  },
  /** Two roots winding across the square (Roots). */
  roots(ctx, { px, py, rand }) {
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px, py + 6 + (rand(0) % 8));
    ctx.bezierCurveTo(
      px + 10,
      py + 2 + (rand(1) % 20),
      px + 20,
      py + 12 + (rand(2) % 14),
      px + CELL,
      py + 10 + (rand(3) % 14),
    );
    ctx.moveTo(px + 6 + (rand(4) % 10), py + CELL);
    ctx.quadraticCurveTo(px + 14, py + 18, px + 10 + (rand(5) % 14), py + 12);
    ctx.stroke();
  },
  /** A web from an off-centre hub: eight spokes to the edges and two rings (Web). */
  web(ctx, { px, py, rand }) {
    const cx = px + 10 + (rand(0) % 12);
    const cy = py + 10 + (rand(1) % 12);
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    const pts = [
      [px, py],
      [px + CELL / 2, py],
      [px + CELL, py],
      [px + CELL, py + CELL / 2],
      [px + CELL, py + CELL],
      [px + CELL / 2, py + CELL],
      [px, py + CELL],
      [px, py + CELL / 2],
    ];
    for (const [a, b] of pts) {
      ctx.moveTo(cx, cy);
      ctx.lineTo(a, b);
    }
    for (const k of [0.35, 0.7]) {
      pts.forEach(([a, b], i) => {
        const X = cx + (a - cx) * k;
        const Y = cy + (b - cy) * k;
        i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y);
      });
      ctx.closePath();
    }
    ctx.stroke();
  },
  /** Two upright crystal shards with a highlight (Crystal). */
  shards(ctx, { px, py, hash, print }) {
    for (let i = 0; i < 2; i++) {
      const cx = px + 9 + ((hash >>> (i * 5)) % 14);
      const cy = py + 20 + ((hash >>> (i * 6)) % 8);
      const hh = 10 + ((hash >>> (i * 3)) % 6);
      ctx.beginPath();
      ctx.moveTo(cx - 4, cy);
      ctx.lineTo(cx, cy - hh);
      ctx.lineTo(cx + 4, cy);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = print ? "#000" : "rgba(255,255,255,.8)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, cy - hh);
      ctx.lineTo(cx, cy);
      ctx.stroke();
    }
  },
  /** Reed stalks and a bubble (Swamp). */
  reeds(ctx, { px, py, hash, rand }) {
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const cx = px + 6 + ((hash >>> (i * 5)) % 20);
      const cy = py + 12 + ((hash >>> (i * 6)) % 14);
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx - 1, cy - 8);
      ctx.moveTo(cx + 3, cy);
      ctx.lineTo(cx + 4, cy - 6);
    }
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(px + 8 + (rand(6) % 16), py + 24 + (rand(7) % 4), 2, 0, 7);
    ctx.stroke();
  },
  /** Three bubbles (Slime). */
  bubbles(ctx, { px, py, hash }) {
    ctx.lineWidth = 1.3;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(
        px + 6 + ((hash >>> (i * 5)) % 20),
        py + 6 + ((hash >>> (i * 6 + 2)) % 20),
        1.8 + ((hash >>> i) % 3),
        0,
        7,
      );
      ctx.stroke();
    }
  },
  /** Coloured lava (green, blue): the same bright blobs as the style's own lava. */
  lavadots(ctx, { px, py, hash }) {
    for (let i = 0; i < 3; i++) {
      dot(
        ctx,
        px + 6 + ((hash >>> (i * 5)) % 20),
        py + 6 + ((hash >>> (i * 7)) % 20),
        2 + ((hash >>> (i * 4)) % 3),
      );
    }
  },
  /** Two small swirls (Void). */
  swirl(ctx, { px, py, hash }) {
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 2; i++) {
      const cx = px + 9 + ((hash >>> (i * 5)) % 14);
      const cy = py + 9 + ((hash >>> (i * 6)) % 14);
      ctx.beginPath();
      ctx.arc(cx, cy, 5, 0, 4.2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 2, 3, 6.5);
      ctx.stroke();
    }
  },
  /** Two bones, drawn as an outlined pale stroke with knobbed ends (Bones). */
  bones(ctx, { px, py, hash, print, ink }) {
    for (let i = 0; i < 2; i++) {
      const cx = px + 9 + ((hash >>> (i * 5)) % 14);
      const cy = py + 9 + ((hash >>> (i * 6)) % 14);
      const a = ((hash >>> (i * 2)) % 4) * 0.8;
      const dx = Math.cos(a) * 6;
      const dy = Math.sin(a) * 6;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.moveTo(cx - dx, cy - dy);
      ctx.lineTo(cx + dx, cy + dy);
      ctx.stroke();
      ctx.strokeStyle = print ? "#fff" : "#f3efe6";
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = print ? "#fff" : "#f3efe6";
      for (const s of [-1, 1]) {
        dot(ctx, cx + s * dx, cy + s * dy, 2.4);
      }
      ctx.strokeStyle = ink;
      ctx.lineWidth = 0.8;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(cx + s * dx, cy + s * dy, 2.4, 0, 7);
        ctx.stroke();
      }
    }
  },
  /** Floorboards: four rows with staggered joints (Wood). */
  planks(ctx, { px, py, hash }) {
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 1; i < 4; i++) {
      ctx.moveTo(px, py + i * 8);
      ctx.lineTo(px + CELL, py + i * 8);
    }
    for (let i = 0; i < 4; i++) {
      const xx = px + ((i % 2 ? 20 : 8) + ((hash >>> (i * 3)) % 4));
      ctx.moveTo(xx, py + i * 8);
      ctx.lineTo(xx, py + i * 8 + 8);
    }
    ctx.stroke();
  },
  /** Four tiles per square, two of them shaded (Tiles). */
  tiles(ctx, { px, py, print }) {
    ctx.fillStyle = print ? "rgba(0,0,0,.08)" : "rgba(0,0,0,.06)";
    ctx.fillRect(px, py, CELL / 2, CELL / 2);
    ctx.fillRect(px + CELL / 2, py + CELL / 2, CELL / 2, CELL / 2);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px + CELL / 2, py);
    ctx.lineTo(px + CELL / 2, py + CELL);
    ctx.moveTo(px, py + CELL / 2);
    ctx.lineTo(px + CELL, py + CELL / 2);
    ctx.stroke();
  },
  /** A border inset from the edge, so a carpeted area reads as one rug (Carpet). */
  carpet(ctx, { px, py }) {
    ctx.lineWidth = 1.5;
    ctx.strokeRect(px + 3.5, py + 3.5, CELL - 7, CELL - 7);
  },
  /** Two flat ripples (Shallow water). */
  ripples(ctx, { px, py, hash }) {
    ctx.lineWidth = 1.1;
    for (let i = 0; i < 2; i++) {
      const cx = px + 8 + ((hash >>> (i * 5)) % 16);
      const cy = py + 9 + ((hash >>> (i * 6)) % 14);
      ctx.beginPath();
      ctx.ellipse(cx, cy, 6, 2.5, 0, 0, 7);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.5;
    for (let i = 0; i < 3; i++)
      dot(ctx, px + 4 + ((hash >>> (i * 4 + 1)) % 24), py + 4 + ((hash >>> (i * 3 + 2)) % 24), 1.4);
    ctx.globalAlpha = 1;
  },
  /** Arrows of fast water (Rapids, hidden: old maps load it as Water). */
  streaks(ctx, { px, py, hash }) {
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const yy = py + 6 + i * 9 + ((hash >>> (i * 3)) % 4);
      const xx = px + 2 + ((hash >>> (i * 5)) % 8);
      ctx.moveTo(xx, yy);
      ctx.lineTo(xx + 14, yy);
      ctx.moveTo(xx + 10, yy - 3);
      ctx.lineTo(xx + 14, yy);
      ctx.lineTo(xx + 10, yy + 3);
    }
    ctx.stroke();
  },
  /** Three tilted puddle blobs (Mud, Blood). */
  blobs(ctx, { px, py, hash }) {
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.ellipse(
        px + 6 + ((hash >>> (i * 5)) % 20),
        py + 6 + ((hash >>> (i * 6 + 1)) % 20),
        2.5 + ((hash >>> i) % 3),
        1.6 + ((hash >>> (i + 2)) % 2),
        ((hash >>> i) % 3) * 0.6,
        0,
        7,
      );
      ctx.fill();
    }
  },
  /** Branching cracks with a glow (Cooled lava). */
  glowcracks(ctx, { px, py, rand }) {
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    const a = px + 4 + (rand(0) % 8);
    const b = py + 4 + (rand(1) % 8);
    ctx.moveTo(a, b);
    ctx.lineTo(a + 9, b + 7);
    ctx.lineTo(a + 8, b + 16);
    ctx.lineTo(px + CELL - 3, py + CELL - 4 - (rand(2) % 8));
    ctx.moveTo(a + 9, b + 7);
    ctx.lineTo(px + CELL - 4, b + 2);
    ctx.stroke();
  },
  /** Ash specks and one glowing ember (Ash). */
  embers(ctx, { px, py, hash, rand, print }) {
    for (let i = 0; i < 6; i++)
      dot(ctx, px + 4 + ((hash >>> (i * 3)) % 24), py + 4 + ((hash >>> (i * 4 + 2)) % 24), 1.2);
    ctx.fillStyle = print ? "#000" : "#ff8a3d";
    dot(ctx, px + 8 + (rand(5) % 16), py + 8 + (rand(6) % 16), 1.6);
  },
  /** Two oily arcs, one tinted (Oil). */
  sheen(ctx, { px, py, hash, print, ink }) {
    ctx.lineWidth = 1.3;
    for (let i = 0; i < 2; i++) {
      const cx = px + 10 + ((hash >>> (i * 5)) % 12);
      const cy = py + 10 + ((hash >>> (i * 6)) % 12);
      ctx.strokeStyle = i && !print ? "#c58ad9" : ink;
      ctx.beginPath();
      ctx.arc(cx, cy, 6, 3.6, 5.8);
      ctx.stroke();
    }
  },
  /** Broken rings around a sinking centre (Quicksand). */
  rings(ctx, { px, py, rand }) {
    ctx.lineWidth = 1.2;
    const cx = px + CELL / 2 + (rand(0) % 6) - 3;
    const cy = py + CELL / 2 + (rand(1) % 6) - 3;
    for (const r of [3, 7, 11]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0.4, 5.6);
      ctx.stroke();
    }
  },
  /** Two zigzag vines with thorns (Thorns). */
  thorns(ctx, { px, py, hash }) {
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (let i = 0; i < 2; i++) {
      const yy = py + 9 + i * 13 + ((hash >>> (i * 4)) % 4);
      let xx = px + 2;
      ctx.moveTo(xx, yy);
      while (xx < px + CELL - 4) {
        ctx.lineTo(xx + 4, yy - 3);
        ctx.lineTo(xx + 8, yy + 1);
        xx += 8;
      }
      for (let k = 0; k < 3; k++) {
        const tx = px + 6 + k * 9 + ((hash >>> k) % 3);
        ctx.moveTo(tx, yy - 2);
        ctx.lineTo(tx + 1, yy - 6);
        ctx.moveTo(tx + 2, yy);
        ctx.lineTo(tx + 4, yy + 4);
      }
    }
    ctx.stroke();
  },
  /** Four moss clumps (Moss). */
  clumps(ctx, { px, py, hash }) {
    for (let i = 0; i < 4; i++) {
      const cx = px + 6 + ((hash >>> (i * 5)) % 20);
      const cy = py + 6 + ((hash >>> (i * 6 + 1)) % 20);
      dot(ctx, cx, cy, 2.6);
      dot(ctx, cx + 2.5, cy + 1, 2);
    }
  },
  /** Six rounded cobblestones (Cobbles). */
  cobbles(ctx, { px, py }) {
    ctx.lineWidth = 1;
    [
      [2, 2, 13, 9],
      [17, 2, 13, 10],
      [2, 13, 9, 9],
      [13, 14, 17, 8],
      [2, 24, 14, 6],
      [18, 24, 12, 6],
    ].forEach(([x, y, width, height]) => {
      ctx.beginPath();
      ctx.roundRect(px + x + 0.5, py + y + 0.5, width - 1, height - 1, 3);
      ctx.stroke();
    });
  },
  /** A grid of bars (Grate). */
  grate(ctx, { px, py }) {
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 6; i < CELL; i += 6.5) {
      ctx.moveTo(px + i, py + 2);
      ctx.lineTo(px + i, py + CELL - 2);
      ctx.moveTo(px + 2, py + i);
      ctx.lineTo(px + CELL - 2, py + i);
    }
    ctx.stroke();
  },
  /** Open air only appears in the palette (the map shows whatever is below it): a drop with an arrow. */
  air(ctx, { px, py }) {
    ctx.fillStyle = "rgba(0,0,0,.55)";
    ctx.fillRect(px + 3, py + 3, CELL - 6, CELL - 6);
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px + CELL / 2, py + 8);
    ctx.lineTo(px + CELL / 2, py + CELL - 9);
    ctx.moveTo(px + CELL / 2 - 5, py + CELL - 14);
    ctx.lineTo(px + CELL / 2, py + CELL - 9);
    ctx.lineTo(px + CELL / 2 + 5, py + CELL - 14);
    ctx.stroke();
  },
  /** Dense, long, leaning blades in clusters (Tall grass). */
  tallgrass(ctx, { px, py, hash, rand }) {
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const cx = px + 4 + ((hash >>> (i * 5)) % 24);
      const cy = py + 12 + ((hash >>> (i * 4 + 1)) % 18);
      const lean = (rand(i) % 5) - 2;
      for (const s of [-1, 0, 1]) {
        ctx.moveTo(cx + s * 1.5, cy);
        ctx.quadraticCurveTo(cx + s * 2, cy - 6, cx + s * 4 + lean, cy - 11);
      }
    }
    ctx.stroke();
  },
  /** A sluggish wave and floating muck (Sewer water). */
  sewage(ctx, { px, py, hash, rand }) {
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i < 2; i++) {
      const yy = py + 9 + i * 13 + (hash % 3);
      const xx = px + 3 + ((hash >>> (i * 4)) % 8);
      ctx.moveTo(xx, yy);
      ctx.quadraticCurveTo(xx + 5, yy - 2.5, xx + 10, yy);
      ctx.quadraticCurveTo(xx + 15, yy + 2.5, xx + 20, yy);
    }
    ctx.stroke();
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.ellipse(
        px + 5 + ((hash >>> (i * 6 + 2)) % 22),
        py + 5 + ((hash >>> (i * 5 + 3)) % 22),
        1.4 + (rand(i + 4) % 3) * 0.6,
        1,
        rand(i) * 0.3,
        0,
        7,
      );
      ctx.fill();
    }
  },
  /** Heaped coins with a glint and the odd gem (Treasure). */
  coins(ctx, { px, py, hash, rand, print, ink }) {
    const gold = print ? "#fff" : "#f3d16a";
    ctx.lineWidth = 0.9;
    for (let i = 0; i < 8; i++) {
      const cx = px + 4 + ((hash >>> (i * 3)) % 24);
      const cy = py + 4 + ((hash >>> (i * 4 + 1)) % 24);
      ctx.fillStyle = gold;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 3, 2.3, 0, 0, 7);
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.stroke();
    }
    if (rand(6) % 3 === 0) {
      const gx = px + 8 + (rand(7) % 16);
      const gy = py + 8 + (rand(8) % 16);
      ctx.fillStyle = print ? "#000" : ["#d63a4a", "#3a8fd6", "#3fbf6a"][rand(9) % 3];
      ctx.beginPath();
      ctx.moveTo(gx, gy - 3);
      ctx.lineTo(gx + 3, gy);
      ctx.lineTo(gx, gy + 3);
      ctx.lineTo(gx - 3, gy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  },
  /**
   * Marble, matching the 3D floor: four slabs per square with thin joints, some slabs a little warmer,
   * a soft cloud and, on most slabs, one thin wandering vein ending at the slab's edges (Marble).
   */
  marble(ctx, { px, py, hash, print }) {
    const half = CELL / 2;
    for (let i = 0; i < 4; i++) {
      const sx = px + (i % 2) * half;
      const sy = py + Math.floor(i / 2) * half;
      const h = cellHashMix(hash, i);
      ctx.save();
      ctx.beginPath();
      ctx.rect(sx, sy, half, half);
      ctx.clip();
      if (!print) {
        if (h % 3 === 0) {
          ctx.fillStyle = "rgba(170,140,100,.10)";
          ctx.fillRect(sx, sy, half, half);
        }
        const cx = sx + 3 + ((h >>> 4) % 10);
        const cy = sy + 3 + ((h >>> 8) % 10);
        const cloud = ctx.createRadialGradient(cx, cy, 0, cx, cy, 9);
        cloud.addColorStop(0, "rgba(170,145,110,.16)");
        cloud.addColorStop(1, "rgba(170,145,110,0)");
        ctx.fillStyle = cloud;
        ctx.fillRect(sx, sy, half, half);
      }
      // A vein entering on one side and leaving on another, with a kink and a short branch.
      const t = (k) => ((h >>> k) % 12) + 2;
      const fromLeft = (h >>> 12) & 1;
      const [x0, y0] = fromLeft ? [sx, sy + t(13)] : [sx + t(13), sy];
      const [x1, y1] = fromLeft ? [sx + half, sy + t(17)] : [sx + t(17), sy + half];
      const kx = sx + t(21);
      const ky = sy + t(25);
      ctx.globalAlpha = (h >>> 29) % 3 ? 0.65 : 0;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo((x0 + kx) / 2 + 2, (y0 + ky) / 2 - 2, kx, ky);
      ctx.quadraticCurveTo((kx + x1) / 2 - 2, (ky + y1) / 2 + 2, x1, y1);
      if (h & 0x10000000) {
        ctx.moveTo(kx, ky);
        ctx.lineTo(kx + (fromLeft ? 3 : 5), ky + (fromLeft ? 5 : -3));
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.restore();
    }
    // Slab joints.
    ctx.lineWidth = 0.8;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    for (const d of [0.5, half]) {
      ctx.moveTo(px + d, py);
      ctx.lineTo(px + d, py + CELL);
      ctx.moveTo(px, py + d);
      ctx.lineTo(px + CELL, py + d);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  },
  /** Short strands of straw lying every which way (Straw). */
  straw(ctx, { px, py, hash }) {
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const h = cellHashMix(hash, i);
      const cx = px + 4 + (h % 24);
      const cy = py + 4 + ((h >>> 5) % 24);
      const a = ((h >>> 10) % 16) * 0.2;
      const len = 3 + ((h >>> 14) % 4);
      ctx.moveTo(cx - Math.cos(a) * len, cy - Math.sin(a) * len);
      ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
    }
    ctx.stroke();
  },
  /** A grid of spike points seen from above, each a small four-pointed star (Spikes). */
  spikes(ctx, { px, py, print }) {
    for (let iy = 0; iy < 3; iy++) {
      for (let ix = 0; ix < 3; ix++) {
        const cx = px + 6 + ix * 10 + (iy % 2) * 2;
        const cy = py + 6 + iy * 10;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 3.5);
        ctx.lineTo(cx + 1.2, cy - 1.2);
        ctx.lineTo(cx + 3.5, cy);
        ctx.lineTo(cx + 1.2, cy + 1.2);
        ctx.lineTo(cx, cy + 3.5);
        ctx.lineTo(cx - 1.2, cy + 1.2);
        ctx.lineTo(cx - 3.5, cy);
        ctx.lineTo(cx - 1.2, cy - 1.2);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.fillStyle = print ? "#fff" : "rgba(255,255,255,.7)";
    for (let iy = 0; iy < 3; iy++)
      for (let ix = 0; ix < 3; ix++) dot(ctx, px + 6 + ix * 10 + (iy % 2) * 2, py + 6 + iy * 10, 0.7);
  },
  /** A rune circle with a triangle, turned by the square's hash (Arcane, Sacred). */
  rune(ctx, { px, py, hash }) {
    const cx = px + CELL / 2;
    const cy = py + CELL / 2;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(cx, cy, 10, 0, 7);
    ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI / 2 + i * 2.094 + ((hash % 2) * Math.PI) / 3;
      ctx.lineTo(cx + Math.cos(a) * 10, cy + Math.sin(a) * 10);
    }
    ctx.closePath();
    ctx.stroke();
    dot(ctx, cx, cy, 1.6);
  },
};

/** A fresh 32-bit hash from a square's hash and a counter, for patterns needing more than the hash's bits. */
function cellHashMix(hash, i) {
  let h = (hash ^ Math.imul(i + 1, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0;
  return (h ^ (h >>> 13)) >>> 0;
}

/** Decorations in the map style's colours, by terrain index (Rock and Floor have none). */
const BUILT_IN_DECORATIONS = {
  [WATER](ctx, style, px, py, hash) {
    ctx.strokeStyle = style.wave;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (let i = 0; i < 2; i++) {
      const y = py + 10 + i * 12 + (hash % 3);
      const x = px + 5 + ((hash >>> 3) % 6);
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 4, y - 4, x + 8, y);
      ctx.quadraticCurveTo(x + 12, y + 4, x + 16, y);
    }
    ctx.stroke();
  },
  [LAVA](ctx, style, px, py, hash) {
    ctx.fillStyle = style.lava2;
    for (let i = 0; i < 3; i++) {
      dot(
        ctx,
        px + 6 + ((hash >>> (i * 5)) % 20),
        py + 6 + ((hash >>> (i * 7)) % 20),
        2 + ((hash >>> (i * 4)) % 3),
      );
    }
  },
  [PIT](ctx, style, px, py) {
    ctx.fillStyle = style.pit;
    ctx.fillRect(px + 3, py + 3, CELL - 6, CELL - 6);
  },
  [RUBBLE](ctx, style, px, py, hash) {
    ctx.fillStyle = style.ink;
    for (let i = 0; i < 5; i++) {
      dot(
        ctx,
        px + 5 + ((hash >>> (i * 3)) % 22),
        py + 5 + ((hash >>> (i * 4 + 1)) % 22),
        1.4 + ((hash >>> i) & 1),
      );
    }
  },
};

/** Draws one open square of terrain at grid position (x, y). */
export function drawTerrainCell(ctx, style, x, y, terrain) {
  const px = x * CELL;
  const py = y * CELL;
  const hash = cellHash(x + 7, y + 3);
  const info = TERRAINS[terrain] || TERRAINS[FLOOR];
  const print = style === MAP_STYLES[PRINT_STYLE] ? 1 : 0;
  const rand = (i) => (hash >>> (i * 3)) % 20;

  if (info.fill) ctx.fillStyle = info.fill[print];
  else if (terrain === WATER) ctx.fillStyle = style.water;
  else if (terrain === LAVA) ctx.fillStyle = style.lava;
  else ctx.fillStyle = style.floor;
  ctx.fillRect(px, py, CELL, CELL);

  let ink = info.marks ? info.marks[print] : style.ink;
  // Dark marks would vanish on dark floors, so lighten them.
  if (style.dark && !info.fill && /^rgba\(0,0,0/.test(ink)) ink = "rgba(255,255,255,.3)";
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.lineWidth = 1.4;
  ctx.lineCap = "round";
  const builtIn = BUILT_IN_DECORATIONS[terrain];
  if (!builtIn) TERRAIN_PATTERNS[info.pattern]?.(ctx, { px, py, hash, rand, print, ink });
  ctx.lineCap = "butt";
  builtIn?.(ctx, style, px, py, hash);
}
