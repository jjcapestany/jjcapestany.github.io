"""Checks auto style, tinted floors, Tidy edges, the Height tool and the object previews in headless Chromium.
Run: pip install playwright numpy pillow scipy && playwright install chromium
     python tests/features_test.py [screenshot_dir]
With screenshot_dir, it also saves object panel previews in a few map styles for a visual check."""
import sys
sys.stdout.reconfigure(encoding='utf-8')
import json, os, sys, numpy as np
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'eval'))
from algo import score
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from server import serve
import mapfile
t = json.load(open(os.path.join(ROOT, 'eval', 'truth.json')))
T = np.array(t['cells']).reshape(t['h'], t['w'])
IMG = open(os.path.join(ROOT, 'eval', 'rfc.webp'), 'rb').read()
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
ok = True
def check(name, cond, info=''):
    global ok; ok &= bool(cond); print(('PASS ' if cond else 'FAIL ') + name, info)

def grid(pg):
    m = mapfile.read(pg.evaluate("localStorage.getItem('dmm.map')"))
    return m, np.array(m['cells']).reshape(m['h'], m['w'])

def build(pg, fname):
    pg.set_input_files('#screenshot-input', files=[{'name': fname, 'mimeType': 'image/webp', 'buffer': IMG}]); pg.wait_for_timeout(1200)
    pg.evaluate("()=>{const a=document.getElementById('auto-columns');a.value=114;a.dispatchEvent(new Event('input'))}"); pg.wait_for_timeout(900)

