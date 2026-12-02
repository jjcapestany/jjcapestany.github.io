"""Checks the block levels in headless Chromium: carving rooms (headroom, erasing refills), edits
staying on the current level, levels only added by hand, the Height tool, open air,
switching/adding/deleting levels, the 2D darkening of other levels, a multi-level map file opening, the level view and export, and in 3D: walking up stairs to the next level (the editor
follows), falling down a drop, doors walled up to the ceiling, pillars reaching it, and indoors vs
outdoors.
Run: pip install playwright numpy pillow && playwright install chromium
     python tests/levels_test.py [screenshot_dir]"""
import io, json, os, sys
sys.stdout.reconfigure(encoding='utf-8')
import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from server import serve
import mapfile

SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
ok = True
def check(name, cond, info=''):
    global ok; ok &= bool(cond); print(('PASS ' if cond else 'FAIL ') + name, info)

ROCK, FLOOR, WATER, AIR = 0, 1, 2, 38

# Page-side helpers: the map, its levels and the editing functions.
JS_HELPERS = """
window.T = {
  state: await import('./src/app/state.js'),
  levels: await import('./src/map/levels.js'),
  view: await import('./src/map/level-view.js'),
  carving: await import('./src/map/carving.js'),
  editing: await import('./src/map/editing.js'),
  events: await import('./src/app/events.js'),
  map: () => window.T.state.editor.map,
  cell: (x, y, z) => window.T.levels.cellAt(window.T.map(), x, y, z),
  column: (x, y) => window.T.map().levels.map((_, z) => window.T.levels.cellAt(window.T.map(), x, y, z)),
};
"""

def ev(pg, js):
    return pg.evaluate(f"(async () => {{ {js} }})()")

def saved(pg):
    pg.wait_for_timeout(450)
    return mapfile.read(pg.evaluate("localStorage.getItem('dmm.map')"))

def canvas_point(pg, x, y):
    v = pg.evaluate("import('./src/app/state.js').then(m => ({...m.view}))")
    box = pg.locator('#map-canvas').bounding_box()
    return box['x'] + v['x'] + (x + 0.5) * 32 * v['z'], box['y'] + v['y'] + (y + 0.5) * 32 * v['z']

def drag(pg, a, b):
    pg.mouse.move(*canvas_point(pg, *a)); pg.mouse.down()
    pg.mouse.move(*canvas_point(pg, *b), steps=6); pg.mouse.up(); pg.wait_for_timeout(200)

def shot3d(pg, name):
    png = pg.locator('#view3d-canvas').screenshot()
    if SHOTS: open(os.path.join(SHOTS, name), 'wb').write(png)
    return np.asarray(Image.open(io.BytesIO(png)).convert('RGB')).astype(float)

def blank(pg):
    pg.click('#new-menu'); pg.click('#new-map'); pg.wait_for_timeout(200)
    if pg.is_visible('#new-discard'): pg.click('#new-discard'); pg.wait_for_timeout(300)
    pg.evaluate("document.activeElement.blur()")

