"""Checks auto style, tinted floors, Tidy edges and the object previews in headless Chromium.
Run: pip install playwright numpy pillow scipy && playwright install chromium
     python tests/features_test.py [screenshot_dir]
With screenshot_dir, it also saves object panel previews in a few map styles for a visual check."""
import json, os, sys, numpy as np
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'eval'))
from algo import score
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from server import serve
t = json.load(open(os.path.join(ROOT, 'eval', 'truth.json')))
T = np.array(t['cells']).reshape(t['h'], t['w'])
IMG = open(os.path.join(ROOT, 'eval', 'rfc.webp'), 'rb').read()
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
ok = True
def check(name, cond, info=''):
    global ok; ok &= bool(cond); print(('PASS ' if cond else 'FAIL ') + name, info)

def grid(pg):
    m = json.loads(pg.evaluate("localStorage.getItem('dmm.map')"))
    return m, np.array(m['cells']).reshape(m['h'], m['w'])

def build(pg, fname):
    pg.set_input_files('#screenshot-input', files=[{'name': fname, 'mimeType': 'image/webp', 'buffer': IMG}]); pg.wait_for_timeout(1200)
    pg.evaluate("()=>{const a=document.getElementById('auto-columns');a.value=114;a.dispatchEvent(new Event('input'))}"); pg.wait_for_timeout(900)

with serve() as url, sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 1280, 'height': 860})
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(url); pg.wait_for_timeout(400)

    # auto style from terrain (no name match in the filename) and baseline accuracy
    build(pg, 'screenshot.webp'); m, o = grid(pg); acc = score(o, T)[0]
    check('auto-build accuracy unchanged', acc >= .955, acc)
    check('style picked from lava', m['style'] == 'molten', m['style'] + ' / ' + pg.inner_text('#auto-style-reason'))

    # unticking the style box restores the original style
    pg.uncheck('#auto-style'); pg.wait_for_timeout(900); m, _ = grid(pg)
    check('unticking restores style', m['style'] != 'molten', m['style'])
    pg.check('#auto-style'); pg.wait_for_timeout(400)

    # tinted floors: blue and green patches in Ragefire Chasm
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

    # dungeon name in the filename wins over terrain
    build(pg, "Zul'Farrak.webp"); m, _ = grid(pg)
    check('style picked from dungeon name', m['style'] == 'desert', m['style'])
    pg.click('#auto-done')

    if SHOTS:
        os.makedirs(SHOTS, exist_ok=True)
        for sty in ['Old-school blue', 'Printer ink', 'Torchlight', 'Molten']:
            pg.click(f'#style-picker button[title^="{sty}"]'); pg.wait_for_timeout(200)
            pg.locator('#object-palette').screenshot(path=os.path.join(SHOTS, f'objs-{sty.replace(" ", "-")}.png'))
    check('no page errors', not errs, errs)
    b.close()
sys.exit(0 if ok else 1)