with serve() as url, sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 1280, 'height': 860})
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(url); pg.wait_for_timeout(400)

    # auto style from terrain and baseline accuracy
    build(pg, 'screenshot.webp'); m, o = grid(pg); acc = score(o, T)[0]
    check('auto-build accuracy unchanged', acc >= .955, acc)
    check('style picked from lava', m['style'] == 'molten', m['style'] + ' / ' + pg.inner_text('#auto-style-reason'))

    # unticking the style box restores the original style
    pg.uncheck('#auto-style'); pg.wait_for_timeout(900); m, _ = grid(pg)
    check('unticking restores style', m['style'] != 'molten', m['style'])
    pg.check('#auto-style'); pg.wait_for_timeout(400)

    # tinted floors: blue and green patches in the reference screenshot
    pg.check('#auto-tint'); pg.select_option('#tint-blue', '2'); pg.select_option('#tint-green', '16'); pg.wait_for_timeout(600)
    _, o = grid(pg)
    for name, v, box in [('blue', 2, (35, 45, 56, 65)), ('green', 16, (57, 66, 19, 28))]:
        ys, xs = np.nonzero(o == v)
        inside = len(xs) and xs.min() >= box[0] - 2 and xs.max() <= box[1] + 2 and ys.min() >= box[2] - 2 and ys.max() <= box[3] + 2
        check(f'{name} tint patch found in place', len(xs) >= 30 and inside, f'{len(xs)} squares')
    pg.uncheck('#auto-tint'); pg.wait_for_timeout(500)
    _, o = grid(pg); check('tint off leaves no tint terrain', not ((o == 2) | (o == 16)).any())
    pg.click('#auto-done'); pg.wait_for_timeout(300)

    # Tidy edges on the auto-built map
    pg.click('#tidy-edges'); pg.wait_for_timeout(900); _, o2 = grid(pg); acc2 = score(o2, T)[0]
    check('tidy keeps or improves accuracy', acc2 >= acc - .002, f'{acc} -> {acc2}, {int((o != o2).sum())} squares changed')
    pg.click('#undo'); pg.wait_for_timeout(900); _, o3 = grid(pg)
    check('undo reverts tidy', (o3 == o).all())

    # Height tool (replaces elevation): paint a raised area, fill a sunken one, undo, and old maps
    # without elevation still load flat. Heights are read from the 2D view of the current level.
    pg.click('#new-menu'); pg.click('#new-map'); pg.wait_for_timeout(300)
    if pg.is_visible('#new-discard'): pg.click('#new-discard'); pg.wait_for_timeout(300)
    box = pg.locator('#map-canvas').bounding_box()
    z = min((box['width'] - 32) / (40 * 32), (box['height'] - 32) / (30 * 32))
    ox = box['x'] + (box['width'] - 40 * 32 * z) / 2; oy = box['y'] + (box['height'] - 30 * 32 * z) / 2
    at = lambda cx, cy: (ox + (cx + .5) * 32 * z, oy + (cy + .5) * 32 * z)
    def drag(a, c):
        pg.mouse.move(*at(*a)); pg.mouse.down()
        for k in (.5, 1): pg.mouse.move(at(*a)[0] + (at(*c)[0] - at(*a)[0]) * k, at(*a)[1] + (at(*c)[1] - at(*a)[1]) * k)
        pg.mouse.up()
    def rises():
        v = pg.evaluate("Promise.all([import('./src/app/state.js'), import('./src/map/level-view.js')])"
                        ".then(([s, l]) => { const v = l.levelView(s.editor.map); return {w: v.w, h: v.h, elev: v.elev} })")
        return np.array(v['elev']).reshape(v['h'], v['w'])
    # Lowering needs a level below (levels are only added by hand).
    pg.click('#level-add-below'); pg.wait_for_timeout(100); pg.evaluate("document.activeElement.blur()")
    pg.keyboard.press('PageUp'); pg.wait_for_timeout(100)
    pg.keyboard.press('r'); drag((2, 2), (12, 9))
    pg.keyboard.press('1'); pg.keyboard.press('v'); pg.click('#height-rise button[data-rise="1"]'); drag((3, 3), (6, 3)); pg.wait_for_timeout(300)
    E = rises()
    check('paint raises the brushed squares', (E[3, 3:7] == 1).all() and E.sum() == 4, f"sum={E.sum()}")
    pg.click('#height-mode button[data-mode="fill"]'); pg.click('#height-rise button[data-rise="-1"]')
    pg.mouse.click(*at(10, 8)); pg.wait_for_timeout(300)
    E = rises()
    check('fill lowers the connected area at this level', (E == -1).sum() == 11 * 8 - 4 and (E[3, 3:7] == 1).all(), f"{(E == -1).sum()} squares")
    pg.mouse.move(*at(4, 3)); pg.wait_for_timeout(100)
    status = pg.inner_text('#status')
    check('status shows the height', 'Up +5 ft' in status and 'Level Ground' in status, status)
    pg.click('#undo'); pg.click('#undo'); pg.wait_for_timeout(300)
    check('undo reverts height edits', (rises() == 0).all())
    pg.click('#height-mode button[data-mode="paint"]')
    flat = {'format': 'griddle-map', 'version': 1, 'width': 10, 'height': 8, 'levels': [{'cells': '1*80'}]}
    pg.set_input_files('#open-map', files=[{'name': 'flat.json', 'mimeType': 'application/json', 'buffer': json.dumps(flat).encode()}])
    pg.wait_for_timeout(700); m, _ = grid(pg)
    check('a minimal map file opens with defaults', m['title'] == 'Untitled dungeon' and m['cells'] == [1] * 80
          and len(m['levels']) == 1 and m['style'] == 'blue' and (rises() == 0).all(), m['file'])

    if SHOTS:
        os.makedirs(SHOTS, exist_ok=True)
        pg.keyboard.press('o')
        for sty in ['Old-school blue', 'Printer ink', 'Torchlight', 'Molten']:
            pg.click('#map-settings'); pg.click(f'#style-picker button[title^="{sty}"]'); pg.click('#settings-done')
            pg.wait_for_timeout(200)
            pg.locator('#object-palette').screenshot(path=os.path.join(SHOTS, f'objs-{sty.replace(" ", "-")}.png'))
    check('no page errors', not errs, errs)
    b.close()
sys.exit(0 if ok else 1)
