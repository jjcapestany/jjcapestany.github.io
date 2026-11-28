/** Grid helpers that work on flat width*height arrays (row by row). */

export const NEIGHBOURS_4 = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/**
 * Finds 4-connected regions of squares where isMember(index) is true.
 * Returns [{ cells: number[], touchesEdge: boolean }].
 */
export function connectedRegions(width, height, isMember) {
  const total = width * height;
  const seen = new Uint8Array(total);
  const regions = [];
  for (let start = 0; start < total; start++) {
    if (seen[start] || !isMember(start)) continue;
    const cells = [start];
    seen[start] = 1;
    let touchesEdge = false;
    for (let next = 0; next < cells.length; next++) {
      const index = cells[next];
      const x = index % width;
      const y = (index / width) | 0;
      if (!x || !y || x === width - 1 || y === height - 1) touchesEdge = true;
      for (const [dx, dy] of NEIGHBOURS_4) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const neighbour = ny * width + nx;
        if (!seen[neighbour] && isMember(neighbour)) {
          seen[neighbour] = 1;
          cells.push(neighbour);
        }
      }
    }
    regions.push({ cells, touchesEdge });
  }
  return regions;
}

/** One step of 4-neighbour growth: a square joins `mask` if allowed[i] and it touches the mask. */
export function growOnce(width, height, mask, allowed) {
  const grown = mask.slice();
  for (let i = 0; i < width * height; i++) {
    if (mask[i] || !allowed[i]) continue;
    const x = i % width;
    const y = (i / width) | 0;
    if (
      (x && mask[i - 1]) ||
      (x < width - 1 && mask[i + 1]) ||
      (y && mask[i - width]) ||
      (y < height - 1 && mask[i + width])
    ) {
      grown[i] = 1;
    }
  }
  return grown;
}

/** Squares on a line between two points (Bresenham), appended to `out`. */
export function lineCells(from, to, out = []) {
  let { x, y } = from;
  const dx = Math.abs(to.x - x);
  const dy = -Math.abs(to.y - y);
  const stepX = x < to.x ? 1 : -1;
  const stepY = y < to.y ? 1 : -1;
  let error = dx + dy;
  for (let guard = 0; guard < 2000; guard++) {
    out.push([x, y]);
    if (x === to.x && y === to.y) break;
    const doubled = 2 * error;
    if (doubled >= dy) {
      error += dy;
      x += stepX;
    }
    if (doubled <= dx) {
      error += dx;
      y += stepY;
    }
  }
  return out;
}

export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
