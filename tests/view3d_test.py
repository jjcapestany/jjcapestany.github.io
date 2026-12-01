"""Checks the 3D view in headless Chromium (software WebGL): it opens without errors on a map that uses
every terrain, object and elevation, draws something, edits the map through the 3D canvas, walks, and
switches back to 2D.
Run: pip install playwright numpy pillow && playwright install chromium
     python tests/view3d_test.py [screenshot_dir]"""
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

OBJECTS = ['door', 'secret', 'bars', 'stairs', 'pillar', 'statue', 'chest', 'trap', 'altar', 'boss', 'mob',
           'portal', 'brazier', 'crate', 'barrel', 'tree', 'boulder', 'coffin', 'table', 'lever', 'ramp']

def showcase_map():
    """A 40x30 map file: a row of rooms, one per terrain (indexes 1..37 and 39..45), a platform one level up with
    stairs and a ramp, and every object on plain floor. Levels: 0 ground, 1 the platform, 2 headroom."""
    w, h = 40, 30
    cells = [0] * (w * h); elev = [0] * (w * h); obj = {}
    def put(x, y, t, e=0): cells[y * w + x] = t; elev[y * w + x] = e
    for i, t in enumerate([*range(1, 38), *range(39, 46)]):
        x0 = 1 + (i % 12) * 3; y0 = 1 + (i // 12) * 3
        for y in range(y0, y0 + 2):
            for x in range(x0, x0 + 2): put(x, y, t)
    for y in range(14, 28):
        for x in range(1, 39): put(x, y, 1)
    for y in range(16, 21):
        for x in range(28, 36): put(x, y, 1, 1)
    obj['27,18'] = {'t': 'stairs', 'r': 0}
    obj['31,21'] = {'t': 'ramp', 'r': 0}
    for i, t in enumerate(o for o in OBJECTS if o not in ('stairs', 'ramp')):
        obj[f'{2 + (i % 12) * 2},{16 + (i // 12) * 3}'] = {'t': t, 'r': i % 4}
    obj['5,26'] = {'t': 'num', 'n': 1}
    levels = [[0] * (w * h) for _ in range(3)]
    for i, t in enumerate(cells):
        if not t: continue
        levels[elev[i]][i] = t
        for z in range(elev[i] + 1, 3): levels[z][i] = 38   # open air above
    return mapfile.write('3D test', w, h, [{'cells': levels[0], 'obj': obj}, {'cells': levels[1]}, {'cells': levels[2]}])

def saved(pg):
    return mapfile.read(pg.evaluate("localStorage.getItem('dmm.map')"))

def shot(pg, name):
    png = pg.locator('#view3d-canvas').screenshot()
    if SHOTS: open(os.path.join(SHOTS, name), 'wb').write(png)
    return np.asarray(Image.open(io.BytesIO(png)).convert('RGB')).astype(float)

def main():
    with serve() as url, sync_playwright() as p:
        b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        pg = b.new_page(viewport={'width': 1280, 'height': 860})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        pg.goto(url); pg.wait_for_timeout(300)
        pg.evaluate("t => localStorage.setItem('dmm.map', t)", showcase_map())
        pg.reload(); pg.wait_for_timeout(500)

        pg.click('[data-view="3d"]'); pg.wait_for_timeout(3000)
        check('3D view opens', pg.is_visible('#view3d-canvas') and not pg.is_visible('#map-canvas'))
        img = shot(pg, 'showcase.png')
        check('3D view draws a scene', img.std() > 12, f'pixel std {img.std():.1f}')
        check('no errors with every terrain and object', not errs, errs[:3])

        # Every map style has its own 3D look: render each one, all without errors and none identical.
        keys = pg.evaluate("import('./src/data/map-styles.js').then(m => Object.keys(m.MAP_STYLES))")
        frames = {}
        for key in keys:
            pg.evaluate("""k => Promise.all([import('./src/app/state.js'), import('./src/app/events.js')])
              .then(([s, e]) => { s.editor.map.style = k; e.emit('map'); })""", key)
            pg.wait_for_timeout(1200)
            frames[key] = shot(pg, f'style-{key}.png')
        same = [(a, b) for i, a in enumerate(keys) for b in keys[i + 1:] if np.abs(frames[a] - frames[b]).mean() < 1.5]
        check(f'all {len(keys)} styles render in 3D, each looking different', not errs and not same, same[:5] or errs[:3])
        pg.evaluate("""() => Promise.all([import('./src/app/state.js'), import('./src/app/events.js')])
          .then(([s, e]) => { s.editor.map.style = 'stone'; e.emit('map'); })""")

        # Low walls, then edit a blank map from the 3D view. Screen centre looks at the map centre.
        pg.click('#view3d-walls button[data-walls="cut"]')
        pg.evaluate("""() => Promise.all([import('./src/map/model.js'), import('./src/ui/map-edits.js')])
          .then(([m, e]) => e.replaceMap(m.createBlankMap(40, 30)))""")
        pg.wait_for_timeout(300); pg.click('#view3d-reset'); pg.wait_for_timeout(800)
        box = pg.locator('#view3d-canvas').bounding_box()
        cx, cy = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2
        m = saved(pg); before = sum(1 for c in m['cells'] if c)
        pg.keyboard.press('p'); pg.mouse.click(cx, cy); pg.wait_for_timeout(700)
        m = saved(pg); opened = [i for i, c in enumerate(m['cells']) if c]
        near = opened and all(abs(i % m['w'] - m['w'] / 2) < 3 and abs(i // m['w'] - m['h'] / 2) < 3 for i in opened)
        check('paint in 3D opens the square under the cursor', before == 0 and len(opened) == 1 and near, opened)

        pg.keyboard.press('r'); pg.mouse.move(cx - 120, cy - 80); pg.mouse.down()
        pg.mouse.move(cx, cy, steps=4); pg.mouse.move(cx + 120, cy + 60, steps=4); pg.mouse.up(); pg.wait_for_timeout(700)
        m = saved(pg); rooms = sum(1 for c in m['cells'] if c)
        check('room drag in 3D fills a rectangle', rooms > 20, f'{rooms} open squares')

        pg.keyboard.press('o'); pg.click('#object-palette button >> nth=0'); pg.mouse.click(cx, cy); pg.wait_for_timeout(700)
        m = saved(pg); check('object stamp in 3D', len(m['obj']) == 1, m['obj'])
        pg.mouse.click(cx, cy, button='right'); pg.wait_for_timeout(700)
        m = saved(pg); check('right-click in 3D removes the object', len(m['obj']) == 0, m['obj'])
        pg.click('#undo'); pg.wait_for_timeout(700)
        m = saved(pg); check('undo works from the 3D view', len(m['obj']) == 1)

        # Walk mode moves the camera; frames should change.
        pg.click('#view3d-camera button[data-camera="walk"]'); pg.wait_for_timeout(1000)
        a = shot(pg, 'walk-a.png')
        pg.mouse.move(cx, cy); pg.mouse.down(button='right'); pg.mouse.move(cx + 200, cy, steps=5); pg.mouse.up(button='right')
        pg.keyboard.down('w'); pg.wait_for_timeout(500); pg.keyboard.up('w'); pg.wait_for_timeout(500)
        bimg = shot(pg, 'walk-b.png')
        check('walk mode looks and moves', np.abs(a - bimg).mean() > 2, f'mean change {np.abs(a - bimg).mean():.1f}')

        pg.click('[data-view="2d"]'); pg.wait_for_timeout(400)
        check('back to 2D', pg.is_visible('#map-canvas') and not pg.is_visible('#view3d-canvas'))
        check('no errors overall', not errs, errs[:3])
        b.close()

    print('ALL PASS' if ok else 'SOME FAILED')
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
