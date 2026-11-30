/**
 * Side panel pickers for terrain and objects, each with a swatch drawn in the map's style. The terrain
 * picker has a search box, a row of recently used terrains and groups that fold away.
 */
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

const SWATCH_SIZE = 28;
const RECENT_COUNT = 5;

/** What the terrain picker shows: the search text, folded groups, recently picked terrains (this visit). */
const terrainView = { query: "", collapsed: new Set(), recent: [] };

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
  // New picks go to the front; picking one already there keeps the row still under the cursor.
  if (!terrainView.recent.includes(terrain)) {
    terrainView.recent = [terrain, ...terrainView.recent].slice(0, RECENT_COUNT);
    renderTerrainPalette(styleOf(editor.map));
  }
  if (TERRAIN_TOOLS.includes(editor.tool)) emit("tool");
  else setTool("paint");
}

/** [heading, terrain indexes] for every palette group, "Other" catching anything TERRAIN_GROUPS misses. */
function terrainGroups() {
  const indexOf = new Map(TERRAINS.map((info, index) => [info.name, index]));
  const listed = new Set(TERRAIN_GROUPS.flatMap(([, names]) => names));
  // Anything visible but not listed still shows, so a new terrain can't vanish from the palette.
  const unlisted = TERRAINS.filter((info) => !info.hidden && !listed.has(info.name)).map((info) => info.name);
  const groups = unlisted.length ? [...TERRAIN_GROUPS, ["Other", unlisted]] : TERRAIN_GROUPS;
  return groups.map(([heading, names]) => [
    heading,
    names.map((name) => indexOf.get(name)).filter((index) => index !== undefined),
  ]);
}

/** Groups to show for the search text: a match on the group name keeps the whole group. */
function visibleGroups() {
  const query = terrainView.query.trim().toLowerCase();
  const groups = terrainGroups();
  if (!query) {
    const recent = terrainView.recent.length > 1 ? [["Recent", terrainView.recent]] : [];
    return [...recent, ...groups];
  }
  return groups
    .map(([heading, indexes]) => [
      heading,
      heading.toLowerCase().includes(query)
        ? indexes
        : indexes.filter((index) => TERRAINS[index].name.toLowerCase().includes(query)),
    ])
    .filter(([, indexes]) => indexes.length);
}

function terrainButton(index, style) {
  const info = TERRAINS[index];
  const swatch = createElement("canvas");
  const button = createElement("button", { title: info.note, onclick: () => pickTerrain(index) }, [
    swatch,
    createElement("span", { textContent: info.name }),
  ]);
  button.dataset.terrain = index;
  drawSwatch(swatch, (ctx) =>
    index === ROCK ? drawRockSwatch(ctx, style) : drawTerrainCell(ctx, style, 0, 0, index),
  );
  return button;
}

function renderTerrainPalette(style) {
  const container = byId("terrain-palette");
  container.textContent = "";
  const searching = Boolean(terrainView.query.trim());
  const groups = visibleGroups();
  if (!groups.length) {
    container.append(createElement("p", { className: "hint", textContent: "No matches" }));
  }
  for (const [heading, indexes] of groups) {
    const open = searching || !terrainView.collapsed.has(heading);
    const label = createElement("button", {
      className: "group-label",
      textContent: heading,
      disabled: searching,
      onclick: () => {
        if (terrainView.collapsed.has(heading)) terrainView.collapsed.delete(heading);
        else terrainView.collapsed.add(heading);
        renderTerrainPalette(styleOf(editor.map));
      },
    });
    label.setAttribute("aria-expanded", String(open));
    container.append(label);
    if (open) {
      container.append(
        createElement(
          "div",
          { className: "palette" },
          indexes.map((index) => terrainButton(index, style)),
        ),
      );
    }
  }
  syncPaletteSelection();
}

function renderObjectPalette(style) {
  const container = byId("object-palette");
  container.textContent = "";
  for (const [type, label] of Object.entries(OBJECT_LABELS)) {
    const swatch = createElement("canvas");
    const pick = () => {
      editor.stamp = type;
      setTool("stamp");
    };
    const button = createElement("button", { onclick: pick }, [
      swatch,
      createElement("span", { textContent: label }),
    ]);
    button.dataset.object = type;
    container.append(button);
    drawSwatch(swatch, (ctx) => {
      ctx.fillStyle = style.floor;
      ctx.fillRect(0, 0, CELL, CELL);
      drawObject(ctx, style, { t: type }, 0, 0);
    });
  }
  syncPaletteSelection();
}

/** Highlights the picked terrain and object without repainting the swatches. */
export function syncPaletteSelection() {
  for (const button of byId("terrain-palette").querySelectorAll("button[data-terrain]")) {
    button.classList.toggle("active", Number(button.dataset.terrain) === editor.terrain);
  }
  for (const button of byId("object-palette").querySelectorAll("button[data-object]")) {
    button.classList.toggle("active", button.dataset.object === editor.stamp);
  }
}

/** Repaints terrain and object pickers (they follow the current map style). */
export function renderPalettes() {
  const style = styleOf(editor.map);
  renderTerrainPalette(style);
  renderObjectPalette(style);
}

/** The terrain search box: filters as you type, Enter picks the first match, Escape clears. */
export function initPalettes() {
  const search = byId("terrain-search");
  search.oninput = () => {
    terrainView.query = search.value;
    renderTerrainPalette(styleOf(editor.map));
  };
  search.onkeydown = (event) => {
    if (event.key === "Enter") {
      const first = byId("terrain-palette").querySelector("button[data-terrain]");
      if (first) pickTerrain(Number(first.dataset.terrain));
      search.blur();
    } else if (event.key === "Escape") {
      search.value = "";
      search.oninput();
      search.blur();
    }
  };
}