def main():
    with serve() as url, sync_playwright() as p:
        b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        pg = b.new_page(viewport={'width': 1280, 'height': 900}, accept_downloads=True)
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        pg.goto(url); pg.wait_for_timeout(500)
        ev(pg, JS_HELPERS)

        # --- Carving: a room drag opens the floor plus room-height headroom; erase fills it back.
        blank(pg)
        m = ev(pg, "const m = T.map(); return {levels: m.levels.length, level: m.level, h: m.roomHeight, top: m.top}")
        check('new map: two levels of rock, indoors, 10 ft rooms', m == {'levels': 2, 'level': 0, 'h': 2, 'top': 'indoors'}, m)
        pg.keyboard.press('r'); drag(pg, (5, 5), (12, 10))
        col = ev(pg, "return T.column(8, 7)")
        check('room floor with open air above it', col == [FLOOR, AIR], col)
        check('walls stay rock all the way up', ev(pg, "return T.column(3, 7)") == [ROCK, ROCK])
        pg.keyboard.press('e'); pg.mouse.click(*canvas_point(pg, 8, 7)); pg.wait_for_timeout(200)
        check('erase fills the square and its headroom', ev(pg, "return T.column(8, 7)") == [ROCK, ROCK])
        pg.click('#undo'); pg.wait_for_timeout(200)
        check('undo brings the room square back', ev(pg, "return T.column(8, 7)") == [FLOOR, AIR])

        # --- Room height: 15 ft rooms carve as far as the levels go; levels are only added by hand.
        pg.click('#map-settings'); pg.click('#room-height button[data-height="3"]'); pg.click('#settings-done'); pg.evaluate("document.activeElement.blur()")
        pg.keyboard.press('p'); pg.keyboard.press('1'); pg.mouse.click(*canvas_point(pg, 20, 7)); pg.wait_for_timeout(200)
        col = ev(pg, "return T.column(20, 7)")
        check('taller rooms never add levels by themselves', col == [FLOOR, AIR], col)
        pg.click('#level-add-above'); pg.wait_for_timeout(100); pg.keyboard.press('PageDown'); pg.keyboard.press('PageDown')
        pg.evaluate("document.activeElement.blur()")
        pg.mouse.click(*canvas_point(pg, 22, 7)); pg.wait_for_timeout(200)
        col = ev(pg, "return T.column(22, 7)")
        check('with a level added on top, 15 ft rooms carve three levels', col == [FLOOR, AIR, AIR], col)
        pg.click('#undo'); pg.click('#undo'); pg.click('#undo'); pg.wait_for_timeout(200)
        check('undo removes the added level', ev(pg, "return T.map().levels.length") == 2)
        pg.click('#map-settings'); pg.click('#room-height button[data-height="2"]'); pg.click('#settings-done'); pg.evaluate("document.activeElement.blur()")

        # --- Height tool: raise part of the room 5 ft, lower another part 5 ft.
        pg.keyboard.press('v'); pg.click('#height-rise button[data-rise="1"]'); pg.evaluate("document.activeElement.blur()")
        drag(pg, (6, 6), (7, 6))
        col = ev(pg, "return T.column(6, 6)")
        check('height +5 ft: rock under a floor one level up (no level added)', col == [ROCK, FLOOR], col)
        view = ev(pg, "const v = T.view.levelView(T.map(), 0); return [v.elev[6*v.w+6], v.cells[6*v.w+6]]")
        check('ground view shows the ledge raised by one level', view == [1, FLOOR], view)
        pg.click('#height-rise button[data-rise="-1"]'); pg.click('#height-mode button[data-mode="fill"]')
        pg.evaluate("document.activeElement.blur()")
        pg.mouse.click(*canvas_point(pg, 10, 9)); pg.wait_for_timeout(200)
        m = ev(pg, "const m = T.map(); return {base: m.base, n: m.levels.length}")
        check('lowering with no level below changes nothing and adds no level', m == {'base': 0, 'n': 2}, m)
        check('...and says why', 'Add one below' in pg.inner_text('#toast'), pg.inner_text('#toast'))
        pg.click('#level-add-below'); pg.wait_for_timeout(100); pg.keyboard.press('PageUp')
        pg.evaluate("document.activeElement.blur()")
        pg.mouse.click(*canvas_point(pg, 10, 9)); pg.wait_for_timeout(200)
        m = ev(pg, "const m = T.map(); return {base: m.base, level: m.level, label: T.levels.levelLabel(m)}")
        check('with a level added below, lowering works and heights keep their labels',
              m['base'] == 1 and m['level'] == 1 and m['label'] == 'Ground', m)
        view = ev(pg, "const v = T.view.levelView(T.map()); return [v.elev[9*v.w+10], v.elev[6*v.w+6], v.elev[7*v.w+9]]")
        check('fill lowered the connected floor, not the ledge', view[0] == -1 and view[1] == 1, view)
        pg.click('#height-mode button[data-mode="paint"]')
        pg.click('#undo'); pg.click('#undo'); pg.wait_for_timeout(200)
        check('undo the lowering and the added level', ev(pg, "return T.map().base") == 0)

        # --- Level switching, open air and room numbers across levels.
        pg.evaluate("document.activeElement.blur()")
        pg.keyboard.press('PageUp'); pg.wait_for_timeout(200)
        check('Page Up goes up a level', ev(pg, "return T.map().level") == 1 and 'Level +5 ft' in pg.inner_text('#status'),
              pg.inner_text('#status'))
        view = ev(pg, "const v = T.view.levelView(T.map()); return [v.cells[7*v.w+9], v.elev[7*v.w+9], v.cells[6*v.w+6], v.elev[6*v.w+6]]")
        check('from above, the room shows 5 ft down and the ledge level', view == [FLOOR, -1, FLOOR, 0], view)
        pg.keyboard.press('n'); pg.mouse.click(*canvas_point(pg, 9, 8)); pg.wait_for_timeout(200)
        where = ev(pg, "return [Object.keys(T.levels.layerOf(T.map(), 0).obj), Object.keys(T.map().obj)]")
        check('a room number goes on the current level, even over a drop', where == [[], ['9,8']], where)
        pg.keyboard.press('o'); pg.click('#object-palette button >> nth=0'); pg.mouse.click(*canvas_point(pg, 10, 8)); pg.wait_for_timeout(200)
        m = ev(pg, "return [T.column(10, 8), Object.keys(T.levels.layerOf(T.map(), 0).obj), Object.keys(T.map().obj)]")
        check('an object over a drop goes on the current level, on a new floor there',
              m[0][:2] == [FLOOR, FLOOR] and m[1] == [] and '10,8' in m[2], m)
        pg.keyboard.press('p'); pg.click('#terrain-palette button[title^="Water:"]'); pg.evaluate("document.activeElement.blur()")
        pg.mouse.click(*canvas_point(pg, 11, 8)); pg.wait_for_timeout(200)
        check('painting over a drop paints this level, not the floor below', ev(pg, "return T.column(11, 8)")[:2] == [FLOOR, WATER])
        # Every floor on another level is darkened the same: ledge (+1) and drop (-1) alike.
        def pixel(x, y):
            png = pg.locator('#map-canvas').screenshot()
            img = np.asarray(Image.open(io.BytesIO(png)).convert('RGB')).astype(float)
            px, py = canvas_point(pg, x, y); box = pg.locator('#map-canvas').bounding_box()
            return img[int(py - box['y']) + 8, int(px - box['x']) + 8]
        pg.keyboard.press('PageDown'); pg.wait_for_timeout(200)
        pg.keyboard.press('v'); pg.click('#height-rise button[data-rise="1"]'); pg.evaluate("document.activeElement.blur()")
        pg.mouse.click(*canvas_point(pg, 9, 9)); pg.wait_for_timeout(200)
        pg.keyboard.press('PageUp'); pg.wait_for_timeout(200)
        here, below = pixel(9, 9), pixel(8, 9)
        pg.keyboard.press('PageDown'); pg.wait_for_timeout(200)
        ledge, ground = pixel(9, 9), pixel(8, 9)
        check('other levels are darkened, all the same', np.abs(below - ledge).max() < 6 and here.mean() > below.mean() + 30
              and ground.mean() > ledge.mean() + 30, (here, below, ledge, ground))
        pg.click('#undo'); pg.wait_for_timeout(100); pg.keyboard.press('PageUp')
        pg.keyboard.press('PageDown'); pg.wait_for_timeout(200)
        # A balcony: paint a floor on level +5 over the room, then cut a hole in it with open air.
        pg.keyboard.press('PageUp'); pg.keyboard.press('p')
        pg.click('#terrain-palette button[title^="Open air"]'); pg.evaluate("document.activeElement.blur()")
        pg.mouse.click(*canvas_point(pg, 3, 3)); pg.wait_for_timeout(200)
        col = ev(pg, "return T.column(3, 3)")
        check('open air digs into rock without a floor of its own', col[1] == AIR, col)
        pg.keyboard.press('PageDown'); pg.wait_for_timeout(200)

        # --- Add and delete levels.
        n = ev(pg, "return T.map().levels.length")
        pg.click('#level-add-above'); pg.wait_for_timeout(200)
        m = ev(pg, """const m = T.map(); const fits = m.cells.every((t) => t === AIR_);
          return [m.levels.length, m.level, T.levels.floorSquares(m, m.level), fits]""".replace('AIR_', str(AIR)))
        check('add a level on top (all open air) and go there', m == [n + 1, n, 0, True], m)
        pg.click('#level-delete'); pg.wait_for_timeout(200)
        check('delete an empty level', ev(pg, "return T.map().levels.length") == n)

        # --- Saving and reloading keeps every level.
        before = ev(pg, "return JSON.stringify(T.map().levels.map((_, z) => T.levels.layerOf(T.map(), z).cells))")
        pg.wait_for_timeout(500); pg.reload(); pg.wait_for_timeout(500); ev(pg, JS_HELPERS)
        after = ev(pg, "return JSON.stringify(T.map().levels.map((_, z) => T.levels.layerOf(T.map(), z).cells))")
        check('levels survive a reload', before == after)

        # --- A multi-level map file: a hall on the ground level, a dais one level up, a pool one level down.
        w, h = 12, 8
        z0, z1, z2 = [ROCK] * (w * h), [ROCK] * (w * h), [ROCK] * (w * h)
        for y in range(2, 6):
            for x in range(1, 11):
                dais = x >= 7
                z1[y * w + x] = ROCK if dais else FLOOR
                z2[y * w + x] = FLOOR if dais else AIR
        z1[3 * w + 2] = AIR; z0[3 * w + 2] = WATER
        text = mapfile.write('Hall', w, h, [{'cells': z0}, {'cells': z1, 'obj': {'4,4': {'t': 'num', 'n': 1}}},
                                            {'cells': z2, 'obj': {'8,3': {'t': 'chest', 'r': 3}}}],
                             level=1, ground=1, notes={'1': 'Hall'})
        pg.evaluate("t => localStorage.setItem('dmm.map', t)", text)
        pg.reload(); pg.wait_for_timeout(500); ev(pg, JS_HELPERS)
        m = ev(pg, """const m = T.map(); const v = T.view.levelView(m);
          return {base: m.base, level: m.level, n: m.levels.length, dais: v.elev[3*v.w+8], pool: v.elev[3*v.w+2],
                  chest: m.levels[2].obj['8,3'], num: m.obj['4,4'], daisCol: T.column(8, 3), notes: m.notes}""")
        check('a map file opens on its level', m['base'] == 1 and m['level'] == 1 and m['n'] == 3
              and m['dais'] == 1 and m['pool'] == -1, m)
        check('objects and notes load on their levels', m['chest'] == {'t': 'chest', 'r': 3}
              and m['num'] == {'t': 'num', 'n': 1} and m['notes'] == {'1': 'Hall'}, m)
        check('a dais is solid rock under its floor', m['daisCol'] == [ROCK, ROCK, FLOOR], m['daisCol'])

        # --- Export: the level view, named after the level when floors sit on several levels.
        pg.click('#export-png')
        with pg.expect_download() as dl:
            pg.click('#export-go')
        check('export names the level', dl.value.suggested_filename == 'Hall - level Ground.png', dl.value.suggested_filename)

        # --- Below the bottom level: rock (1.0), sky, water or lava.
        below = ev(pg, """const F = await import('./src/map/map-file.js'), W = await import('./src/view3d/world.js');
          const G = await import('./src/view3d/walking.js');
          // Level 0 all open air except one floor; a floor floating on level 1 and on level 2.
          const open = (below) => F.readMapFile({format: 'griddle-map', version: 1, width: 6, height: 4, top: 'outdoors',
            level: 0, below, levels: [{cells: '38*20 1 38*3'}, {cells: '38*8 1 38*15'}, {cells: '38*15 1 38*8'}]});
          const out = {};
          for (const kind of ['rock', 'sky', 'water', 'lava']) {
            const m = open(kind), v = T.view.levelView(m, 1), whole = T.view.wholeMapView(m, 0);
            const file = JSON.parse(F.writeMapFile(m));
            const world = W.createWorld(m, null), ground = G.createGroundAt(world);
            const raise = T.carving.setSurfaceRise(m, 0, 0, 1);
            out[kind] = {below: m.below, file: file.below ?? null, seen: [v.cells[0], v.elev[0], v.sky[0]],
              whole: [whole.cells[8], whole.cells[15], whole.cells[0], whole.sky[0]],
              bedrock: world.solid(0, 0, -1), stand: ground(0.5, 0.5, 1), raise};
          }
          out.old = F.readMapFile({format: 'griddle-map', version: 1, width: 6, height: 4, levels: [{cells: '1*24'}]}).below;
          return out""")
        r, sk, wa, la = below['rock'], below['sky'], below['water'], below['lava']
        check('maps from before the setting stand on rock', below['old'] == 'rock' and r['file'] is None and r['bedrock'], below['old'])
        check('the file keeps what is below', (sk['file'], wa['file'], la['file']) == ('sky', 'water', 'lava'), (sk['file'], wa['file']))
        check('over rock, open air at the bottom is floor', r['seen'] == [FLOOR, -1, 0] and r['whole'][2] == FLOOR
              and r['stand'] == 0 and r['raise'] == 'moved', r)
        check('over sky, it is empty background with nothing to stand on', sk['seen'] == [ROCK, 0, 1] and not sk['bedrock']
              and sk['stand'] is None and sk['raise'] == 'same', sk)
        check('over water or lava, it shows far below, sunken', wa['seen'] == [6, -1, 0] and la['seen'] == [3, -1, 0]
              and abs(wa['stand'] + 0.5) < 1e-6 and wa['raise'] == 'same', (wa, la))
        check('whole map shows floors floating over what is below', all(k['whole'][:2] == [FLOOR, FLOOR] for k in (sk, wa, la))
              and sk['whole'][2:] == [ROCK, 1] and wa['whole'][2] == 6, (sk['whole'], wa['whole']))
        over = ev(pg, """const m = T.map(); return T.view.overviewView(m).cells.length === m.w * m.h""")
        check('template pictures still draw', over)
        pg.click('#map-settings'); pg.click('#map-below button[data-below="water"]')
        picked = ev(pg, "return [T.map().below, document.querySelector('#map-below .active')?.dataset.below]")
        link = pg.inner_text('#level-settings-link')
        pg.click('#settings-done'); pg.evaluate("document.activeElement.blur()")
        pg.click('#undo'); undone = ev(pg, "return T.map().below ?? 'rock'")
        check('Map settings picks what is below, as an undo step', picked == ['water', 'water'] and 'over water' in link
              and undone == 'rock', (picked, link, undone))

        # --- Stairs face where the user turns them, nothing else: north first, each stamp turns them once.
        turns = ev(pg, """
          T.state.editor.map = (await import('./src/map/model.js')).createBlankMap(12, 10);
          const m = T.map(), E = T.editing, F = await import('./src/map/map-file.js');
          E.paintCells(m, E.rectangleCells({x: 1, y: 1}, {x: 10, y: 8}), 1);
          T.carving.setSurfaceRise(m, 6, 4, 1);           // a ledge east of the stairs: no auto turn
          const ups = [];
          for (let i = 0; i < 5; i++) { E.stampObject(m, {x: 5, y: 4}, 'stairs'); ups.push(m.obj['5,4'].up); }
          E.paintCells(m, [[5, 3]], 0);                   // changing the squares around them doesn't turn them
          const kept = m.obj['5,4'].up;
          E.stampObject(m, {x: 2, y: 2}, 'ramp'); E.stampObject(m, {x: 2, y: 2}, 'ramp');
          const back = F.readMapFile(JSON.parse(F.writeMapFile(m)));
          const file = JSON.parse(F.writeMapFile(m)).levels[0].objects.find(o => o[2] === 'stairs');
          // A 1.0 file (no "up") keeps the direction 1.0 gave it: here east, up the ledge.
          const old = JSON.parse(F.writeMapFile(m)); old.levels[0].objects = [[5, 4, 'stairs']];
          const opened = F.readMapFile(old);
          const S = await import('./src/view3d/world.js');
          const climb = S.createWorld(back, null).floorAt(5, 4, 0).climb;
          return {ups, kept, ramp: back.obj['2,2'].up, stairs: back.obj['5,4'].up, file, old: opened.obj['5,4'].up, climb}""")
        check('stairs start facing north and turn once per stamp', turns['ups'] == [0, 1, 2, 3, 0], turns['ups'])
        check('stairs never turn on their own', turns['kept'] == 0, turns)
        check('the facing is saved and opened again', turns['stairs'] == 0 and turns['ramp'] == 1
              and turns['file'][4] == {'up': 'n'}, turns['file'])
        check('a 1.0 file keeps the direction it had', turns['old'] == 1, turns['old'])
        check('3D stairs climb one level towards their facing', turns['climb'] == {'eastWest': False, 'low': 0, 'high': 1, 'dir': -1, 'ramp': False}, turns['climb'])

        # --- 3D: stairs up a 5 ft ledge, walking follows the level, doors and pillars meet the ceiling.
        built = ev(pg, """
          T.state.editor.map = (await import('./src/map/model.js')).createBlankMap(16, 12);
          const m = T.map(), L = T.levels, E = T.editing;
          L.ensureLevel(m, 2);
          E.paintCells(m, E.rectangleCells({x: 1, y: 2}, {x: 14, y: 9}), 1);
          for (let y = 2; y <= 9; y++) for (let x = 9; x <= 14; x++) T.carving.setSurfaceRise(m, x, y, 1);
          m.obj['8,5'] = {t: 'stairs', r: 0};
          m.obj['3,3'] = {t: 'pillar', r: 0};
          // A doorway in a wall between two rooms (x = 5 is wall except y = 7).
          for (let y = 2; y <= 9; y++) if (y !== 7) E.paintCells(m, [[5, y]], 0);
          m.obj['5,7'] = {t: 'door', r: 0};
          // Water on the ledge next to the ground floor, and a grate over the ground room (from +5).
          L.layerOf(m, 1).cells[3 * 16 + 9] = 2;
          L.switchLevel(m, 1); E.paintCells(m, [[2, 8]], 35); L.switchLevel(m, 0);
          T.events.emit('map');
          const v = T.view.levelView(m);
          return {stairs: v.elev[5*v.w+9], levels: m.levels.length}""")
        check('test map: a 5 ft ledge next to stairs', built['stairs'] == 1, built)
        pg.click('[data-view="3d"]'); pg.wait_for_timeout(2500)
        scene = ev(pg, """
          const S = await import('./src/view3d/scene-builder.js');
          const style = (await import('./src/render/map-renderer.js')).styleOf(T.map());
          const s = S.buildScene(T.map(), {cut: null, grid: false, style});
          const up = [6.5, 7.5, 8.2, 8.5, 8.8, 9.5, 10.5].map(x => s.groundAt(x, 5.5, 0));
          const down = s.groundAt(8.5, 7.5, 1); // off the ledge's edge? (x = 8 is ground level)
          const holders = s.group.children.filter(c => c.userData.cell);
          const pillar = holders.find(c => c.userData.cell.x === 3);
          const door = holders.find(c => c.userData.cell.x === 5);
          const box = new (await import('three')).Box3().setFromObject(pillar);
          const doorBox = new (await import('three')).Box3().setFromObject(door);
          // Liquid faces: the water material's quads, and whether any are upright sides (there should be none).
          let waterTop = null, waterSide = false, grate = null;
          for (const mesh of s.group.children) {
            const mat = mesh.material;
            if (!mesh.geometry?.attributes?.normal) continue;
            const pos = mesh.geometry.attributes.position, nor = mesh.geometry.attributes.normal;
            if (mat?.transparent && mat.userData?.flow) {
              for (let i = 0; i < pos.count; i++) {
                if (nor.getY(i) > 0.9) waterTop = Math.max(waterTop ?? -9, pos.getY(i));
                if (Math.abs(nor.getY(i)) < 0.1) waterSide = true;
              }
            }
            if (mat?.alphaTest > 0) grate = {alphaTest: mat.alphaTest, double: mat.side === 2};
          }
          const wade = s.groundAt(9.5, 3.5, 1);
          const onGrate = s.groundAt(2.5, 8.5, 1);
          s.dispose();
          return {up, down, pillarTop: box.max.y, doorTop: doorBox.max.y, doorParts: door.children.length,
                  waterTop, waterSide, grate, wade, onGrate}""")
        up = scene['up']
        check('stairs climb smoothly from the ground to the ledge', up[0] == 0 and up[-1] == 1 and all(a <= b + 1e-6 for a, b in zip(up, up[1:])) and 0 < up[3] < 1, up)
        check('pillar reaches the 10 ft ceiling', abs(scene['pillarTop'] - 2) < 0.02, scene['pillarTop'])
        check('door walled up to the ceiling', abs(scene['doorTop'] - 2) < 0.02 and scene['doorParts'] == 2, scene)
        check('water lies in a basin just under its floor, with no water sides, and you wade on its bed',
              abs(scene['waterTop'] - 0.96) < 0.01 and not scene['waterSide'] and abs(scene['wade'] - 0.5) < 0.01, scene)
        check('grates are see-through bars you can stand on', scene['grate'] == {'alphaTest': 0.5, 'double': True}
              and scene['onGrate'] == 1, scene)

        # Walk up the stairs: the walker rises a level and the editor follows.
        ev(pg, "const v = await import('./src/view3d/viewer.js'); v.orbitTo(7.5, 5.5, 12, 0, 0.9)")
        pg.click('#view3d-camera button[data-camera="walk"]'); pg.wait_for_timeout(800)
        ev(pg, "const v = await import('./src/view3d/viewer.js'); v.placeWalker(6.5, 5.5, -Math.PI / 2)")
        shot3d(pg, 'levels-walk-start.png')
        # Software WebGL draws few frames a second (and each frame's step is capped), so hold W until there.
        pg.keyboard.down('w')
        for _ in range(40):
            pg.wait_for_timeout(250)
            wpos = ev(pg, "const v = await import('./src/view3d/viewer.js'); return v.walkerPosition()")
            if wpos['x'] > 10: break
        pg.keyboard.up('w'); pg.wait_for_timeout(800)
        wpos = ev(pg, "const v = await import('./src/view3d/viewer.js'); return v.walkerPosition()")
        check('walker climbs the stairs onto the ledge', wpos['x'] > 9 and abs(wpos['feet'] - 1) < 0.05, wpos)
        check('the editor follows the walker up a level', ev(pg, "return T.map().level") == 1)
        shot3d(pg, 'levels-walk-ledge.png')
        check('walking with Show all and a ceiling', pg.locator('#view3d-walls button.active').inner_text() == 'Show all')

        # Outdoors: the ledge's headroom reaches the top level, so there the roof gives way to sky.
        # (The ground room keeps its ceiling: the level above it is real rock.)
        ev(pg, "const v = await import('./src/view3d/viewer.js'); v.placeWalker(11.5, 5.5, 0, 1.2)")
        pg.wait_for_timeout(600)
        roof = shot3d(pg, 'levels-look-up-indoors.png')
        pg.click('#map-settings'); pg.click('#map-top button[data-top="outdoors"]'); pg.click('#settings-done'); pg.wait_for_timeout(900)
        ev(pg, "const v = await import('./src/view3d/viewer.js'); v.placeWalker(11.5, 5.5, 0, 1.2)")
        pg.wait_for_timeout(600)
        sky = shot3d(pg, 'levels-look-up-outdoors.png')
        check('outdoors opens the top to the sky', np.abs(sky - roof).mean() > 3, f'{np.abs(sky - roof).mean():.1f}')

        # Orbit cut-away: switching level glides the camera.
        pg.click('#view3d-camera button[data-camera="orbit"]'); pg.wait_for_timeout(400)
        pg.click('#view3d-level-down'); pg.wait_for_timeout(1200)
        y0 = ev(pg, "const v = await import('./src/view3d/viewer.js'); return v.cameraTarget().y")
        pg.click('#view3d-level-up'); pg.wait_for_timeout(1200)
        y1 = ev(pg, "const v = await import('./src/view3d/viewer.js'); return v.cameraTarget().y")
        check('orbit camera follows the level', abs(y0) < 0.05 and abs(y1 - 1) < 0.05, (y0, y1))
        shot3d(pg, 'levels-orbit-cut.png')

        pg.click('[data-view="2d"]'); pg.wait_for_timeout(300)
        check('no errors', not errs, errs[:3])
        b.close()

    print('ALL PASS' if ok else 'SOME FAILED')
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
